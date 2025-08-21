import { FastifyPluginAsync } from 'fastify';
import { BadgeService } from '../services/badge.service';
import { BadgeShowcaseService } from '../services/badge-showcase.service';
import type { UserId, BadgeId } from '@pepper/shared';
import { db } from '../db';

const badgeService = new BadgeService();
const badgeShowcaseService = new BadgeShowcaseService();

interface GetUserBadgesResponse {
  badges: Array<{
    id: BadgeId;
    name: string;
    description: string;
    iconUrl?: string;
    criteriaType: string;
    criteriaTooltip: string;
    awardedAt: string;
    displayOrder: number;
  }>;
  totalBadges: number;
  showcaseBadges: Array<BadgeId>; // Top 5 to display
}

interface GetAllBadgesResponse {
  availableBadges: Array<{
    id: BadgeId;
    name: string;
    description: string;
    iconUrl?: string;
    criteriaType: string;
    criteriaDescription: string;
    earned: boolean;
    earnedCount: number;
    difficulty: 'easy' | 'medium' | 'hard';
  }>;
}

interface BadgeDetailsResponse {
  id: BadgeId;
  name: string;
  description: string;
  iconUrl?: string;
  criteriaType: string;
  criteriaDescription: string;
  earnedBy: number;
  earned: boolean;
  earnedAt?: string;
  nextSteps?: string;
}

