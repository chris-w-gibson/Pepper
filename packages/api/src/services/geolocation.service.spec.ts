import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GeolocationService } from './geolocation.service';
import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    lpush: vi.fn(),
    ltrim: vi.fn(),
    expire: vi.fn(),
    lrange: vi.fn(),
  },
}));

describe('GeolocationService', () => {
  let service: GeolocationService;

  beforeEach(() => {
    service = new GeolocationService();
    vi.clearAllMocks();
  });

  describe('updateUserLocation', () => {
    const userId = 'user123' as UserId;
    const location = {
      latitude: 37.7749,
      longitude: -122.4194,
      accuracy: 10,
      timestamp: new Date(),
    };

    it('updates user location with GPS source', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(null),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      };

      await service.updateUserLocation(userId, location, 'gps', mockDb as any);

      expect(mockDb.updateTable).toHaveBeenCalledWith('profiles');
      expect(mockDb.set).toHaveBeenCalledWith({
        location_lat: location.latitude,
        location_lng: location.longitude,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: expect.any(Date),
      });
      expect(redisService.set).toHaveBeenCalled();
    });

    it('detects location spoofing when moving >500km in <1h', async () => {
      const previousLocation = {
        location_lat: 34.0522,
        location_lng: -118.2437,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
      };

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(previousLocation),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
      };

      await service.updateUserLocation(userId, location, 'gps', mockDb as any);

      expect(mockDb.insertInto).toHaveBeenCalledWith('moderation_queue');
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          content_type: 'user_report',
          content_id: userId,
          reason: 'location_spoofing',
          severity_score: 80,
          priority: 'high',
        }),
      );
    });
  });

  describe('getUserLocation', () => {
    const userId = 'user123' as UserId;

    it('returns cached location if available', async () => {
      const cachedData = JSON.stringify({
        lat: 37.7749,
        lng: -122.4194,
        accuracy: 10,
        source: 'gps',
        timestamp: Date.now(),
      });

      vi.mocked(redisService.get).mockResolvedValue(cachedData);

      const result = await service.getUserLocation(userId);

      expect(result).toEqual({
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: expect.any(Date),
      });
      expect(redisService.get).toHaveBeenCalledWith(`location:${userId}`);
    });

    it('fetches from database if not cached', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const dbLocation = {
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(),
      };

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(dbLocation),
      };

      const result = await service.getUserLocation(userId, mockDb as any);

      expect(result).toEqual(dbLocation);
      expect(redisService.set).toHaveBeenCalled();
    });
  });

  describe('checkProximity', () => {
    const userIdA = 'userA' as UserId;
    const userIdB = 'userB' as UserId;

    it('returns within range when users are less than 5km apart', async () => {
      const locationA = {
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(),
      };

      const locationB = {
        location_lat: 37.7849,
        location_lng: -122.4094,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(),
      };

      vi.mocked(redisService.get).mockImplementation((key) => {
        if (key === `location:${userIdA}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationA.location_lat,
              lng: locationA.location_lng,
              accuracy: locationA.location_accuracy,
              source: locationA.location_source,
              timestamp: locationA.location_updated_at.getTime(),
            }),
          );
        }
        if (key === `location:${userIdB}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationB.location_lat,
              lng: locationB.location_lng,
              accuracy: locationB.location_accuracy,
              source: locationB.location_source,
              timestamp: locationB.location_updated_at.getTime(),
            }),
          );
        }
        return Promise.resolve(null);
      });

      const result = await service.checkProximity(userIdA, userIdB);

      expect(result.withinRange).toBe(true);
      expect(result.distance).toBeLessThan(5);
    });

    it('returns not within range when users are more than 5km apart', async () => {
      const locationA = {
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(),
      };

      const locationB = {
        location_lat: 34.0522,
        location_lng: -118.2437,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(),
      };

      vi.mocked(redisService.get).mockImplementation((key) => {
        if (key === `location:${userIdA}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationA.location_lat,
              lng: locationA.location_lng,
              accuracy: locationA.location_accuracy,
              source: locationA.location_source,
              timestamp: locationA.location_updated_at.getTime(),
            }),
          );
        }
        if (key === `location:${userIdB}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationB.location_lat,
              lng: locationB.location_lng,
              accuracy: locationB.location_accuracy,
              source: locationB.location_source,
              timestamp: locationB.location_updated_at.getTime(),
            }),
          );
        }
        return Promise.resolve(null);
      });

      const result = await service.checkProximity(userIdA, userIdB);

      expect(result.withinRange).toBe(false);
      expect(result.distance).toBeGreaterThan(300);
    });
  });

  describe('validateGeoMatch', () => {
    const userIdA = 'userA' as UserId;
    const userIdB = 'userB' as UserId;
    const conversationStartTime = new Date();

    it('validates geo match when users meet proximity requirements', async () => {
      const locationA = {
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(conversationStartTime.getTime() + 2 * 60 * 60 * 1000), // 2 hours after conversation start
      };

      const locationB = {
        location_lat: 37.7799,
        location_lng: -122.4144,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(conversationStartTime.getTime() + 3 * 60 * 60 * 1000), // 3 hours after conversation start
      };

      vi.mocked(redisService.get).mockImplementation((key) => {
        if (key === `location:${userIdA}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationA.location_lat,
              lng: locationA.location_lng,
              accuracy: locationA.location_accuracy,
              source: locationA.location_source,
              timestamp: locationA.location_updated_at.getTime(),
            }),
          );
        }
        if (key === `location:${userIdB}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationB.location_lat,
              lng: locationB.location_lng,
              accuracy: locationB.location_accuracy,
              source: locationB.location_source,
              timestamp: locationB.location_updated_at.getTime(),
            }),
          );
        }
        return Promise.resolve(null);
      });

      const result = await service.validateGeoMatch(userIdA, userIdB, conversationStartTime);

      expect(result.isValid).toBe(true);
      expect(result.distance).toBeLessThan(5);
    });

    it('invalidates geo match when locations are outside conversation window', async () => {
      const locationA = {
        location_lat: 37.7749,
        location_lng: -122.4194,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(conversationStartTime.getTime() - 48 * 60 * 60 * 1000), // 48 hours before conversation
      };

      const locationB = {
        location_lat: 37.7799,
        location_lng: -122.4144,
        location_accuracy: 10,
        location_source: 'gps',
        location_updated_at: new Date(conversationStartTime.getTime() - 48 * 60 * 60 * 1000), // 48 hours before conversation
      };

      vi.mocked(redisService.get).mockImplementation((key) => {
        if (key === `location:${userIdA}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationA.location_lat,
              lng: locationA.location_lng,
              accuracy: locationA.location_accuracy,
              source: locationA.location_source,
              timestamp: locationA.location_updated_at.getTime(),
            }),
          );
        }
        if (key === `location:${userIdB}`) {
          return Promise.resolve(
            JSON.stringify({
              lat: locationB.location_lat,
              lng: locationB.location_lng,
              accuracy: locationB.location_accuracy,
              source: locationB.location_source,
              timestamp: locationB.location_updated_at.getTime(),
            }),
          );
        }
        return Promise.resolve(null);
      });

      const result = await service.validateGeoMatch(userIdA, userIdB, conversationStartTime);

      expect(result.isValid).toBe(false);
    });
  });

  describe('getLocationFromIP', () => {
    it('returns mocked location for IP address', async () => {
      const result = await service.getLocationFromIP('192.168.1.1');

      expect(result).toBeTruthy();
      expect(result?.latitude).toBeGreaterThanOrEqual(37.7249);
      expect(result?.latitude).toBeLessThanOrEqual(37.8249);
      expect(result?.longitude).toBeGreaterThanOrEqual(-122.4694);
      expect(result?.longitude).toBeLessThanOrEqual(-122.3694);
      expect(result?.accuracy).toBe(5000);
    });
  });

  describe('getUsersInRadius', () => {
    it('returns users within specified radius', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        having: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([
          {
            id: 'user1',
            location_lat: 37.7799,
            location_lng: -122.4144,
            location_updated_at: new Date(),
            distance: 0.8,
          },
          {
            id: 'user2',
            location_lat: 37.7699,
            location_lng: -122.4244,
            location_updated_at: new Date(),
            distance: 1.2,
          },
        ]),
      };

      const result = await service.getUsersInRadius(37.7749, -122.4194, 5, 10, mockDb as any);

      expect(result).toHaveLength(2);
      expect(result[0].distance).toBe(0.8);
      expect(result[1].distance).toBe(1.2);
    });
  });

  describe('getLocationHistory', () => {
    const userId = 'user123' as UserId;

    it('returns location history from Redis', async () => {
      const history = [
        JSON.stringify({
          lat: 37.7749,
          lng: -122.4194,
          accuracy: 10,
          source: 'gps',
          timestamp: Date.now() - 60000,
        }),
        JSON.stringify({
          lat: 37.7699,
          lng: -122.4244,
          accuracy: 15,
          source: 'gps',
          timestamp: Date.now() - 120000,
        }),
      ];

      vi.mocked(redisService.lrange).mockResolvedValue(history);

      const result = await service.getLocationHistory(userId, 2);

      expect(result).toHaveLength(2);
      expect(result[0].lat).toBe(37.7749);
      expect(result[1].lat).toBe(37.7699);
    });
  });
});
