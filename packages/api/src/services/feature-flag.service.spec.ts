import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FeatureFlagService } from './feature-flag.service';
import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    keys: vi.fn(),
  },
}));

describe('FeatureFlagService', () => {
  let service: FeatureFlagService;

  beforeEach(() => {
    service = new FeatureFlagService();
    vi.clearAllMocks();
  });

  describe('getDiscoveryWeights', () => {
    const userId = 'user123' as UserId;

    it('returns cached weights if available', async () => {
      const cachedWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(cachedWeights));

      const result = await service.getDiscoveryWeights(userId);

      expect(result).toEqual(cachedWeights);
      expect(redisService.get).toHaveBeenCalledWith('feature_flags:discovery_weights:user123');
    });

    it('returns default weights when no config exists', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const result = await service.getDiscoveryWeights(userId);

      expect(result).toEqual({
        proximity: 60,
        activity: 25,
        intentSimilarity: 10,
        reviewScore: 5,
      });
    });

    it('returns experimental weights for targeted users', async () => {
      const experimentalWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      const config = {
        name: 'discovery_weights',
        value: experimentalWeights,
        rolloutPercentage: 50,
        targetedUserIds: [userId],
        updatedAt: new Date(),
      };

      vi.mocked(redisService.get)
        .mockResolvedValueOnce(null) // No cache
        .mockResolvedValueOnce(JSON.stringify(config)); // Config exists

      const result = await service.getDiscoveryWeights(userId);

      expect(result).toEqual(experimentalWeights);
      expect(redisService.set).toHaveBeenCalledWith(
        'feature_flags:discovery_weights:user123',
        JSON.stringify(experimentalWeights),
        900,
      );
    });

    it('uses consistent hashing for rollout percentage', async () => {
      const experimentalWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      const config = {
        name: 'discovery_weights',
        value: experimentalWeights,
        rolloutPercentage: 50,
        updatedAt: new Date(),
      };

      vi.mocked(redisService.get)
        .mockResolvedValueOnce(null) // No cache
        .mockResolvedValueOnce(JSON.stringify(config)); // Config exists

      // Test multiple calls return same result
      const result1 = await service.getDiscoveryWeights(userId);
      const result2 = await service.getDiscoveryWeights(userId);

      expect(result1).toEqual(result2);
    });
  });

  describe('updateDiscoveryWeights', () => {
    it('validates weights sum to 100', async () => {
      const invalidWeights = {
        proximity: 60,
        activity: 20,
        intentSimilarity: 10,
        reviewScore: 5, // Sum is 95, not 100
      };

      await expect(service.updateDiscoveryWeights(invalidWeights, 50)).rejects.toThrow(
        'Weights must sum to 100',
      );
    });

    it('stores valid weights configuration', async () => {
      const validWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      vi.mocked(redisService.keys).mockResolvedValue([]);

      await service.updateDiscoveryWeights(validWeights, 50, ['user123']);

      expect(redisService.set).toHaveBeenCalledWith(
        'feature_flags:config:discovery_weights',
        expect.stringContaining('"proximity":70'),
      );
    });

    it('busts cache after update', async () => {
      const validWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      const cachedKeys = [
        'feature_flags:discovery_weights:user123',
        'feature_flags:discovery_weights:user456',
      ];

      vi.mocked(redisService.keys).mockResolvedValue(cachedKeys);

      await service.updateDiscoveryWeights(validWeights, 50);

      expect(redisService.keys).toHaveBeenCalledWith('feature_flags:discovery_weights:*');
      expect(redisService.del).toHaveBeenCalledWith(...cachedKeys);
    });
  });

  describe('rollbackDiscoveryWeights', () => {
    it('removes config and busts cache', async () => {
      const cachedKeys = ['feature_flags:discovery_weights:user123'];
      vi.mocked(redisService.keys).mockResolvedValue(cachedKeys);

      await service.rollbackDiscoveryWeights();

      expect(redisService.del).toHaveBeenCalledWith('feature_flags:config:discovery_weights');
      expect(redisService.del).toHaveBeenCalledWith(...cachedKeys);
    });
  });

  describe('trackExposure', () => {
    it('captures analytics data', async () => {
      const userId = 'user123' as UserId;
      const weights = {
        proximity: 60,
        activity: 25,
        intentSimilarity: 10,
        reviewScore: 5,
      };

      await service.trackExposure(userId, weights, 0.75, ['user456', 'user789']);

      expect(redisService.set).toHaveBeenCalledWith(
        expect.stringMatching(/^analytics:discovery_weights:user123:\d+$/),
        expect.stringContaining('"variant":"control"'),
        604800, // 7 days
      );
    });

    it('identifies variant names correctly', async () => {
      const testCases = [
        {
          weights: { proximity: 80, activity: 10, intentSimilarity: 5, reviewScore: 5 },
          expectedVariant: 'proximity_heavy',
        },
        {
          weights: { proximity: 40, activity: 40, intentSimilarity: 10, reviewScore: 10 },
          expectedVariant: 'activity_heavy',
        },
        {
          weights: { proximity: 50, activity: 20, intentSimilarity: 20, reviewScore: 10 },
          expectedVariant: 'intent_heavy',
        },
      ];

      for (const { weights, expectedVariant } of testCases) {
        await service.trackExposure('user123' as UserId, weights, 0.5, []);

        expect(redisService.set).toHaveBeenLastCalledWith(
          expect.any(String),
          expect.stringContaining(`"variant":"${expectedVariant}"`),
          expect.any(Number),
        );
      }
    });
  });

  describe('getActiveExperiments', () => {
    it('returns empty when no experiments active', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const result = await service.getActiveExperiments();

      expect(result).toEqual({});
    });

    it('returns experiment details with user count', async () => {
      const config = {
        name: 'discovery_weights',
        value: { proximity: 70, activity: 20, intentSimilarity: 5, reviewScore: 5 },
        rolloutPercentage: 50,
        updatedAt: new Date(),
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(config));
      vi.mocked(redisService.keys).mockResolvedValue([
        'analytics:discovery_weights:user123:1234',
        'analytics:discovery_weights:user456:5678',
        'analytics:discovery_weights:user123:9012', // Same user, different event
      ]);

      const result = await service.getActiveExperiments();

      expect(result.discoveryWeights).toBeDefined();
      expect(result.discoveryWeights?.currentUsers).toBe(2); // 2 unique users
    });
  });
});