const badgeRoutes: FastifyPluginAsync = async (fastify) => {
  // Get user's badges (AC1: Display up to 5 newest badges)
  fastify.get<{ Params: { userId: string }; Reply: GetUserBadgesResponse }>(
    '/user/:userId',
    async (request, reply) => {
      const { userId } = request.params;

      const userBadges = await badgeService.getUserBadges(userId as UserId);

      // AC2: Tooltip/tap shows badge criteria
      const badgesWithDetails = await Promise.all(
        userBadges.map(async (ub, index) => {
          const criteriaTooltip = await getBadgeCriteriaTooltip(ub.badge.id);
          return {
            id: ub.badge.id,
            name: ub.badge.name,
            description: ub.badge.description,
            iconUrl: ub.badge.iconUrl,
            criteriaType: ub.badge.criteriaType,
            criteriaTooltip,
            awardedAt: ub.awardedAt.toISOString(),
            displayOrder: index,
          };
        }),
      );

      // AC1: Show 5 newest badges by default
      const showcaseBadges = badgesWithDetails.slice(0, 5).map((b) => b.id);

      return reply.send({
        badges: badgesWithDetails,
        totalBadges: badgesWithDetails.length,
        showcaseBadges,
      });
    },
  );

  // Get current user's badges
  fastify.get<{ Reply: GetUserBadgesResponse }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const userBadges = await badgeService.getUserBadges(userId);

      const badgesWithDetails = await Promise.all(
        userBadges.map(async (ub, index) => {
          const criteriaTooltip = await getBadgeCriteriaTooltip(ub.badge.id);
          return {
            id: ub.badge.id,
            name: ub.badge.name,
            description: ub.badge.description,
            iconUrl: ub.badge.iconUrl,
            criteriaType: ub.badge.criteriaType,
            criteriaTooltip,
            awardedAt: ub.awardedAt.toISOString(),
            displayOrder: index,
          };
        }),
      );

      const showcaseBadges = badgesWithDetails.slice(0, 5).map((b) => b.id);

      return reply.send({
        badges: badgesWithDetails,
        totalBadges: badgesWithDetails.length,
        showcaseBadges,
      });
    },
  );

  // Get all available badges
  fastify.get<{ Reply: GetAllBadgesResponse }>(
    '/all',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Get all badges
      const allBadges = await db
        .selectFrom('badges')
        .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
        .selectAll('badges')
        .select([
          'review_badges.min_reviews',
          'review_badges.min_average_rating',
          'review_badges.review_type',
        ])
        .orderBy('sort_order')
        .execute();

      // Get user's earned badges
      const earnedBadges = await badgeService.getUserBadges(userId);
      const earnedBadgeIds = new Set(earnedBadges.map((b) => b.badge.id));

      // Get earned counts for each badge
      const earnedCounts = await db
        .selectFrom('user_badges')
        .select(['badge_id', db.fn.count('user_id').as('count')])
        .where('revoked_at', 'is', null)
        .groupBy('badge_id')
        .execute();

      const earnedCountMap = new Map(earnedCounts.map((ec) => [ec.badge_id, Number(ec.count)]));

      const availableBadges = allBadges.map((badge) => ({
        id: badge.id as BadgeId,
        name: badge.name,
        description: badge.description,
        iconUrl: badge.icon_url || undefined,
        criteriaType: badge.criteria_type,
        criteriaDescription: getCriteriaDescription(badge),
        earned: earnedBadgeIds.has(badge.id as BadgeId),
        earnedCount: earnedCountMap.get(badge.id) || 0,
        difficulty: getDifficulty(badge),
      }));

      return reply.send({ availableBadges });
    },
  );

  // Get specific badge details (AC2: Tooltip/tap shows badge criteria)
  fastify.get<{ Params: { badgeId: string }; Reply: BadgeDetailsResponse }>(
    '/badge/:badgeId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { badgeId } = request.params;

      const badge = await db
        .selectFrom('badges')
        .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
        .selectAll('badges')
        .select([
          'review_badges.min_reviews',
          'review_badges.min_average_rating',
          'review_badges.review_type',
        ])
        .where('badges.id', '=', badgeId)
        .executeTakeFirst();

      if (!badge) {
        return reply.code(404).send();
      }

      // Check if user has earned this badge
      const userBadge = await db
        .selectFrom('user_badges')
        .select(['awarded_at'])
        .where('user_id', '=', userId)
        .where('badge_id', '=', badgeId)
        .where('revoked_at', 'is', null)
        .executeTakeFirst();

      // Get total earned count
      const earnedCount = await db
        .selectFrom('user_badges')
        .select(db.fn.count('user_id').as('count'))
        .where('badge_id', '=', badgeId)
        .where('revoked_at', 'is', null)
        .executeTakeFirst();

      return reply.send({
        id: badge.id as BadgeId,
        name: badge.name,
        description: badge.description,
        iconUrl: badge.icon_url || undefined,
        criteriaType: badge.criteria_type,
        criteriaDescription: getCriteriaDescription(badge),
        earnedBy: Number(earnedCount?.count || 0),
        earned: !!userBadge,
        earnedAt: userBadge?.awarded_at.toISOString(),
        nextSteps: getNextSteps(badge, !!userBadge),
      });
    },
  );

  // Get badge criteria information (US-005 AC2: Tooltip/tap shows badge criteria)
  fastify.get<{ Params: { badgeId: string } }>(
    '/badge/:badgeId/criteria',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const { badgeId } = request.params;

      try {
        const criteriaInfo = await badgeShowcaseService.getBadgeCriteria(badgeId as BadgeId, db);

        return reply.send(criteriaInfo);
      } catch (error) {
        return reply.code(404).send({ error: 'Badge not found' });
      }
    },
  );

  // Get all user badges with pagination (US-005 AC1: "See All" functionality)
  fastify.get<{
    Querystring: { page?: string; limit?: string };
    Reply: {
      badges: Array<{
        badgeId: BadgeId;
        name: string;
        description: string;
        iconUrl?: string;
        awardedAt: string;
        criteria: string;
      }>;
      total: number;
      page: number;
      limit: number;
      hasMore: boolean;
    };
  }>(
    '/me/all',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const page = parseInt(request.query.page || '1', 10);
      const limit = parseInt(request.query.limit || '20', 10);

      const result = await badgeShowcaseService.getAllUserBadges(userId, page, limit, db);

      return reply.send({
        badges: result.badges.map((badge) => ({
          ...badge,
          awardedAt: badge.awardedAt.toISOString(),
        })),
        total: result.total,
        page,
        limit,
        hasMore: result.hasMore,
      });
    },
  );

  // Get badge showcase for a user (US-005 AC1: Display up to 5 newest badges)
  fastify.get<{ Params: { userId: string } }>('/user/:userId/showcase', async (request, reply) => {
    const { userId } = request.params;

    const showcase = await badgeShowcaseService.getUserBadgeShowcase(userId as UserId, db);

    return reply.send({
      displayedBadges: showcase.displayedBadges.map((badge) => ({
        ...badge,
        awardedAt: badge.awardedAt.toISOString(),
      })),
      totalBadges: showcase.totalBadges,
      hasMore: showcase.hasMore,
    });
  });

  // Force badge evaluation (for testing)
  fastify.post(
    '/evaluate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const awardedBadges = await badgeService.evaluateAndAwardBadges(userId);

      // Invalidate badge showcase cache when new badges are awarded
      if (awardedBadges.length > 0) {
        await badgeShowcaseService.invalidateBadgeShowcase(userId);
      }

      return reply.send({
        evaluated: true,
        newBadges: awardedBadges,
      });
    },
  );
};

