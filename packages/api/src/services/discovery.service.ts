import { db } from '../db';
import { sql } from 'kysely';
import { redisService } from './redis.service';
import type { UserId, DatingType } from '@pepper/shared';
import {
  DEFAULT_DISCOVERY_RADIUS_KM,
  DISCOVERY_PAGE_SIZE,
  DATING_TYPE_CONFIGS,
} from '@pepper/shared';
import { DiscoveryFilterService } from './discovery-filter.service';
import { FeatureFlagService } from './feature-flag.service';
import { AnalyticsService } from './analytics.service';
import { cacheService } from './cache.service';

export interface DiscoveryFilters {
  radiusKm?: number;
  datingTypes?: DatingType[];
  ageRange?: { min: number; max: number };
  isPepperPlus?: boolean;
}

export interface DiscoveryProfile {
  id: UserId;
  username: string;
  datingType: DatingType;
  age: number;
  bio?: string;
  photoUrls: string[];
  interests: string[];
  distance?: number;
  discoveryScore: number;
  isVerified: boolean;
  badges: Array<{ name: string; iconUrl?: string }>;
}

export class DiscoveryService {
  private filterService = new DiscoveryFilterService();
  private featureFlagService = new FeatureFlagService();
  private analyticsService = new AnalyticsService();

  private calculateAge(dateOfBirth: Date): number {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }

