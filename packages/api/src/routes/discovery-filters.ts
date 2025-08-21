import { FastifyPluginAsync } from 'fastify';
import { DiscoveryFilterService } from '../services/discovery-filter.service';
import type { UserId, DatingType } from '@pepper/shared';

const filterService = new DiscoveryFilterService();

interface GetFiltersResponse {
  filters: {
    distanceKm?: number;
    minAge?: number;
    maxAge?: number;
    datingTypes?: string[];
    isVerifiedOnly?: boolean;
    hasPhotoOnly?: boolean;
    activeInLastDays?: number;
  };
  limits: {
    maxDistance: number;
    canFilterVerified: boolean;
    canFilterActiveInDays: boolean;
  };
  presets: Array<{
    id: string;
    name: string;
    filters: any;
    isPepperPlusOnly: boolean;
    isLocked?: boolean;
  }>;
}

interface UpdateFiltersRequest {
  distanceKm?: number;
  minAge?: number;
  maxAge?: number;
  datingTypes?: DatingType[];
  isVerifiedOnly?: boolean;
  hasPhotoOnly?: boolean;
  activeInLastDays?: number;
}

interface UpdateFiltersResponse {
  filters: {
    distanceKm?: number;
    minAge?: number;
    maxAge?: number;
    datingTypes?: string[];
    isVerifiedOnly?: boolean;
    hasPhotoOnly?: boolean;
    activeInLastDays?: number;
  };
  appliedRestrictions?: string[];
}

interface ApplyPresetRequest {
  presetId: string;
}

const discoveryFilterRoutes: FastifyPluginAsync = async (fastify) => {
  // Get current filters and available options
  fastify.get<{ Reply: GetFiltersResponse }>(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const isPepperPlus = request.user.pepper_plus || false;

      // Get current filters
      const filters = await filterService.getUserFilters(userId, isPepperPlus);

      // Get limits based on subscription
      const limits = filterService.getFilterLimits(isPepperPlus);

      // Get available presets
      const userDatingType = await fastify.db
        .selectFrom('users')
        .select('dating_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      const presets = filterService
        .getAvailablePresets(userDatingType?.dating_type || 'Undeclared', isPepperPlus)
        .map((preset) => ({
          ...preset,
          isLocked: preset.isPepperPlusOnly && !isPepperPlus,
        }));

      return reply.send({
        filters,
        limits,
        presets,
      });
    },
  );

  // Update filters (AC2: Filter state passed to Discovery API)
  fastify.put<{ Body: UpdateFiltersRequest; Reply: UpdateFiltersResponse }>(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const isPepperPlus = request.user.pepper_plus || false;
      const appliedRestrictions: string[] = [];

      // Check for Pepper+ only filters
      if (!isPepperPlus) {
        if (request.body.isVerifiedOnly) {
          appliedRestrictions.push('Verified-only filter requires Pepper+');
          delete request.body.isVerifiedOnly;
        }
        if (request.body.distanceKm && request.body.distanceKm > 50) {
          appliedRestrictions.push('Distance limited to 50km for free users');
          request.body.distanceKm = 50;
        }
      }

      // Save filters
      const savedFilters = await filterService.saveUserFilters(userId, request.body);

      return reply.send({
        filters: savedFilters,
        appliedRestrictions: appliedRestrictions.length > 0 ? appliedRestrictions : undefined,
      });
    },
  );

  // Clear filters (AC3: Clearing filters resets to defaults)
  fastify.delete(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;

      await filterService.clearUserFilters(userId);

      const defaultFilters = filterService.getDefaultFilters();

      return reply.send({
        filters: defaultFilters,
        message: 'Filters reset to defaults',
      });
    },
  );

  // Apply preset filter
  fastify.post<{ Body: ApplyPresetRequest }>(
    '/preset',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const isPepperPlus = request.user.pepper_plus || false;
      const { presetId } = request.body;

      // Get user's dating type for dynamic presets
      const user = await fastify.db
        .selectFrom('users')
        .select('dating_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      const presets = filterService.getAvailablePresets(
        user?.dating_type || 'Undeclared',
        isPepperPlus,
      );

      const preset = presets.find((p) => p.id === presetId);

      if (!preset) {
        return reply.code(404).send();
      }

      // Check if preset is locked for free users
      if (preset.isPepperPlusOnly && !isPepperPlus) {
        return reply.code(402).send({
          error: 'This filter preset requires Pepper+',
          code: 'PEPPER_PLUS_REQUIRED',
          upgradeUrl: '/settings/pepper-plus',
        });
      }

      // Apply preset filters
      const savedFilters = await filterService.saveUserFilters(userId, preset.filters);

      return reply.send({
        filters: savedFilters,
        presetApplied: preset.name,
      });
    },
  );

  // Get filter statistics (for analytics)
  fastify.get(
    '/stats',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;

      // Get how many users would match with current filters
      const filters = await filterService.getUserFilters(userId);

      // Get user's location
      const userLocation = await fastify.db
        .selectFrom('profiles')
        .select(['location_lat', 'location_lng'])
        .where('user_id', '=', userId)
        .executeTakeFirst();

      if (!userLocation?.location_lat || !userLocation?.location_lng) {
        return reply.send({
          potentialMatches: 0,
          message: 'Location not available',
        });
      }

      // Build query with filters
      let query = fastify.db
        .selectFrom('users')
        .innerJoin('profiles', 'users.id', 'profiles.user_id')
        .where('users.id', '!=', userId)
        .where('users.is_suspended', '=', false);

      // Apply filters
      query = filterService.applyFiltersToQuery(
        query,
        filters,
        userLocation.location_lat,
        userLocation.location_lng,
      );

      // Count potential matches
      const result = await query
        .select(fastify.db.fn.count('users.id').as('count'))
        .executeTakeFirst();

      return reply.send({
        potentialMatches: Number(result?.count || 0),
        activeFilters: Object.keys(filters).filter(
          (key) => filters[key as keyof typeof filters] !== undefined,
        ),
      });
    },
  );
};

export default discoveryFilterRoutes;
