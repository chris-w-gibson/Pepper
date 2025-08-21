import { FastifyPluginAsync } from 'fastify';
import { db } from '../db';
import { sql } from 'kysely';
import type { UserId } from '@pepper/shared';

interface AdvancedFiltersRequest {
  minAge?: number;
  maxAge?: number;
  maxDistance?: number;
  interests?: string[];
  verifiedOnly?: boolean;
  hasPhotos?: boolean;
  lastActiveWithinDays?: number;
}

interface UnlimitedSpiceResponse {
  spiceMessagesRemaining: number;
  isUnlimited: boolean;
  resetAt?: string;
}

interface ProfileAnalyticsResponse {
  viewsLast7Days: number;
  viewsLast30Days: number;
  uniqueViewers: number;
  peakViewingHours: Array<{ hour: number; views: number }>;
  viewerDemographics: {
    ageRanges: Array<{ range: string; percentage: number }>;
    datingTypes: Array<{ type: string; percentage: number }>;
  };
}

const premiumRoutes: FastifyPluginAsync = async (fastify) => {
  // Premium feature: Advanced Discovery Filters
  fastify.post<{ Body: AdvancedFiltersRequest }>(
    '/discovery/advanced-filters',
    {
      onRequest: [fastify.requirePepperPlus],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const filters = request.body;

      let query = db
        .selectFrom('users')
        .innerJoin('profiles', 'users.id', 'profiles.user_id')
        .select([
          'users.id',
          'users.username',
          'users.dating_type',
          'users.is_verified',
          'profiles.bio',
          'profiles.photo_urls',
          'profiles.interests',
        ])
        .where('users.id', '!=', userId)
        .where('users.is_suspended', '=', false);

      // Apply advanced filters
      if (filters.minAge || filters.maxAge) {
        const now = new Date();
        if (filters.maxAge) {
          const minBirthDate = new Date(
            now.getFullYear() - filters.maxAge,
            now.getMonth(),
            now.getDate(),
          );
          query = query.where('users.date_of_birth', '>=', minBirthDate);
        }
        if (filters.minAge) {
          const maxBirthDate = new Date(
            now.getFullYear() - filters.minAge,
            now.getMonth(),
            now.getDate(),
          );
          query = query.where('users.date_of_birth', '<=', maxBirthDate);
        }
      }

      if (filters.verifiedOnly) {
        query = query.where('users.is_verified', '=', true);
      }

      if (filters.hasPhotos) {
        query = query.where(sql`array_length(profiles.photo_urls, 1) > 0`);
      }

      if (filters.lastActiveWithinDays) {
        const activeSince = new Date(
          Date.now() - filters.lastActiveWithinDays * 24 * 60 * 60 * 1000,
        );
        query = query.where('users.last_active_at', '>=', activeSince);
      }

      if (filters.interests && filters.interests.length > 0) {
        query = query.where(sql`profiles.interests && ${sql.array(filters.interests)}`);
      }

      const results = await query.limit(50).execute();

      return reply.send({
        users: results.map((user) => ({
          id: user.id,
          username: user.username,
          datingType: user.dating_type,
          isVerified: user.is_verified,
          bio: user.bio,
          photoUrls: user.photo_urls || [],
          interests: user.interests || [],
        })),
        totalFiltered: results.length,
      });
    },
  );

  // Premium feature: Unlimited Spice Messages
  fastify.get<{ Reply: UnlimitedSpiceResponse }>(
    '/spice/status',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      await fastify.checkPepperPlus(request);

      if (request.isPepperPlus) {
        return reply.send({
          spiceMessagesRemaining: -1, // Unlimited
          isUnlimited: true,
        });
      }

      // Regular users have daily limits
      const today = new Date().toISOString().split('T')[0];
      const count = await db
        .selectFrom('spice_messages')
        .select(sql<number>`count(*)`.as('count'))
        .where('sender_id', '=', request.user.id)
        .where('created_at', '>=', sql`${today}::date`)
        .executeTakeFirst();

      const used = Number(count?.count || 0);
      const limit = 3; // Regular users get 3 per day
      const resetAt = new Date();
      resetAt.setDate(resetAt.getDate() + 1);
      resetAt.setHours(0, 0, 0, 0);

      return reply.send({
        spiceMessagesRemaining: Math.max(0, limit - used),
        isUnlimited: false,
        resetAt: resetAt.toISOString(),
      });
    },
  );

  // Premium feature: Profile Analytics
  fastify.get<{ Reply: ProfileAnalyticsResponse }>(
    '/profile/analytics',
    {
      onRequest: [fastify.requirePepperPlus],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

      // Get profile views
      const [viewsLast7Days, viewsLast30Days, uniqueViewers, peakHours] = await Promise.all([
        db
          .selectFrom('profile_views')
          .select(sql<number>`count(*)`.as('count'))
          .where('viewed_user_id', '=', userId)
          .where('viewed_at', '>=', sevenDaysAgo)
          .executeTakeFirst(),

        db
          .selectFrom('profile_views')
          .select(sql<number>`count(*)`.as('count'))
          .where('viewed_user_id', '=', userId)
          .where('viewed_at', '>=', thirtyDaysAgo)
          .executeTakeFirst(),

        db
          .selectFrom('profile_views')
          .select(sql<number>`count(distinct viewer_id)`.as('count'))
          .where('viewed_user_id', '=', userId)
          .where('viewed_at', '>=', thirtyDaysAgo)
          .executeTakeFirst(),

        db
          .selectFrom('profile_views')
          .select([
            sql<number>`extract(hour from viewed_at)`.as('hour'),
            sql<number>`count(*)`.as('views'),
          ])
          .where('viewed_user_id', '=', userId)
          .where('viewed_at', '>=', sevenDaysAgo)
          .groupBy(sql`extract(hour from viewed_at)`)
          .orderBy('hour')
          .execute(),
      ]);

      // Get viewer demographics
      const viewerStats = await db
        .selectFrom('profile_views')
        .innerJoin('users', 'profile_views.viewer_id', 'users.id')
        .select(['users.date_of_birth', 'users.dating_type', sql<number>`count(*)`.as('count')])
        .where('profile_views.viewed_user_id', '=', userId)
        .where('profile_views.viewed_at', '>=', thirtyDaysAgo)
        .groupBy(['users.date_of_birth', 'users.dating_type'])
        .execute();

      // Process demographics
      const ageRanges = { '18-24': 0, '25-34': 0, '35-44': 0, '45+': 0 };
      const datingTypes: Record<string, number> = {};
      let totalViews = 0;

      viewerStats.forEach((stat) => {
        const age = new Date().getFullYear() - new Date(stat.date_of_birth).getFullYear();
        const count = Number(stat.count);
        totalViews += count;

        if (age <= 24) ageRanges['18-24'] += count;
        else if (age <= 34) ageRanges['25-34'] += count;
        else if (age <= 44) ageRanges['35-44'] += count;
        else ageRanges['45+'] += count;

        datingTypes[stat.dating_type] = (datingTypes[stat.dating_type] || 0) + count;
      });

      return reply.send({
        viewsLast7Days: Number(viewsLast7Days?.count || 0),
        viewsLast30Days: Number(viewsLast30Days?.count || 0),
        uniqueViewers: Number(uniqueViewers?.count || 0),
        peakViewingHours: peakHours.map((h) => ({
          hour: Number(h.hour),
          views: Number(h.views),
        })),
        viewerDemographics: {
          ageRanges: Object.entries(ageRanges).map(([range, count]) => ({
            range,
            percentage: totalViews > 0 ? (count / totalViews) * 100 : 0,
          })),
          datingTypes: Object.entries(datingTypes).map(([type, count]) => ({
            type,
            percentage: totalViews > 0 ? (count / totalViews) * 100 : 0,
          })),
        },
      });
    },
  );

  // Premium feature: Priority in discovery
  fastify.get(
    '/discovery/boost',
    {
      onRequest: [fastify.requirePepperPlus],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Mark user for priority discovery
      await db
        .updateTable('users')
        .set({
          discovery_boost_until: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hour boost
        })
        .where('id', '=', userId)
        .execute();

      return reply.send({
        boosted: true,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
    },
  );

  // Premium feature: See who viewed your profile
  fastify.get(
    '/profile/viewers',
    {
      onRequest: [fastify.requirePepperPlus],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const viewers = await db
        .selectFrom('profile_views')
        .innerJoin('users', 'profile_views.viewer_id', 'users.id')
        .leftJoin('profiles', 'users.id', 'profiles.user_id')
        .select([
          'users.id',
          'users.username',
          'users.dating_type',
          'profiles.photo_urls',
          'profile_views.viewed_at',
        ])
        .where('profile_views.viewed_user_id', '=', userId)
        .orderBy('profile_views.viewed_at', 'desc')
        .limit(50)
        .execute();

      return reply.send({
        viewers: viewers.map((v) => ({
          id: v.id,
          username: v.username,
          datingType: v.dating_type,
          profilePhotoUrl: v.photo_urls?.[0],
          viewedAt: v.viewed_at.toISOString(),
        })),
      });
    },
  );
};

export default premiumRoutes;
