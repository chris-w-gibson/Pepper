import { FastifyPluginAsync } from 'fastify';
import { FeatureGatingService } from '../services/feature-gating.service';

const featureGatingService = new FeatureGatingService();

interface CheckFeatureRequest {
  feature: string;
}

interface CheckFeatureResponse {
  hasAccess: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number;
  upgradeRequired?: boolean;
}

interface FeatureLimitsResponse {
  features: Record<string, CheckFeatureResponse>;
  hasPepperPlus: boolean;
}

interface PepperPlusFeature {
  feature: string;
  description: string;
  requiresPepperPlus: boolean;
  freeLimit?: number;
  pepperPlusLimit?: number;
}

const featureGatingRoutes: FastifyPluginAsync = async (fastify) => {
  // Check access to a specific feature
  fastify.post<{ Body: CheckFeatureRequest; Reply: CheckFeatureResponse }>(
    '/check',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { feature } = request.body;

      const result = await featureGatingService.checkFeatureAccess(userId, feature);

      // Track feature check for analytics
      await fastify.db
        .insertInto('analytics_events')
        .values({
          user_id: userId,
          event_name: 'feature_access_check',
          event_properties: {
            feature,
            hasAccess: result.hasAccess,
            upgradeRequired: result.upgradeRequired,
          },
        })
        .execute();

      return reply.send(result);
    },
  );

  // Get all feature limits for the user
  fastify.get<{ Reply: FeatureLimitsResponse }>(
    '/limits',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const [features, hasPepperPlus] = await Promise.all([
        featureGatingService.getUserFeatureLimits(userId),
        featureGatingService.hasActivePepperPlus(userId),
      ]);

      return reply.send({
        features,
        hasPepperPlus,
      });
    },
  );

  // Get list of all Pepper+ features
  fastify.get<{ Reply: { features: PepperPlusFeature[] } }>(
    '/pepper-plus-features',
    async (request, reply) => {
      const features = await featureGatingService.getPepperPlusFeatures();
      return reply.send({ features });
    },
  );

  // Track feature usage (for features with limits)
  fastify.post<{ Body: { feature: string } }>(
    '/track-usage',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { feature } = request.body;

      // First check if user has access
      const accessCheck = await featureGatingService.checkFeatureAccess(userId, feature);

      if (!accessCheck.hasAccess) {
        return reply.code(403).send({
          error: 'Feature limit reached',
          ...accessCheck,
        });
      }

      // Increment usage
      await featureGatingService.incrementFeatureUsage(userId, feature);

      return reply.send({ success: true });
    },
  );

  // Check if Pepper+ upsell should be shown
  fastify.post<{ Body: { context: string }; Reply: { shouldShowUpsell: boolean } }>(
    '/should-show-upsell',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { context } = request.body;

      const shouldShowUpsell = await featureGatingService.shouldShowPepperPlusUpsell(
        userId,
        context,
      );

      // Track upsell opportunity
      if (shouldShowUpsell) {
        await fastify.db
          .insertInto('analytics_events')
          .values({
            user_id: userId,
            event_name: 'pepper_plus_upsell_shown',
            event_properties: { context },
          })
          .execute();
      }

      return reply.send({ shouldShowUpsell });
    },
  );

  // US-028 specific endpoints

  // Check photo slot availability
  fastify.get<{ Reply: { canAddPhoto: boolean; currentCount: number; limit: number } }>(
    '/photo-slots',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const result = await featureGatingService.checkFeatureAccess(userId, 'PHOTO_SLOTS');

      return reply.send({
        canAddPhoto: result.hasAccess,
        currentCount: result.currentUsage || 0,
        limit: result.limit || 6,
      });
    },
  );

  // Get who liked visibility limit
  fastify.get<{ Reply: { visibleCount: number; totalCount: number; hasMore: boolean } }>(
    '/who-liked-limit',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Get total likes count
      const totalLikes = await fastify.db
        .selectFrom('follows')
        .select(fastify.db.fn.count('id').as('count'))
        .where('following_id', '=', userId)
        .where('unfollowed_at', 'is', null)
        .executeTakeFirst();

      const totalCount = Number(totalLikes?.count || 0);

      // Check access limit
      const result = await featureGatingService.checkFeatureAccess(userId, 'WHO_LIKED_VISIBILITY');
      const visibleCount = Math.min(totalCount, result.limit || 3);

      return reply.send({
        visibleCount,
        totalCount,
        hasMore: totalCount > visibleCount,
      });
    },
  );

  // Check super like availability
  fastify.get<{ Reply: { canSuperLike: boolean; remaining: number; resetsAt: string } }>(
    '/super-likes',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const result = await featureGatingService.checkFeatureAccess(userId, 'SUPER_LIKES');

      // Calculate when limit resets (first of next month)
      const now = new Date();
      const resetsAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);

      const limit = result.limit === -1 ? Infinity : result.limit || 2;
      const used = result.currentUsage || 0;
      const remaining = Math.max(0, limit - used);

      return reply.send({
        canSuperLike: result.hasAccess,
        remaining: remaining === Infinity ? -1 : remaining,
        resetsAt: resetsAt.toISOString(),
      });
    },
  );
};

export default featureGatingRoutes;
