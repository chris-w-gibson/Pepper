import { BadgeService } from './badge.service';
import { redisService } from './redis.service';
import { badgeCatalogService } from './badge-catalog.service';
import { badgeProgressionV2Service } from './badge-progression-v2.service';
import type { 
  UserId, 
  BadgeId, 
  BadgeSeriesId,
  BadgeV2Display,
  BadgeTierLevel 
} from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface BadgeShowcase {
  displayedBadges: Array<{
    badgeId: BadgeId;
    name: string;
    description: string;
    iconUrl?: string;
    awardedAt: Date;
  }>;
  totalBadges: number;
  hasMore: boolean;
}

export interface BadgeShowcaseV2 {
  displayedBadges: BadgeV2Display[];
  totalBadgeCount: number;
  totalTierPoints: number;
  highestTier: BadgeTierLevel;
  activeSeason?: {
    name: string;
    endsIn: string;
  };
  mysteryBoosters: Array<{
    type: string;
    value: number;
    expiresIn: string;
  }>;
}

export class BadgeShowcaseService {
  private badgeService: BadgeService;
  private readonly MAX_DISPLAYED_BADGES = 5; // AC1: Display up to 5 newest badges
  private readonly CACHE_TTL = 300; // 5 minutes (AC3: Updates within 5 minutes)

  constructor() {
    this.badgeService = new BadgeService();
  }

  async getUserBadgeShowcase(userId: UserId, trx: KyselyDatabase): Promise<BadgeShowcase> {
    // Check cache first
    const cacheKey = `badge_showcase:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      const parsed = JSON.parse(cached);
      // Convert date strings back to Date objects
      return {
        ...parsed,
        displayedBadges: parsed.displayedBadges.map((badge: any) => ({
          ...badge,
          awardedAt: new Date(badge.awardedAt),
        })),
      };
    }

    // Get all user badges
    const allBadges = await this.badgeService.getUserBadges(userId, trx);

    // AC1: Select up to 5 newest badges
    const displayedBadges = allBadges.slice(0, this.MAX_DISPLAYED_BADGES).map((badge) => ({
      badgeId: badge.badgeId,
      name: badge.badge.name,
      description: badge.badge.description,
      iconUrl: badge.badge.iconUrl,
      awardedAt: badge.awardedAt,
    }));

    const showcase: BadgeShowcase = {
      displayedBadges,
      totalBadges: allBadges.length,
      hasMore: allBadges.length > this.MAX_DISPLAYED_BADGES, // AC1: "See All" indicator
    };

    // Cache the result
    await redisService.set(cacheKey, JSON.stringify(showcase), this.CACHE_TTL);

    return showcase;
  }

  // AC2: Get detailed badge criteria for tooltip
  async getBadgeCriteria(
    badgeId: BadgeId,
    trx: KyselyDatabase,
  ): Promise<{
    criteria: string;
    progress?: {
      current: number;
      required: number;
    };
  }> {
    const badge = await trx
      .selectFrom('badges')
      .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
      .select([
        'badges.name',
        'badges.criteria_type',
        'badges.criteria_threshold',
        'review_badges.min_reviews',
        'review_badges.min_average_rating',
        'review_badges.review_type',
      ])
      .where('badges.id', '=', badgeId)
      .executeTakeFirst();

    if (!badge) {
      throw new Error('Badge not found');
    }

    let criteria = '';
    let progress;

    switch (badge.criteria_type) {
      case 'review_count':
        criteria = `Receive ${badge.criteria_threshold} positive reviews`;
        if (badge.review_type === 'verified_only') {
          criteria += ' (verified in-person only)';
        }
        break;

      case 'review_rating':
        criteria = `Maintain ${badge.min_average_rating}+ star average with at least ${badge.min_reviews} reviews`;
        break;

      case 'streak_days':
        criteria = `Reach a ${badge.criteria_threshold}-day conversation streak`;
        break;

      case 'profile_complete':
        criteria = 'Complete 100% of your profile';
        break;

      default:
        criteria = 'Complete the requirements to earn this badge';
    }

    return { criteria, progress };
  }

  // AC3: Invalidate cache when badges change
  async invalidateBadgeShowcase(userId: UserId): Promise<void> {
    const cacheKey = `badge_showcase:${userId}`;
    await redisService.del(cacheKey);
  }

  // AC4: Mark revoked badges for removal
  async handleBadgeRevocation(
    userId: UserId,
    badgeId: BadgeId,
    trx: KyselyDatabase,
  ): Promise<void> {
    // Invalidate cache immediately
    await this.invalidateBadgeShowcase(userId);

    // Update the badge status
    await trx
      .updateTable('user_badges')
      .set({
        revoked_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('badge_id', '=', badgeId)
      .execute();
  }

  // Get full badge list for "See All" view
  async getAllUserBadges(
    userId: UserId,
    page: number = 1,
    limit: number = 20,
    trx: KyselyDatabase,
  ): Promise<{
    badges: Array<{
      badgeId: BadgeId;
      name: string;
      description: string;
      iconUrl?: string;
      awardedAt: Date;
      criteria: string;
    }>;
    total: number;
    hasMore: boolean;
  }> {
    const allBadges = await this.badgeService.getUserBadges(userId, trx);

    const offset = (page - 1) * limit;
    const paginatedBadges = allBadges.slice(offset, offset + limit);

    // Get criteria for each badge
    const badgesWithCriteria = await Promise.all(
      paginatedBadges.map(async (badge) => {
        const criteriaInfo = await this.getBadgeCriteria(badge.badgeId, trx);
        return {
          badgeId: badge.badgeId,
          name: badge.badge.name,
          description: badge.badge.description,
          iconUrl: badge.badge.iconUrl,
          awardedAt: badge.awardedAt,
          criteria: criteriaInfo.criteria,
        };
      }),
    );

    return {
      badges: badgesWithCriteria,
      total: allBadges.length,
      hasMore: offset + limit < allBadges.length,
    };
  }

  // V2 Badge Showcase Methods
  async getUserBadgeShowcaseV2(userId: UserId, trx: KyselyDatabase): Promise<BadgeShowcaseV2> {
    const cacheKey = `badge_showcase_v2:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      return JSON.parse(cached);
    }

