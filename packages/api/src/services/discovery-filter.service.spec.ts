import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DiscoveryFilterService } from './discovery-filter.service';
import { db } from '../db';
import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

describe('DiscoveryFilterService', () => {
  let service: DiscoveryFilterService;

  beforeEach(() => {
    service = new DiscoveryFilterService();
    vi.clearAllMocks();
  });

  describe('saveUserFilters', () => {
    const userId = 'user123' as UserId;

    it('saves and sanitizes filters', async () => {
      const filters = {
        distanceKm: 75,
        minAge: 25,
        maxAge: 35,
        datingTypes: ['Active', 'Fun'] as any,
        hasPhotoOnly: true,
      };

      const mockDb = {
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      };

      const result = await service.saveUserFilters(userId, filters, mockDb as any);

      expect(result).toEqual(filters);
      expect(mockDb.updateTable).toHaveBeenCalledWith('profiles');
      expect(mockDb.set).toHaveBeenCalledWith({
        discovery_filters: JSON.stringify(filters),
      });
      expect(redisService.set).toHaveBeenCalled();
    });

    it('sanitizes invalid distance values', async () => {
      const filters = {
        distanceKm: 500, // Over max
      };

      const mockDb = {
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      };

      const result = await service.saveUserFilters(userId, filters, mockDb as any);

      expect(result.distanceKm).toBe(200); // Max allowed
    });

    it('sanitizes invalid age values', async () => {
      const filters = {
        minAge: 15, // Under 18
        maxAge: 120, // Over 100
      };

      const mockDb = {
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      };

      const result = await service.saveUserFilters(userId, filters, mockDb as any);

      expect(result.minAge).toBe(18);
      expect(result.maxAge).toBe(100);
    });
  });

  describe('getUserFilters', () => {
    const userId = 'user123' as UserId;

    it('returns cached filters if available', async () => {
      const cachedFilters = {
        distanceKm: 50,
        minAge: 25,
        maxAge: 35,
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(cachedFilters));

      const result = await service.getUserFilters(userId, false);

      expect(result).toEqual(cachedFilters);
      expect(redisService.get).toHaveBeenCalledWith(`filters:${userId}`);
    });

    it('fetches from database if not cached', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const dbFilters = {
        distanceKm: 50,
        minAge: 25,
        maxAge: 35,
      };

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          discovery_filters: JSON.stringify(dbFilters),
        }),
      };

      const result = await service.getUserFilters(userId, false, mockDb as any);

      expect(result).toEqual(dbFilters);
      expect(redisService.set).toHaveBeenCalled();
    });

    it('returns defaults if no saved filters', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(null),
      };

      const result = await service.getUserFilters(userId, false, mockDb as any);

      expect(result).toEqual({
        distanceKm: 50,
        minAge: 18,
        maxAge: 100,
        hasPhotoOnly: true,
      });
    });

    it('applies Pepper+ restrictions for free users', async () => {
      const filters = {
        distanceKm: 150, // Over free limit
        isVerifiedOnly: true, // Pepper+ only
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(filters));

      const result = await service.getUserFilters(userId, false);

      expect(result.distanceKm).toBe(50); // Limited
      expect(result.isVerifiedOnly).toBeUndefined(); // Removed
    });

    it('allows full filters for Pepper+ users', async () => {
      const filters = {
        distanceKm: 150,
        isVerifiedOnly: true,
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(filters));

      const result = await service.getUserFilters(userId, true);

      expect(result).toEqual(filters);
    });
  });

  describe('clearUserFilters', () => {
    const userId = 'user123' as UserId;

    it('clears filters from database and cache', async () => {
      const mockDb = {
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      };

      await service.clearUserFilters(userId, mockDb as any);

      expect(mockDb.set).toHaveBeenCalledWith({
        discovery_filters: null,
      });
      expect(redisService.del).toHaveBeenCalledWith(`filters:${userId}`);
    });
  });

  describe('getAvailablePresets', () => {
    it('returns all presets for Pepper+ users', () => {
      const presets = service.getAvailablePresets('Active', true);

      expect(presets).toHaveLength(4);
      expect(presets.some((p) => p.isPepperPlusOnly)).toBe(true);
    });

    it('filters out Pepper+ only presets for free users', () => {
      const presets = service.getAvailablePresets('Active', false);

      expect(presets.every((p) => !p.isPepperPlusOnly)).toBe(true);
    });

    it('populates same_type preset with user dating type', () => {
      const presets = service.getAvailablePresets('Fun', false);
      const sameTypePreset = presets.find((p) => p.id === 'same_type');

      expect(sameTypePreset?.filters.datingTypes).toEqual(['Fun']);
    });
  });

  describe('applyFiltersToQuery', () => {
    it('applies age filters correctly', () => {
      const mockQuery = {
        where: vi.fn().mockReturnThis(),
      };

      const filters = {
        minAge: 25,
        maxAge: 35,
      };

      service.applyFiltersToQuery(mockQuery, filters);

      expect(mockQuery.where).toHaveBeenCalledTimes(2);
    });

    it('applies dating type filter', () => {
      const mockQuery = {
        where: vi.fn().mockReturnThis(),
      };

      const filters = {
        datingTypes: ['Active', 'Fun'] as any,
      };

      service.applyFiltersToQuery(mockQuery, filters);

      expect(mockQuery.where).toHaveBeenCalledWith('users.dating_type', 'in', ['Active', 'Fun']);
    });

    it('applies boolean filters', () => {
      const mockQuery = {
        where: vi.fn().mockReturnThis(),
      };

      const filters = {
        isVerifiedOnly: true,
        hasPhotoOnly: true,
      };

      service.applyFiltersToQuery(mockQuery, filters);

      expect(mockQuery.where).toHaveBeenCalledWith('users.is_verified', '=', true);
      expect(mockQuery.where).toHaveBeenCalledWith('profiles.photo_urls', 'is not', null);
    });

    it('applies activity filter', () => {
      const mockQuery = {
        where: vi.fn().mockReturnThis(),
      };

      const filters = {
        activeInLastDays: 7,
      };

      service.applyFiltersToQuery(mockQuery, filters);

      expect(mockQuery.where).toHaveBeenCalledWith('users.last_active_at', '>=', expect.any(Date));
    });
  });

  describe('getFilterLimits', () => {
    it('returns free user limits', () => {
      const limits = service.getFilterLimits(false);

      expect(limits).toEqual({
        maxDistance: 50,
        canFilterVerified: false,
        canFilterActiveInDays: false,
      });
    });

    it('returns Pepper+ user limits', () => {
      const limits = service.getFilterLimits(true);

      expect(limits).toEqual({
        maxDistance: 200,
        canFilterVerified: true,
        canFilterActiveInDays: true,
      });
    });
  });
});