// Helper functions
async function getBadgeCriteriaTooltip(badgeId: BadgeId): Promise<string> {
  const badge = await db
    .selectFrom('badges')
    .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
    .select([
      'badges.criteria_type',
      'badges.criteria_threshold',
      'review_badges.min_reviews',
      'review_badges.min_average_rating',
    ])
    .where('badges.id', '=', badgeId)
    .executeTakeFirst();

  if (!badge) return 'Badge criteria unknown';

  switch (badge.criteria_type) {
    case 'reviews_count':
      return `Receive ${badge.criteria_threshold} or more reviews`;
    case 'average_rating':
      return `Maintain an average rating of ${badge.criteria_threshold} stars or higher`;
    case 'verified_meetings':
      return `Have ${badge.criteria_threshold} or more verified in-person meetings`;
    case 'conversation_streaks':
      return `Maintain ${badge.criteria_threshold} or more active conversation streaks`;
    case 'profile_completeness':
      return `Complete ${badge.criteria_threshold}% or more of your profile`;
    case 'review_based':
      return `${badge.min_reviews} reviews with ${badge.min_average_rating}+ star average`;
    default:
      return badge.criteria_type;
  }
}

function getCriteriaDescription(badge: any): string {
  switch (badge.criteria_type) {
    case 'reviews_count':
      return `Receive ${badge.criteria_threshold} or more positive reviews from your matches`;
    case 'average_rating':
      return `Maintain an average rating of ${badge.criteria_threshold} stars or higher across all reviews`;
    case 'verified_meetings':
      return `Meet ${badge.criteria_threshold} or more matches in person (verified by location)`;
    case 'conversation_streaks':
      return `Keep ${badge.criteria_threshold} or more conversation streaks active`;
    case 'profile_completeness':
      return `Complete at least ${badge.criteria_threshold}% of your profile information`;
    case 'review_based':
      return `Earn ${badge.min_reviews} reviews with an average of ${badge.min_average_rating} stars or higher`;
    default:
      return 'Complete the requirements to earn this badge';
  }
}

function getDifficulty(badge: any): 'easy' | 'medium' | 'hard' {
  if (badge.criteria_type === 'profile_completeness') return 'easy';
  if (badge.criteria_threshold <= 5) return 'easy';
  if (badge.criteria_threshold <= 20) return 'medium';
  return 'hard';
}

function getNextSteps(badge: any, earned: boolean): string | undefined {
  if (earned) return undefined;

  switch (badge.criteria_type) {
    case 'reviews_count':
      return 'Ask your matches to leave you a review after your conversations';
    case 'average_rating':
      return 'Be respectful and engaging in your conversations to earn higher ratings';
    case 'verified_meetings':
      return 'Meet your matches in person and ensure location services are enabled';
    case 'conversation_streaks':
      return 'Send messages daily to maintain your conversation streaks';
    case 'profile_completeness':
      return 'Add more photos, interests, and information to your profile';
    case 'review_based':
      return 'Build meaningful connections and ask for reviews';
    default:
      return 'Keep using Pepper to unlock this badge';
  }
}

export default badgeRoutes;
