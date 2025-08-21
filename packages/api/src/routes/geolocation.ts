import { FastifyPluginAsync } from 'fastify';
import { GeolocationService } from '../services/geolocation.service';
import type { Location } from '../services/geolocation.service';

const geolocationService = new GeolocationService();

interface UpdateLocationRequest {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

interface UpdateLocationResponse {
  success: boolean;
  accuracyLevel: 'high' | 'medium' | 'low';
}

interface GetLocationResponse {
  hasLocation: boolean;
  location?: {
    latitude: number;
    longitude: number;
    accuracy: number;
    source: string;
    lastUpdated: string;
    accuracyLevel: 'high' | 'medium' | 'low';
  };
}

interface ProximityCheckRequest {
  userId: string;
}

interface ProximityCheckResponse {
  withinRange: boolean;
  distance?: number;
  canVerifyMeeting: boolean;
}

interface NearbyUsersRequest {
  radiusKm?: number;
  limit?: number;
}

interface NearbyUsersResponse {
  users: Array<{
    userId: string;
    distance: number;
    lastSeen: string;
  }>;
  totalInRadius: number;
}

const geolocationRoutes: FastifyPluginAsync = async (fastify) => {
  // Update user location (AC1: Mobile apps send GPS snapshot)
  fastify.post<{ Body: UpdateLocationRequest; Reply: UpdateLocationResponse }>(
    '/update',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { latitude, longitude, accuracy } = request.body;

      // Validate coordinates
      if (!isValidCoordinate(latitude, longitude)) {
        return reply.code(400).send();
      }

      const location: Location = {
        latitude,
        longitude,
        accuracy,
        timestamp: new Date(),
      };

      await geolocationService.updateUserLocation(userId, location, 'gps');

      const accuracyLevel = getAccuracyLevel(accuracy);

      return reply.send({
        success: true,
        accuracyLevel,
      });
    },
  );

  // Get current user location
  fastify.get<{ Reply: GetLocationResponse }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const location = await geolocationService.getUserLocation(userId);

      if (!location) {
        // AC2: GPS denied → coarse IP geo lookup
        const ipLocation = await geolocationService.getLocationFromIP(request.ip);

        if (ipLocation) {
          await geolocationService.updateUserLocation(userId, ipLocation, 'ip');

          return reply.send({
            hasLocation: true,
            location: {
              latitude: ipLocation.latitude,
              longitude: ipLocation.longitude,
              accuracy: ipLocation.accuracy || 5000,
              source: 'ip',
              lastUpdated: new Date().toISOString(),
              accuracyLevel: 'low',
            },
          });
        }

        return reply.send({ hasLocation: false });
      }

      return reply.send({
        hasLocation: true,
        location: {
          latitude: location.location_lat,
          longitude: location.location_lng,
          accuracy: location.location_accuracy,
          source: location.location_source,
          lastUpdated: location.location_updated_at.toISOString(),
          accuracyLevel: getAccuracyLevel(location.location_accuracy),
        },
      });
    },
  );

  // Check proximity with another user (AC3: Verify in-person meetings)
  fastify.post<{ Body: ProximityCheckRequest; Reply: ProximityCheckResponse }>(
    '/proximity-check',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const currentUserId = request.user.id;
      const { userId: targetUserId } = request.body;

      if (currentUserId === targetUserId) {
        return reply.code(400).send();
      }

      const result = await geolocationService.checkProximity(currentUserId, targetUserId as UserId);

      // Only reveal exact distance if users are matched
      const match = await fastify.db
        .selectFrom('matches')
        .select('id')
        .where('unmatched_at', 'is', null)
        .where((eb) =>
          eb.or([
            eb.and([eb('user_a_id', '=', currentUserId), eb('user_b_id', '=', targetUserId)]),
            eb.and([eb('user_a_id', '=', targetUserId), eb('user_b_id', '=', currentUserId)]),
          ]),
        )
        .executeTakeFirst();

      return reply.send({
        withinRange: result.withinRange,
        distance: match ? result.distance : undefined,
        canVerifyMeeting: result.withinRange && !!match,
      });
    },
  );

  // Get nearby users for discovery
  fastify.post<{ Body: NearbyUsersRequest; Reply: NearbyUsersResponse }>(
    '/nearby',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { radiusKm = 50, limit = 20 } = request.body;

      // Get user's location
      const userLocation = await geolocationService.getUserLocation(userId);

      if (!userLocation) {
        return reply.code(400).send();
      }

      // Limit radius for non-Pepper+ users
      const maxRadius = request.user.pepper_plus ? 200 : 50;
      const actualRadius = Math.min(radiusKm, maxRadius);

      const nearbyUsers = await geolocationService.getUsersInRadius(
        userLocation.location_lat,
        userLocation.location_lng,
        actualRadius,
        limit,
      );

      // Filter out the requesting user
      const filtered = nearbyUsers.filter((u) => u.userId !== userId);

      return reply.send({
        users: filtered.map((u) => ({
          userId: u.userId,
          distance: Math.round(u.distance * 10) / 10, // Round to 1 decimal
          lastSeen: u.lastSeen.toISOString(),
        })),
        totalInRadius: filtered.length,
      });
    },
  );

  // Get location history (for debugging/support)
  fastify.get(
    '/history',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const history = await geolocationService.getLocationHistory(userId);

      return reply.send({
        history: history.map((h) => ({
          ...h,
          timestamp: new Date(h.timestamp).toISOString(),
        })),
      });
    },
  );

  // Admin endpoint to check for location spoofing
  fastify.get(
    '/admin/suspicious',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send();
        }
      },
    },
    async (request, reply) => {
      // Get recent location spoofing reports
      const suspicious = await fastify.db
        .selectFrom('user_reports')
        .select(['reported_user_id', 'description', 'device_info', 'created_at'])
        .where('report_type', '=', 'other')
        .where('status', '=', 'pending')
        .orderBy('created_at', 'desc')
        .limit(50)
        .execute();

      return reply.send({
        suspiciousUsers: suspicious.map((s) => ({
          userId: s.reported_user_id,
          details: s.description,
          metadata: s.device_info || {},
          reportedAt: s.created_at.toISOString(),
        })),
      });
    },
  );
};

// Helper functions
function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function getAccuracyLevel(accuracy?: number): 'high' | 'medium' | 'low' {
  if (!accuracy) return 'low';
  if (accuracy <= 10) return 'high';
  if (accuracy <= 100) return 'medium';
  return 'low';
}

export default geolocationRoutes;