    // Get user's badge progress
    const progress = await badgeProgressionV2Service.getUserBadgeProgress(userId, trx);
    
    // Get catalog for details
    const catalog = await badgeCatalogService.getBadgeCatalog(trx);
    
    // Get top badges by tier
    const topBadges = progress
      .filter(p => p.currentTier > 0)
      .sort((a, b) => {
        if (a.currentTier !== b.currentTier) {
          return b.currentTier - a.currentTier;
        }
        return b.currentProgress - a.currentProgress;
      })
      .slice(0, this.MAX_DISPLAYED_BADGES);

    // Build display objects
    const displayedBadges: BadgeV2Display[] = [];
    for (const prog of topBadges) {
      const series = catalog.series.find(s => s.id === prog.seriesId);
      if (!series) continue;

      const currentTier = series.tiers.find(t => t.tierLevel === prog.currentTier as any);
      const nextTier = series.tiers.find(t => t.tierLevel === (prog.currentTier + 1) as any);

      displayedBadges.push({
        series: {
          id: series.id as BadgeSeriesId,
          seriesKey: series.seriesKey,
          displayName: series.displayName,
          description: series.description,
          category: series.category as any,
          baseIconUrl: series.baseIconUrl
        },
        currentTier: currentTier ? {
          id: currentTier.id as BadgeId,
          seriesId: series.id as BadgeSeriesId,
          tierLevel: currentTier.tierLevel,
          tierName: currentTier.tierName,
          displayName: currentTier.displayName,
          criteriaThreshold: currentTier.threshold,
          iconUrl: currentTier.iconUrl,
          animationUrl: currentTier.animationUrl,
          colorHex: currentTier.colorHex
        } : undefined,
        nextTier: nextTier ? {
          id: nextTier.id as BadgeId,
          seriesId: series.id as BadgeSeriesId,
          tierLevel: nextTier.tierLevel,
          tierName: nextTier.tierName,
          displayName: nextTier.displayName,
          criteriaThreshold: nextTier.threshold,
          iconUrl: nextTier.iconUrl,
          animationUrl: nextTier.animationUrl,
          colorHex: nextTier.colorHex
        } : undefined,
        progress: prog,
        season: catalog.activeSeason ? {
          id: catalog.activeSeason.id as any,
          seasonCode: catalog.activeSeason.code,
          displayName: catalog.activeSeason.displayName,
          description: catalog.activeSeason.description,
          startDate: new Date(catalog.activeSeason.endDate),
          endDate: new Date(catalog.activeSeason.endDate),
          isActive: true
        } : undefined
      });
    }

