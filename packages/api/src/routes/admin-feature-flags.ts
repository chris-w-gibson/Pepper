import type { FastifyPluginAsync } from 'fastify';
import { FeatureFlagService } from '../services/feature-flag.service';
import type { DiscoveryWeights } from '../services/feature-flag.service';

const featureFlagService = new FeatureFlagService();

interface UpdateWeightsRequest {
  weights: DiscoveryWeights;
  rolloutPercentage: number;
  targetedUserIds?: string[];
}

interface TrackExposureRequest {
  userId: string;
  weights: DiscoveryWeights;
  scrollDepth: number;
  followedUserIds: string[];
}

const adminFeatureFlagRoutes: FastifyPluginAsync = async (fastify) => {
  // Middleware to check admin access
  const requireAdmin = async (request: any, reply: any) => {
    // In production, this would check for admin role
    if (!request.user || !request.user.isAdmin) {
      return reply.code(403).send({ error: 'Admin access required' });
    }
  };

  // Get current experiment status
  fastify.get(
    '/experiments',
    {
      onRequest: [fastify.authenticate, requireAdmin],
    },
    async (_request, reply) => {
      const experiments = await featureFlagService.getActiveExperiments();

      return reply.send({
        experiments,
        timestamp: new Date().toISOString(),
      });
    },
  );

  // Update discovery weights (AC1)
  fastify.put<{ Body: UpdateWeightsRequest }>(
    '/discovery-weights',
    {
      onRequest: [fastify.authenticate, requireAdmin],
    },
    async (request, reply) => {
      const { weights, rolloutPercentage, targetedUserIds } = request.body;

      try {
        await featureFlagService.updateDiscoveryWeights(
          weights,
          rolloutPercentage,
          targetedUserIds,
        );

        return reply.send({
          success: true,
          message: 'Discovery weights updated successfully',
          propagationTime: '15 minutes', // AC2
        });
      } catch (error) {
        return reply.code(400).send({
          error: (error as Error).message,
        });
      }
    },
  );

  // Rollback to default weights (AC4)
  fastify.post(
    '/discovery-weights/rollback',
    {
      onRequest: [fastify.authenticate, requireAdmin],
    },
    async (_request, reply) => {
      await featureFlagService.rollbackDiscoveryWeights();

      return reply.send({
        success: true,
        message: 'Discovery weights rolled back to defaults',
        effectiveImmediately: true, // AC4
      });
    },
  );

  // Track exposure for analytics (AC3)
  fastify.post<{ Body: TrackExposureRequest }>(
    '/track-exposure',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const { userId, weights, scrollDepth, followedUserIds } = request.body;

      await featureFlagService.trackExposure(userId as any, weights, scrollDepth, followedUserIds);

      return reply.send({
        success: true,
      });
    },
  );

  // Get user's current weights (for debugging)
  fastify.get<{ Params: { userId: string } }>(
    '/discovery-weights/:userId',
    {
      onRequest: [fastify.authenticate, requireAdmin],
    },
    async (request, reply) => {
      const { userId } = request.params;

      const weights = await featureFlagService.getDiscoveryWeights(userId as any);

      return reply.send({
        userId,
        weights,
      });
    },
  );
};

export default adminFeatureFlagRoutes;
