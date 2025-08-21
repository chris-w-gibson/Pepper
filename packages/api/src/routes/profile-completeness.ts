import { FastifyPluginAsync } from 'fastify';
import { ProfileService } from '../services/profile.service';
import { BadgeService } from '../services/badge.service';
import { ProfileCompletenessService } from '../services/profile-completeness.service';
import type { UserId } from '@pepper/shared';
import { db } from '../db';

const profileService = new ProfileService();
const badgeService = new BadgeService();
const profileCompletenessService = new ProfileCompletenessService();

interface ProfileCompletenessResponse {
  completeness: number;
  breakdown: {
    account: { value: number; max: number; label: string };
    datingType: { value: number; max: number; label: string };
    bio: { value: number; max: number; label: string };
    photos: { value: number; max: number; label: string };
    interests: { value: number; max: number; label: string };
    location?: { value: number; max: number; label: string };
  };
  tips: string[];
  hasCompletionBadge: boolean;
}

interface UpdateCompletenessResponse {
  previousCompleteness: number;
  newCompleteness: number;
  badgeEarned?: {
    id: string;
    name: string;
    description: string;
  };
}

const profileCompletenessRoutes: FastifyPluginAsync = async (fastify) => {
  // Get profile completeness for a user (US-006 AC1: Real-time updates)
  fastify.get<{ Reply: ProfileCompletenessResponse }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Use the new service for better structure and tips
      const completenessDetails = await profileCompletenessService.getProfileCompleteness(userId);

      // Convert to the expected response format
      const breakdown: ProfileCompletenessResponse['breakdown'] = {
        account: {
          value: completenessDetails.sections.account.completed
            ? completenessDetails.sections.account.weight
            : 0,
          max: completenessDetails.sections.account.weight,
          label: 'Account created',
        },
        datingType: {
          value: completenessDetails.sections.datingType.completed
            ? completenessDetails.sections.datingType.weight
            : 0,
          max: completenessDetails.sections.datingType.weight,
          label: 'Dating type quiz',
        },
        bio: {
          value: completenessDetails.sections.bio.completed
            ? completenessDetails.sections.bio.weight
            : 0,
          max: completenessDetails.sections.bio.weight,
          label: 'Bio added (50+ characters)',
        },
        photos: {
          value: Math.round(
            (completenessDetails.sections.photos.current /
              completenessDetails.sections.photos.target) *
              completenessDetails.sections.photos.weight,
          ),
          max: completenessDetails.sections.photos.weight,
          label: `Photos (${completenessDetails.sections.photos.current}/${completenessDetails.sections.photos.target}+)`,
        },
        interests: {
          value: completenessDetails.sections.interests.completed
            ? completenessDetails.sections.interests.weight
            : 0,
          max: completenessDetails.sections.interests.weight,
          label: `Interests (${completenessDetails.sections.interests.current}/${completenessDetails.sections.interests.target}+)`,
        },
        location: {
          value: completenessDetails.sections.location.completed
            ? completenessDetails.sections.location.weight
            : 0,
          max: completenessDetails.sections.location.weight,
          label: 'Location enabled',
        },
      };

      return reply.send({
        completeness: completenessDetails.percentage,
        breakdown,
        tips: completenessDetails.nextTips, // AC2: Tips show next valuable actions
        hasCompletionBadge: completenessDetails.hasProfileCompleterBadge, // AC3: 100% grants badge
      });
    },
  );

  // Force recalculation of profile completeness
  fastify.post<{ Reply: UpdateCompletenessResponse }>(
    '/recalculate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Get current completeness
      const currentUser = await db
        .selectFrom('users')
        .select('profile_completeness')
        .where('id', '=', userId)
        .executeTakeFirst();

      const previousCompleteness = currentUser?.profile_completeness || 0;

      // Use the new service (AC4: Server-side calculation prevents spoofing)
      const completenessDetails =
        await profileCompletenessService.updateProfileCompleteness(userId);
      const newCompleteness = completenessDetails.percentage;

      // Check if badge was just earned
      let badgeEarned = undefined;
      if (
        previousCompleteness < 100 &&
        newCompleteness === 100 &&
        completenessDetails.hasProfileCompleterBadge
      ) {
        // Get the profile completer badge details
        const badge = await db
          .selectFrom('badges')
          .selectAll()
          .where('criteria_type', '=', 'profile_complete')
          .where('criteria_threshold', '=', 100)
          .executeTakeFirst();

        if (badge) {
          badgeEarned = {
            id: badge.id,
            name: badge.name,
            description: badge.description,
          };
        }
      }

      return reply.send({
        previousCompleteness,
        newCompleteness,
        badgeEarned,
      });
    },
  );

  // Get profile completeness leaderboard
  fastify.get('/leaderboard', async (request, reply) => {
    const topProfiles = await db
      .selectFrom('users')
      .select(['id', 'username', 'profile_completeness'])
      .where('is_suspended', '=', false)
      .where('profile_completeness', '>', 80)
      .orderBy('profile_completeness', 'desc')
      .orderBy('created_at', 'asc') // Tie breaker
      .limit(100)
      .execute();

    return reply.send({
      leaderboard: topProfiles.map((p, index) => ({
        rank: index + 1,
        userId: p.id as UserId,
        username: p.username,
        completeness: p.profile_completeness,
      })),
    });
  });

  // Get completeness distribution stats
  fastify.get('/stats', async (request, reply) => {
    const distribution = await db
      .selectFrom('users')
      .select([
        db
          .raw<string>(
            `
            CASE 
              WHEN profile_completeness = 100 THEN '100%'
              WHEN profile_completeness >= 80 THEN '80-99%'
              WHEN profile_completeness >= 60 THEN '60-79%'
              WHEN profile_completeness >= 40 THEN '40-59%'
              WHEN profile_completeness >= 20 THEN '20-39%'
              ELSE '0-19%'
            END
          `,
          )
          .as('range'),
        db.fn.count('id').as('count'),
      ])
      .where('is_suspended', '=', false)
      .groupBy('range')
      .execute();

    const avgCompleteness = await db
      .selectFrom('users')
      .select(db.fn.avg('profile_completeness').as('avg'))
      .where('is_suspended', '=', false)
      .executeTakeFirst();

    return reply.send({
      distribution: distribution.map((d) => ({
        range: d.range,
        count: Number(d.count),
      })),
      averageCompleteness: Number(avgCompleteness?.avg || 0),
    });
  });
};

export default profileCompletenessRoutes;