    // Calculate stats
    const totalBadgeCount = progress.filter(p => p.currentTier > 0).length;
    const totalTierPoints = progress.reduce((sum, p) => sum + p.currentTier, 0);
    const highestTier = Math.max(...progress.map(p => p.currentTier), 0) as BadgeTierLevel;

    // Get mystery boosters
    const boosters = await trx
      .selectFrom('mystery_boosters')
      .select(['booster_type', 'boost_value', 'expires_at'])
      .where('user_id', '=', userId)
      .where('expires_at', '>', new Date())
      .where('consumed_at', 'is', null)
      .execute();

    const mysteryBoosters = boosters.map(b => ({
      type: b.booster_type,
      value: parseFloat(b.boost_value),
      expiresIn: this.getTimeRemaining(b.expires_at)
    }));

    const showcase: BadgeShowcaseV2 = {
      displayedBadges,
      totalBadgeCount,
      totalTierPoints,
      highestTier,
      activeSeason: catalog.activeSeason ? {
        name: catalog.activeSeason.displayName,
        endsIn: this.getTimeRemaining(new Date(catalog.activeSeason.endDate))
      } : undefined,
      mysteryBoosters
    };

    // Cache for 5 minutes
    await redisService.set(cacheKey, JSON.stringify(showcase), this.CACHE_TTL);

    return showcase;
  }

  private getTimeRemaining(endDate: Date): string {
    const now = new Date();
    const diff = endDate.getTime() - now.getTime();
    
    if (diff <= 0) return 'Expired';
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h`;
    
    const minutes = Math.floor(diff / (1000 * 60));
    return `${minutes}m`;
  }

  async invalidateBadgeShowcaseV2(userId: UserId): Promise<void> {
    const cacheKey = `badge_showcase_v2:${userId}`;
    await redisService.del(cacheKey);
  }

  async getCompactBadgeShowcase(
    userIds: UserId[],
    trx: KyselyDatabase
  ): Promise<Map<UserId, Array<{ tier: BadgeTierLevel; colorHex: string }>>> {
    const showcaseMap = new Map<UserId, Array<{ tier: BadgeTierLevel; colorHex: string }>>();
    
    // Batch fetch top 3 badges per user
    const progressData = await trx
      .selectFrom('user_badge_progress as ubp')
      .innerJoin('badge_tiers as bt', (join) =>
        join
          .onRef('bt.series_id', '=', 'ubp.series_id')
          .onRef('bt.tier_level', '=', 'ubp.current_tier')
      )
      .select([
        'ubp.user_id',
        'ubp.current_tier',
        'bt.color_hex'
      ])
      .where('ubp.user_id', 'in', userIds)
      .where('ubp.current_tier', '>', 0)
      .orderBy(['ubp.user_id', 'ubp.current_tier desc', 'ubp.current_progress desc'])
      .execute();

    // Group by user and take top 3
    for (const userId of userIds) {
      const userBadges = progressData
        .filter(p => p.user_id === userId)
        .slice(0, 3)
        .map(p => ({
          tier: p.current_tier as BadgeTierLevel,
          colorHex: p.color_hex
        }));
      
      showcaseMap.set(userId, userBadges);
    }

    return showcaseMap;
  }
}
