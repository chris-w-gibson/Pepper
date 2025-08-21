import { describe, it, expect, beforeEach, vi } from 'vitest';
import buildApp from '../app';
import type { FastifyInstance } from 'fastify';
import { generateAuthToken } from '../utils/test-helpers';
import type { UserId } from '@pepper/shared';

describe('Geolocation Routes', () => {
  let app: FastifyInstance;
  let authToken: string;
  const userId = 'user123' as UserId;

  beforeEach(async () => {
    app = await buildApp({ logger: false });
    authToken = generateAuthToken({ id: userId, isVerified: true });

    // Mock geolocation service methods
    vi.spyOn(app.geolocationService, 'updateUserLocation').mockResolvedValue();
    vi.spyOn(app.geolocationService, 'getUserLocation').mockResolvedValue({
      location_lat: 37.7749,
      location_lng: -122.4194,
      location_accuracy: 10,
      location_source: 'gps',
      location_updated_at: new Date(),
    });
  });

  describe('POST /api/geolocation/update', () => {
    it('updates user location with valid coordinates', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/update',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          latitude: 37.7749,
          longitude: -122.4194,
          accuracy: 10,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.success).toBe(true);
      expect(result.accuracyLevel).toBe('high');
      expect(app.geolocationService.updateUserLocation).toHaveBeenCalledWith(
        userId,
        expect.objectContaining({
          latitude: 37.7749,
          longitude: -122.4194,
          accuracy: 10,
        }),
        'gps',
      );
    });

    it('returns medium accuracy for accuracy between 10-100', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/update',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          latitude: 37.7749,
          longitude: -122.4194,
          accuracy: 50,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.accuracyLevel).toBe('medium');
    });

    it('returns low accuracy for accuracy > 100', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/update',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          latitude: 37.7749,
          longitude: -122.4194,
          accuracy: 500,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.accuracyLevel).toBe('low');
    });

    it('rejects invalid coordinates', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/update',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          latitude: 91, // Invalid latitude
          longitude: -122.4194,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error).toBe('Invalid coordinates');
    });

    it('requires authentication', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/update',
        payload: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('GET /api/geolocation/me', () => {
    it('returns user location when available', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/me',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.hasLocation).toBe(true);
      expect(result.location).toMatchObject({
        latitude: 37.7749,
        longitude: -122.4194,
        accuracy: 10,
        source: 'gps',
        accuracyLevel: 'high',
      });
    });

    it('falls back to IP geolocation when GPS not available', async () => {
      vi.spyOn(app.geolocationService, 'getUserLocation').mockResolvedValue(null);
      vi.spyOn(app.geolocationService, 'getLocationFromIP').mockResolvedValue({
        latitude: 37.7749,
        longitude: -122.4194,
        accuracy: 5000,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/me',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.hasLocation).toBe(true);
      expect(result.location.source).toBe('ip');
      expect(result.location.accuracyLevel).toBe('low');
    });

    it('returns no location when neither GPS nor IP available', async () => {
      vi.spyOn(app.geolocationService, 'getUserLocation').mockResolvedValue(null);
      vi.spyOn(app.geolocationService, 'getLocationFromIP').mockResolvedValue(null);

      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/me',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.hasLocation).toBe(false);
    });
  });

  describe('POST /api/geolocation/proximity-check', () => {
    const targetUserId = 'user456' as UserId;

    beforeEach(() => {
      vi.spyOn(app.geolocationService, 'checkProximity').mockResolvedValue({
        withinRange: true,
        distance: 2.5,
        lastSeenA: new Date(),
        lastSeenB: new Date(),
      });
    });

    it('checks proximity between users when matched', async () => {
      // Mock database query for match check
      vi.spyOn(app.db, 'selectFrom').mockReturnValue({
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ id: 'match123' }),
      } as any);

      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/proximity-check',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          userId: targetUserId,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.withinRange).toBe(true);
      expect(result.distance).toBe(2.5);
      expect(result.canVerifyMeeting).toBe(true);
    });

    it('hides exact distance when users are not matched', async () => {
      // Mock database query for match check
      vi.spyOn(app.db, 'selectFrom').mockReturnValue({
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(null),
      } as any);

      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/proximity-check',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          userId: targetUserId,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.withinRange).toBe(true);
      expect(result.distance).toBeUndefined();
      expect(result.canVerifyMeeting).toBe(false);
    });

    it('prevents checking proximity with yourself', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/proximity-check',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          userId: userId,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error).toBe('Cannot check proximity with yourself');
    });
  });

  describe('POST /api/geolocation/nearby', () => {
    beforeEach(() => {
      vi.spyOn(app.geolocationService, 'getUsersInRadius').mockResolvedValue([
        { userId: 'user1' as UserId, distance: 1.2, lastSeen: new Date() },
        { userId: 'user2' as UserId, distance: 3.5, lastSeen: new Date() },
        { userId: userId, distance: 0, lastSeen: new Date() }, // Current user
      ]);
    });

    it('returns nearby users within radius', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/nearby',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          radiusKm: 10,
          limit: 20,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.users).toHaveLength(2); // Excludes current user
      expect(result.users[0].distance).toBe(1.2);
      expect(result.users[1].distance).toBe(3.5);
      expect(result.totalInRadius).toBe(2);
    });

    it('limits radius for non-Pepper+ users', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/nearby',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          radiusKm: 100, // Requesting 100km
        },
      });

      expect(response.statusCode).toBe(200);
      expect(app.geolocationService.getUsersInRadius).toHaveBeenCalledWith(
        37.7749,
        -122.4194,
        50, // Limited to 50km for non-Pepper+ users
        20,
      );
    });

    it('allows extended radius for Pepper+ users', async () => {
      const pepperPlusToken = generateAuthToken({
        id: userId,
        isVerified: true,
        pepper_plus: true,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/nearby',
        headers: {
          authorization: `Bearer ${pepperPlusToken}`,
        },
        payload: {
          radiusKm: 150,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(app.geolocationService.getUsersInRadius).toHaveBeenCalledWith(
        37.7749,
        -122.4194,
        150, // Allowed for Pepper+ users
        20,
      );
    });

    it('returns error when user location not available', async () => {
      vi.spyOn(app.geolocationService, 'getUserLocation').mockResolvedValue(null);

      const response = await app.inject({
        method: 'POST',
        url: '/api/geolocation/nearby',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          radiusKm: 10,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error).toBe('Location not available');
    });
  });

  describe('GET /api/geolocation/history', () => {
    it('returns location history', async () => {
      const history = [
        {
          lat: 37.7749,
          lng: -122.4194,
          accuracy: 10,
          source: 'gps',
          timestamp: Date.now() - 60000,
        },
        {
          lat: 37.7699,
          lng: -122.4244,
          accuracy: 15,
          source: 'gps',
          timestamp: Date.now() - 120000,
        },
      ];

      vi.spyOn(app.geolocationService, 'getLocationHistory').mockResolvedValue(history);

      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/history',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.history).toHaveLength(2);
      expect(result.history[0].lat).toBe(37.7749);
      expect(result.history[1].lat).toBe(37.7699);
    });
  });

  describe('GET /api/geolocation/admin/suspicious', () => {
    it('requires admin access', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/admin/suspicious',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(403);
      expect(response.json().error).toBe('Admin access required');
    });

    it('returns suspicious location reports for admin', async () => {
      const adminToken = generateAuthToken({
        id: userId,
        isVerified: true,
        isAdmin: true,
      });

      vi.spyOn(app.db, 'selectFrom').mockReturnValue({
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([
          {
            content_id: 'user789',
            details: 'Suspicious movement detected: 600km in 0.5h',
            metadata: { distance: 600, hoursDiff: 0.5 },
            created_at: new Date(),
          },
        ]),
      } as any);

      const response = await app.inject({
        method: 'GET',
        url: '/api/geolocation/admin/suspicious',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.suspiciousUsers).toHaveLength(1);
      expect(result.suspiciousUsers[0].userId).toBe('user789');
      expect(result.suspiciousUsers[0].metadata.distance).toBe(600);
    });
  });
});
