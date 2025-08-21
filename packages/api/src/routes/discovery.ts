import type { FastifyPluginAsync } from 'fastify';
import { DiscoveryService } from '../services/discovery.service';
import { ProfileService } from '../services/profile.service';
import { DEFAULT_DISCOVERY_RADIUS_KM } from '@pepper/shared';
import {
  discoveryFiltersSchema,
  updateLocationSchema,
  boostProfileSchema,
  type DiscoveryFiltersRequest,
  type GetDiscoveryFeedResponse,
  type UpdateLocationRequest,
  type UpdateLocationResponse,
  type BoostProfileRequest,
  type BoostProfileResponse,
} from '@pepper/api-types';
import discoveryFilterRoutes from './discovery-filters';

const discoveryRoutes: FastifyPluginAsync = async (fastify) => {
  const discoveryService = new DiscoveryService();
  const profileService = new ProfileService();

  // Register discovery filter routes
  await fastify.register(discoveryFilterRoutes, { prefix: '/discovery-filters' });

  // Get discovery feed
  fastify.post<{
    Body: DiscoveryFiltersRequest;
    Querystring: { page?: string };
    Reply: GetDiscoveryFeedResponse;
  }>(
    '/discovery/feed',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: discoveryFiltersSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const filters = request.body;
      const page = parseInt(request.query.page || '1');

      try {
        const result = (await discoveryService.getDiscoveryFeed(userId, filters, page)) as any;

        // Include experiment weights for client-side analytics tracking
        const response = {
          profiles: result.profiles,
          hasMore: result.hasMore,
          filtersApplied: {
            radiusKm: filters.radiusKm || DEFAULT_DISCOVERY_RADIUS_KM,
            datingTypes: filters.datingTypes,
            ageRange: filters.ageRange,
          },
          experimentWeights: result.experimentWeights,
        };

        return response;
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('Location required')) {
          throw fastify.httpErrors.badRequest('Location required for discovery');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to get discovery feed');
      }
    },
  );

  // Update location
  fastify.put<{ Body: UpdateLocationRequest; Reply: UpdateLocationResponse }>(
    '/discovery/location',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: updateLocationSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const { latitude, longitude, accuracy } = request.body;

      try {
        await profileService.updateProfile(userId, {
          location: { latitude, longitude, accuracy },
        });

        return {
          success: true,
          lastUpdated: new Date().toISOString(),
        };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to update location');
      }
    },
  );

  // Boost profile (Pepper+ feature)
  fastify.post<{ Body: BoostProfileRequest; Reply: BoostProfileResponse }>(
    '/discovery/boost',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: boostProfileSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const hours = request.body.hours || 1;

      // Check if user has Pepper+ subscription
      // For now, we'll allow it for testing
      // TODO: Implement subscription check

      try {
        await discoveryService.boostProfile(userId, hours);

        const boostEndTime = new Date(Date.now() + hours * 60 * 60 * 1000);

        return {
          success: true,
          boostEndTime: boostEndTime.toISOString(),
        };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to boost profile');
      }
    },
  );

  // Get discovery settings
  fastify.get(
    '/discovery/settings',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;

      // Get user's current location and preferences
      const profile = await profileService.getProfile(userId);

      const hasLocation = !!profile.location;
      const isBoosted = await discoveryService.isProfileBoosted(userId);

      return {
        hasLocation,
        isBoosted,
        currentLocation: profile.location,
        discoveryEnabled: hasLocation,
      };
    },
  );

  // Track discovery profile view
  fastify.post<{
    Body: {
      profileId: string;
      position: number;
      score: number;
      distance: number;
      experimentWeights: {
        proximity: number;
        activity: number;
        intentSimilarity: number;
        reviewScore: number;
      };
    };
  }>(
    '/discovery/track/view',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;
      const { profileId, position, score, distance, experimentWeights } = request.body;

      await discoveryService.trackProfileView(userId as any, profileId as any, {
        discoveryPosition: position,
        discoveryScore: score,
        distance,
        experimentWeights,
      });

      return { success: true };
    },
  );

  // Track discovery actions
  fastify.post<{
    Body: {
      action: 'follow' | 'skip' | 'view_full_profile';
      profileId: string;
      scrollDepth: number;
      timeOnFeed: number;
      position: number;
    };
  }>(
    '/discovery/track/action',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;
      const { action, profileId, scrollDepth, timeOnFeed, position } = request.body;

      await discoveryService.trackDiscoveryAction(userId as any, action, profileId as any, {
        scrollDepth,
        timeOnFeed,
        position,
      });

      return { success: true };
    },
  );
};

export default discoveryRoutes;
