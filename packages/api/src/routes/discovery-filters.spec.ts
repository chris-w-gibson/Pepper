import { describe, it, expect, beforeEach, vi } from 'vitest';
import buildApp from '../app';
import type { FastifyInstance } from 'fastify';
import { generateAuthToken } from '../utils/test-helpers';
import type { UserId } from '@pepper/shared';

describe('Discovery Filter Routes', () => {
  let app: FastifyInstance;
  let authToken: string;
  let pepperPlusToken: string;
  const userId = 'user123' as UserId;

  beforeEach(async () => {
    app = await buildApp({ logger: false });
    authToken = generateAuthToken({ id: userId, isVerified: true });
    pepperPlusToken = generateAuthToken({
      id: userId,
      isVerified: true,
      pepper_plus: true,
    });

    // Mock database queries
    vi.spyOn(app.db, 'selectFrom').mockReturnValue({
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue({
        dating_type: 'Active',
      }),
    } as any);
  });

  describe('GET /api/discovery-filters', () => {
    it('returns current filters and options', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result).toHaveProperty('filters');
      expect(result).toHaveProperty('limits');
      expect(result).toHaveProperty('presets');
    });

    it('shows different limits for free vs Pepper+ users', async () => {
      const freeResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      const pepperPlusResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${pepperPlusToken}`,
        },
      });

      const freeLimits = freeResponse.json().limits;
      const plusLimits = pepperPlusResponse.json().limits;

      expect(freeLimits.maxDistance).toBe(50);
      expect(plusLimits.maxDistance).toBe(200);
      expect(freeLimits.canFilterVerified).toBe(false);
      expect(plusLimits.canFilterVerified).toBe(true);
    });

    it('marks Pepper+ presets as locked for free users', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      const result = response.json();
      const verifiedPreset = result.presets.find((p: any) => p.id === 'verified');

      expect(verifiedPreset?.isLocked).toBe(true);
      expect(verifiedPreset?.isPepperPlusOnly).toBe(true);
    });
  });

  describe('PUT /api/discovery-filters', () => {
    it('updates filters successfully', async () => {
      const filters = {
        distanceKm: 30,
        minAge: 25,
        maxAge: 35,
        datingTypes: ['Active', 'Fun'],
        hasPhotoOnly: true,
      };

      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: filters,
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters).toMatchObject(filters);
    });

    it('restricts distance for free users', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          distanceKm: 100, // Over free limit
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters.distanceKm).toBe(50);
      expect(result.appliedRestrictions).toContain('Distance limited to 50km for free users');
    });

    it('removes Pepper+ only filters for free users', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          isVerifiedOnly: true,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters.isVerifiedOnly).toBeUndefined();
      expect(result.appliedRestrictions).toContain('Verified-only filter requires Pepper+');
    });

    it('allows all filters for Pepper+ users', async () => {
      const filters = {
        distanceKm: 150,
        isVerifiedOnly: true,
        activeInLastDays: 7,
      };

      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${pepperPlusToken}`,
        },
        payload: filters,
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters).toMatchObject(filters);
      expect(result.appliedRestrictions).toBeUndefined();
    });
  });

  describe('DELETE /api/discovery-filters', () => {
    it('clears filters and returns defaults', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/api/v1/discovery/discovery-filters',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters).toEqual({
        distanceKm: 50,
        minAge: 18,
        maxAge: 100,
        hasPhotoOnly: true,
      });
      expect(result.message).toBe('Filters reset to defaults');
    });
  });

  describe('POST /api/discovery-filters/preset', () => {
    it('applies preset successfully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/discovery/discovery-filters/preset',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          presetId: 'nearby',
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters.distanceKm).toBe(25);
      expect(result.filters.hasPhotoOnly).toBe(true);
      expect(result.presetApplied).toBe('Nearby Active Users');
    });

    it('returns 404 for invalid preset', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/discovery/discovery-filters/preset',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          presetId: 'invalid',
        },
      });

      expect(response.statusCode).toBe(404);
    });

    it('requires Pepper+ for premium presets', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/discovery/discovery-filters/preset',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          presetId: 'verified',
        },
      });

      expect(response.statusCode).toBe(402);
      const result = response.json();
      expect(result.code).toBe('PEPPER_PLUS_REQUIRED');
    });

    it('allows premium presets for Pepper+ users', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/discovery/discovery-filters/preset',
        headers: {
          authorization: `Bearer ${pepperPlusToken}`,
        },
        payload: {
          presetId: 'verified',
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.filters.isVerifiedOnly).toBe(true);
    });
  });

  describe('GET /api/discovery-filters/stats', () => {
    it('returns potential match count', async () => {
      // Mock user location
      vi.spyOn(app.db, 'selectFrom').mockReturnValue({
        select: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          location_lat: 37.7749,
          location_lng: -122.4194,
          count: '42',
        }),
      } as any);

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters/stats',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.potentialMatches).toBe(42);
      expect(result.activeFilters).toBeInstanceOf(Array);
    });

    it('returns 0 matches when location not available', async () => {
      vi.spyOn(app.db, 'selectFrom').mockReturnValue({
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(null),
      } as any);

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/discovery/discovery-filters/stats',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const result = response.json();
      expect(result.potentialMatches).toBe(0);
      expect(result.message).toBe('Location not available');
    });
  });
});
