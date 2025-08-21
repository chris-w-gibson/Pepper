import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, DatingType } from '@pepper/shared';
import { redisService } from './redis.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface DiscoveryFilters {
  distanceKm?: number;
  minAge?: number;
  maxAge?: number;
  datingTypes?: DatingType[];
  isVerifiedOnly?: boolean;
  hasPhotoOnly?: boolean;
  activeInLastDays?: number;
}

export interface FilterPreset {
  id: string;
  name: string;
  filters: DiscoveryFilters;
  isPepperPlusOnly: boolean;
}

export class DiscoveryFilterService {
  private readonly FILTER_CACHE_TTL = 3600; // 1 hour
  private readonly DEFAULT_DISTANCE_KM = 50;
  private readonly DEFAULT_MIN_AGE = 18;
  private readonly DEFAULT_MAX_AGE = 100;
  private readonly MAX_FREE_DISTANCE_KM = 50;
  private readonly MAX_PEPPER_PLUS_DISTANCE_KM = 200;

  private readonly filterPresets: FilterPreset[] = [
    {
      id: 'nearby',
      name: 'Nearby Active Users',
      filters: {
        distanceKm: 25,
        activeInLastDays: 7,
        hasPhotoOnly: true,
      },
      isPepperPlusOnly: false,
    },
    {
      id: 'verified',
      name: 'Verified Profiles',
      filters: {
        isVerifiedOnly: true,
        hasPhotoOnly: true,
      },
      isPepperPlusOnly: true,
    },
    {
      id: 'same_type',
      name: 'Same Dating Type',
      filters: {
        // Will be filled dynamically based on user's type
      },
      isPepperPlusOnly: false,
    },
    {
      id: 'wide_search',
      name: 'Extended Range',
      filters: {
        distanceKm: 150,
      },
      isPepperPlusOnly: true,
    },
  ];

  async saveUserFilters(
    userId: UserId,
    filters: DiscoveryFilters,
    trx: KyselyDatabase = db,
  ): Promise<DiscoveryFilters> {
    // Validate and sanitize filters
    const sanitized = this.sanitizeFilters(filters);

    // Save to database
    await trx
      .updateTable('profiles')
      .set({
        discovery_filters: JSON.stringify(sanitized),
      })
      .where('user_id', '=', userId)
      .execute();

    // Update cache
    const cacheKey = `filters:${userId}`;
    await redisService.set(cacheKey, JSON.stringify(sanitized), this.FILTER_CACHE_TTL);

    return sanitized;
  }