    return age;
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  async getDiscoveryFeed(
    userId: string,
    filters: DiscoveryFilters,
    page = 1,
  ): Promise<{ profiles: DiscoveryProfile[]; hasMore: boolean }> {
    // Check cache first
    const filterHash = cacheService.generateFilterHash(filters);
    const cached = await cacheService.getDiscoveryFeed(userId as UserId, page, filterHash);
    if (cached) {
      return cached;
    }

    // Get current user's location and preferences
    const currentUser = await db
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.dating_type',
        'users.is_pepper_plus',
        'profiles.location_lat',
        'profiles.location_lng',
      ])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!currentUser?.location_lat || !currentUser?.location_lng) {
      throw new Error('Location required for discovery');
    }

    // Get user's saved filters
    const savedFilters = await this.filterService.getUserFilters(
      userId as UserId,
      currentUser.is_pepper_plus,
    );

    // Merge passed filters with saved filters (passed filters take precedence)
    const mergedFilters = {
      ...savedFilters,
      ...filters,
    };

    const radiusKm = mergedFilters.distanceKm || filters.radiusKm || DEFAULT_DISCOVERY_RADIUS_KM;
    const offset = (page - 1) * DISCOVERY_PAGE_SIZE;

    // Get discovery weights from feature flags
    const weights = await this.featureFlagService.getDiscoveryWeights(userId as UserId);

    // Get users already interacted with (to exclude)
    const excludedUsers = await this.getExcludedUsers(userId);

    // Build discovery query
    let query = db
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .leftJoin('user_badges', 'users.id', 'user_badges.user_id')
      .leftJoin('badges', 'user_badges.badge_id', 'badges.id')
      .select([
        'users.id',
        'users.username',
        'users.dating_type',
        'users.date_of_birth',
        'users.is_verified',
        'users.updated_at',
        'profiles.bio',
        'profiles.photo_urls',
        'profiles.interests',
        'profiles.location_lat',
        'profiles.location_lng',
        'profiles.location_updated_at',
        db.fn
          .agg<
            string[]
          >('array_agg', [sql.raw("DISTINCT jsonb_build_object('name', badges.name, 'icon_url', badges.icon_url)")])
          .as('badges'),
      ])
      .where('users.id', '!=', userId)
      .where(
        'users.id',
        'not in',
        excludedUsers.length > 0 ? excludedUsers : ['00000000-0000-0000-0000-000000000000'],
      )
      .where('profiles.location_lat', 'is not', null)
      .where('profiles.location_lng', 'is not', null)
      .where('profiles.photo_urls', 'is not', null)
      .groupBy([
        'users.id',
        'users.username',
        'users.dating_type',
        'users.date_of_birth',
        'users.is_verified',
        'users.updated_at',
        'profiles.bio',
        'profiles.photo_urls',
        'profiles.interests',
        'profiles.location_lat',
        'profiles.location_lng',
        'profiles.location_updated_at',
      ]);

    // Apply saved filters using the filter service
    query = this.filterService.applyFiltersToQuery(
      query,
      mergedFilters,
      currentUser.location_lat,
      currentUser.location_lng,
    );

    // Apply additional filters from the request (legacy support)
    if (filters.datingTypes && filters.datingTypes.length > 0 && !mergedFilters.datingTypes) {
      query = query.where('users.dating_type', 'in', filters.datingTypes);
    }

    if (filters.ageRange && (!mergedFilters.minAge || !mergedFilters.maxAge)) {
      const maxDate = new Date();
      maxDate.setFullYear(maxDate.getFullYear() - filters.ageRange.min);

      const minDate = new Date();
      minDate.setFullYear(minDate.getFullYear() - filters.ageRange.max);

      query = query
        .where('users.date_of_birth', '<=', maxDate)
        .where('users.date_of_birth', '>=', minDate);
    }

    // Execute query
    const profiles = await query.execute();

    // Calculate distances and scores
    const scoredProfiles = profiles
      .map((profile) => {
        const distance = this.calculateDistance(
          currentUser.location_lat!,
          currentUser.location_lng!,
          profile.location_lat!,
          profile.location_lng!,
        );

        // Filter by radius
        if (distance > radiusKm) {
          return null;
        }

        // Calculate discovery score with A/B test weights
        const discoveryScore = this.calculateDiscoveryScore(
          distance,
          radiusKm,
          profile.updated_at,
          profile.dating_type === currentUser.dating_type,
          profile.badges?.length || 0,
          weights,
        );

        return {
          id: profile.id as UserId,
          username: profile.username,
          datingType: profile.dating_type,
          datingTypeDisplay: DATING_TYPE_CONFIGS[profile.dating_type], // US-004: AC1 - Badge in mini-cards
          age: this.calculateAge(profile.date_of_birth),
          bio: profile.bio || undefined,
          photoUrls: profile.photo_urls || [],
          interests: profile.interests || [],
          distance: Math.round(distance * 10) / 10,
          discoveryScore,
          isVerified: profile.is_verified,
          badges: (profile.badges || []).map((badge: any) => ({
            name: badge.name,
            iconUrl: badge.icon_url,
          })),
        };
      })
      .filter((p) => p !== null)
      .sort((a, b) => b.discoveryScore - a.discoveryScore)
      .slice(offset, offset + DISCOVERY_PAGE_SIZE);

    // Cache shown profiles to prevent repetition
    if (scoredProfiles.length > 0) {
      const shownKey = `discovery:shown:${userId}:${new Date().toISOString().split('T')[0]}`;
      const profileIds = scoredProfiles.map((p) => p.id);

      for (const profileId of profileIds) {
        await redisService.zadd(shownKey, Date.now(), profileId);
      }
      await redisService.expire(shownKey, 86400); // 24 hours
    }

    // Track discovery feed view event
    await this.analyticsService.trackEvent({
      userId: userId as UserId,
      eventName: 'discovery_feed_view',
      properties: {
        page,
        profileCount: scoredProfiles.length,
        hasFilters: Object.keys(mergedFilters).length > 0,
        filterTypes: Object.keys(mergedFilters),
        radiusKm,
        experimentWeights: weights,
        algorithmVersion: 'v2_weighted',
      },
    });

    const result = {
      profiles: scoredProfiles,
      hasMore: scoredProfiles.length === DISCOVERY_PAGE_SIZE,
      experimentWeights: weights, // Include for analytics tracking
    };

    // Cache the result
    await cacheService.setDiscoveryFeed(userId as UserId, page, filterHash, result);

    return result;
  }

  private calculateDiscoveryScore(
    distance: number,
    maxDistance: number,
    lastActive: Date,
    sameIntentType: boolean,
    badgeCount: number,
    weights: { proximity: number; activity: number; intentSimilarity: number; reviewScore: number },
  ): number {
    // Proximity score - closer is better
    const proximityScore = Math.max(0, 1 - distance / maxDistance) * weights.proximity;

    // Activity score - more recent is better
    const hoursSinceActive = (Date.now() - lastActive.getTime()) / (1000 * 60 * 60);
    const activityScore = Math.max(0, 1 - hoursSinceActive / 168) * weights.activity; // 168 hours = 1 week

    // Intent similarity
    const intentScore = sameIntentType ? weights.intentSimilarity : 0;

    // Badge/review score (normalized to max weight)
    const normalizedBadgeScore = Math.min(badgeCount / 5, 1) * weights.reviewScore;

    return proximityScore + activityScore + intentScore + normalizedBadgeScore;
  }

  private async getExcludedUsers(userId: string): Promise<string[]> {
    // Get users already followed
    const following = await db
      .selectFrom('follows')
      .select('following_id')
      .where('follower_id', '=', userId)
      .execute();

    // Get users shown today (from Redis)
    const shownKey = `discovery:shown:${userId}:${new Date().toISOString().split('T')[0]}`;
    const shownToday = await redisService.zrange(shownKey, 0, -1);

    // Combine exclusions
    const excluded = new Set<string>([...following.map((f) => f.following_id), ...shownToday]);

    return Array.from(excluded);
  }

  async boostProfile(userId: string, hours = 1): Promise<void> {
    // Pepper+ feature: boost profile visibility
    const boostKey = `discovery:boost:${userId}`;
    await redisService.set(boostKey, '1', hours * 3600);
  }

  async isProfileBoosted(userId: string): Promise<boolean> {
    const boostKey = `discovery:boost:${userId}`;
    return await redisService.exists(boostKey);
  }

  async trackProfileView(
    viewerId: UserId,
    profileId: UserId,
    context: {
      discoveryPosition: number;
      discoveryScore: number;
      distance: number;
      experimentWeights: {
        proximity: number;
        activity: number;
        intentSimilarity: number;
        reviewScore: number;
      };
    },
  ): Promise<void> {
    await this.analyticsService.trackEvent({
      userId: viewerId,
      eventName: 'discovery_profile_view',
      properties: {
        profileId,
        position: context.discoveryPosition,
        score: context.discoveryScore,
        distance: context.distance,
        experimentWeights: context.experimentWeights,
        timestamp: new Date().toISOString(),
      },
    });
  }

  async trackDiscoveryAction(
    userId: UserId,
    action: 'follow' | 'skip' | 'view_full_profile',
    profileId: UserId,
    context: {
      scrollDepth: number;
      timeOnFeed: number;
      position: number;
    },
  ): Promise<void> {
    await this.analyticsService.trackEvent({
      userId,
      eventName: `discovery_${action}`,
      properties: {
        profileId,
        scrollDepth: context.scrollDepth,
        timeOnFeed: context.timeOnFeed,
        position: context.position,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
