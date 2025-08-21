import { describe, it, expect, beforeEach, vi } from 'vitest';
import buildApp from '../app';
import type { FastifyInstance } from 'fastify';
import { generateAuthToken } from '../utils/test-helpers';

// Mock the feature flag service
vi.mock('../services/feature-flag.service', () => ({
  FeatureFlagService: vi.fn().mockImplementation(() => ({
    getActiveExperiments: vi.fn(),
    updateDiscoveryWeights: vi.fn(),
    rollbackDiscoveryWeights: vi.fn(),
    trackExposure: vi.fn(),
    getDiscoveryWeights: vi.fn(),
  })),
}));

describe('Admin Feature Flag Routes', () => {
  let app: FastifyInstance;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    app = await buildApp({ logger: false });

    // Generate tokens
    adminToken = generateAuthToken({
      id: 'admin123',
      isVerified: true,
      isAdmin: true,
    } as any);

    userToken = generateAuthToken({
      id: 'user123',
      isVerified: true,
    });
  });

  describe('GET /api/admin/feature-flags/experiments', () => {
    it('requires admin access', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/feature-flags/experiments',
        headers: {
          authorization: `Bearer ${userToken}`,
        },
      });

      expect(response.statusCode).toBe(403);
    });

    it('returns active experiments for admin', async () => {
      const mockExperiments = {
        discoveryWeights: {
          config: {
            name: 'discovery_weights',
            value: { proximity: 70, activity: 20, intentSimilarity: 5, reviewScore: 5 },
            rolloutPercentage: 50,
            updatedAt: new Date(),
          },
          currentUsers: 150,
        },
      };

      const featureFlagService = app.featureFlagService as any;
      featureFlagService.getActiveExperiments.mockResolvedValue(mockExperiments);

      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/feature-flags/experiments',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.experiments).toEqual(mockExperiments);
    });
  });

  describe('PUT /api/admin/feature-flags/discovery-weights', () => {
    it('updates discovery weights', async () => {
      const newWeights = {
        weights: {
          proximity: 70,
          activity: 20,
          intentSimilarity: 5,
          reviewScore: 5,
        },
        rolloutPercentage: 25,
        targetedUserIds: ['user456'],
      };

      const response = await app.inject({
        method: 'PUT',
        url: '/api/admin/feature-flags/discovery-weights',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: newWeights,
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.success).toBe(true);
      expect(result.propagationTime).toBe('15 minutes');
    });

    it('validates weight sum', async () => {
      const invalidWeights = {
        weights: {
          proximity: 60,
          activity: 20,
          intentSimilarity: 10,
          reviewScore: 5, // Sum is 95, not 100
        },
        rolloutPercentage: 50,
      };

      const featureFlagService = app.featureFlagService as any;
      featureFlagService.updateDiscoveryWeights.mockRejectedValue(
        new Error('Weights must sum to 100'),
      );

      const response = await app.inject({
        method: 'PUT',
        url: '/api/admin/feature-flags/discovery-weights',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: invalidWeights,
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /api/admin/feature-flags/discovery-weights/rollback', () => {
    it('rolls back to default weights', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/feature-flags/discovery-weights/rollback',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.success).toBe(true);
      expect(result.effectiveImmediately).toBe(true);
    });
  });

  describe('POST /api/admin/feature-flags/track-exposure', () => {
    it('tracks user exposure to experiment', async () => {
      const exposureData = {
        userId: 'user123',
        weights: {
          proximity: 60,
          activity: 25,
          intentSimilarity: 10,
          reviewScore: 5,
        },
        scrollDepth: 0.75,
        followedUserIds: ['user456', 'user789'],
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/feature-flags/track-exposure',
        headers: {
          authorization: `Bearer ${userToken}`,
        },
        payload: exposureData,
      });

      expect(response.statusCode).toBe(200);

      const featureFlagService = app.featureFlagService as any;
      expect(featureFlagService.trackExposure).toHaveBeenCalledWith(
        'user123',
        exposureData.weights,
        0.75,
        ['user456', 'user789'],
      );
    });
  });

  describe('GET /api/admin/feature-flags/discovery-weights/:userId', () => {
    it('returns user weights for debugging', async () => {
      const mockWeights = {
        proximity: 70,
        activity: 20,
        intentSimilarity: 5,
        reviewScore: 5,
      };

      const featureFlagService = app.featureFlagService as any;
      featureFlagService.getDiscoveryWeights.mockResolvedValue(mockWeights);

      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/feature-flags/discovery-weights/user123',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.userId).toBe('user123');
      expect(result.weights).toEqual(mockWeights);
    });
  });
});