  async getUserFilters(
    userId: UserId,
    isPepperPlus: boolean = false,
    trx: KyselyDatabase = db,
  ): Promise<DiscoveryFilters> {
    // Check cache first
    const cacheKey = `filters:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      const filters = JSON.parse(cached);
      return this.applyPepperPlusRestrictions(filters, isPepperPlus);
    }

    // Get from database
    const profile = await trx
      .selectFrom('profiles')
      .select('discovery_filters')
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (profile?.discovery_filters) {
      const filters = JSON.parse(profile.discovery_filters);
      await redisService.set(cacheKey, JSON.stringify(filters), this.FILTER_CACHE_TTL);
      return this.applyPepperPlusRestrictions(filters, isPepperPlus);
    }

    // Return defaults if no saved filters
    return this.getDefaultFilters();
  }

  async clearUserFilters(userId: UserId, trx: KyselyDatabase = db): Promise<void> {
    // AC3: Clearing filters resets to defaults
    await trx
      .updateTable('profiles')
      .set({
        discovery_filters: null,
      })
      .where('user_id', '=', userId)
      .execute();

    // Clear cache
    const cacheKey = `filters:${userId}`;
    await redisService.del(cacheKey);
  }

  getDefaultFilters(): DiscoveryFilters {
    return {
      distanceKm: this.DEFAULT_DISTANCE_KM,
      minAge: this.DEFAULT_MIN_AGE,
      maxAge: this.DEFAULT_MAX_AGE,
      hasPhotoOnly: true,
    };
  }

  getAvailablePresets(userDatingType: DatingType, isPepperPlus: boolean): FilterPreset[] {
    return this.filterPresets
      .filter((preset) => !preset.isPepperPlusOnly || isPepperPlus)
      .map((preset) => {
        if (preset.id === 'same_type') {
          return {
            ...preset,
            filters: {
              ...preset.filters,
              datingTypes: [userDatingType],
            },
          };
        }
        return preset;
      });
  }

  applyFiltersToQuery(
    query: any, // Kysely query builder
    filters: DiscoveryFilters,
    _userLat?: number,
    _userLng?: number,
  ): any {
    let filteredQuery = query;

    // Age filter
    if (filters.minAge || filters.maxAge) {
      const now = new Date();

      if (filters.maxAge) {
        const minBirthDate = new Date(
          now.getFullYear() - filters.maxAge - 1,
          now.getMonth(),
          now.getDate(),
        );
        filteredQuery = filteredQuery.where('users.date_of_birth', '>=', minBirthDate);
      }

      if (filters.minAge) {
        const maxBirthDate = new Date(
          now.getFullYear() - filters.minAge,
          now.getMonth(),
          now.getDate(),
        );
        filteredQuery = filteredQuery.where('users.date_of_birth', '<=', maxBirthDate);
      }
    }

    // Dating type filter
    if (filters.datingTypes && filters.datingTypes.length > 0) {
      filteredQuery = filteredQuery.where('users.dating_type', 'in', filters.datingTypes);
    }

    // Verified only filter
    if (filters.isVerifiedOnly) {
      filteredQuery = filteredQuery.where('users.is_verified', '=', true);
    }

    // Has photo filter
    if (filters.hasPhotoOnly) {
      filteredQuery = filteredQuery.where('profiles.photo_urls', 'is not', null);
    }

    // Active in last days filter
    if (filters.activeInLastDays) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - filters.activeInLastDays);
      filteredQuery = filteredQuery.where('users.last_active_at', '>=', cutoffDate);
    }

    // Distance filter is handled separately in discovery service
    // as it requires complex SQL calculations

    return filteredQuery;
  }

  private sanitizeFilters(filters: DiscoveryFilters): DiscoveryFilters {
    const sanitized: DiscoveryFilters = {};

    // Distance
    if (filters.distanceKm !== undefined) {
      sanitized.distanceKm = Math.max(
        1,
        Math.min(filters.distanceKm, this.MAX_PEPPER_PLUS_DISTANCE_KM),
      );
    }

    // Age range
    if (filters.minAge !== undefined) {
      sanitized.minAge = Math.max(18, Math.min(filters.minAge, 100));
    }
    if (filters.maxAge !== undefined) {
      sanitized.maxAge = Math.max(sanitized.minAge || 18, Math.min(filters.maxAge, 100));
    }

    // Dating types
    if (filters.datingTypes && Array.isArray(filters.datingTypes)) {
      const validTypes: DatingType[] = ['Active', 'Sincere', 'Fun', 'Chill', 'Undeclared'];
      sanitized.datingTypes = filters.datingTypes.filter((type) => validTypes.includes(type));
    }

    // Boolean filters
    if (filters.isVerifiedOnly !== undefined) {
      sanitized.isVerifiedOnly = Boolean(filters.isVerifiedOnly);
    }
    if (filters.hasPhotoOnly !== undefined) {
      sanitized.hasPhotoOnly = Boolean(filters.hasPhotoOnly);
    }

    // Active days
    if (filters.activeInLastDays !== undefined) {
      sanitized.activeInLastDays = Math.max(1, Math.min(filters.activeInLastDays, 365));
    }

    return sanitized;
  }

  private applyPepperPlusRestrictions(
    filters: DiscoveryFilters,
    isPepperPlus: boolean,
  ): DiscoveryFilters {
    if (!isPepperPlus) {
      // AC4: Pepper+ only filters
      const restricted = { ...filters };

      // Limit distance for free users
      if (restricted.distanceKm && restricted.distanceKm > this.MAX_FREE_DISTANCE_KM) {
        restricted.distanceKm = this.MAX_FREE_DISTANCE_KM;
      }

      // Remove Pepper+ only filters
      delete restricted.isVerifiedOnly;

      return restricted;
    }

    return filters;
  }

  getFilterLimits(isPepperPlus: boolean): {
    maxDistance: number;
    canFilterVerified: boolean;
    canFilterActiveInDays: boolean;
  } {
    return {
      maxDistance: isPepperPlus ? this.MAX_PEPPER_PLUS_DISTANCE_KM : this.MAX_FREE_DISTANCE_KM,
      canFilterVerified: isPepperPlus,
      canFilterActiveInDays: isPepperPlus,
    };
  }
}
