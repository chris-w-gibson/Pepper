import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { 
  BadgeSeriesId, 
  BadgeId, 
  BadgeSeries,
  BadgeSeriesDefinition,
  BadgeTierDefinition,
  BadgeSeason,
  BadgeTierLevel
} from '@pepper/shared';
import { redis } from './redis.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface BadgeCatalogTier {
  id: string;
  tierLevel: BadgeTierLevel;
  tierName: string;
  displayName: string;
  iconUrl?: string;
  animationUrl?: string;
  colorHex: string;
  threshold: number;
}

export interface BadgeCatalogSeries {
  id: string;
  seriesKey: BadgeSeries;
  displayName: string;
  description: string;
  category: string;
  baseIconUrl?: string;
  tiers: BadgeCatalogTier[];
  isSeasonalActive?: boolean;
  seasonCode?: string;
  seasonBonus?: number;
}

export interface BadgeCatalogResponse {
  version: string;
  lastUpdated: string;
  series: BadgeCatalogSeries[];
  activeSeason?: {
    id: string;
    code: string;
    displayName: string;
    description?: string;
    endDate: string;
  };
}

export class BadgeCatalogService {
  private static readonly CATALOG_CACHE_KEY = 'badge_catalog:v2';
  private static readonly CATALOG_CACHE_TTL = 3600; // 1 hour in seconds
  private static readonly CATALOG_VERSION = '2.0.0';

  async getBadgeCatalog(trx: KyselyDatabase = db): Promise<BadgeCatalogResponse> {
    // Try to get from cache first
    const cached = await redis.get(BadgeCatalogService.CATALOG_CACHE_KEY);
    if (cached) {
      return JSON.parse(cached);
    }

    // Build catalog from database
    const catalog = await this.buildCatalog(trx);
    
    // Cache the result
    await redis.setex(
      BadgeCatalogService.CATALOG_CACHE_KEY,
      BadgeCatalogService.CATALOG_CACHE_TTL,
      JSON.stringify(catalog)
    );

    return catalog;
  }

  private async buildCatalog(trx: KyselyDatabase): Promise<BadgeCatalogResponse> {
    // Get all badge series with their tiers
    const series = await trx
      .selectFrom('badge_series')
      .selectAll()
      .orderBy('display_name')
      .execute();

    // Get all tiers grouped by series
    const tiers = await trx
      .selectFrom('badge_tiers')
      .selectAll()
      .orderBy(['series_id', 'tier_level'])
      .execute();

    // Get active season
    const activeSeason = await trx
      .selectFrom('badge_seasons')
      .selectAll()
      .where('is_active', '=', true)
      .where('start_date', '<=', new Date())
      .where('end_date', '>=', new Date())
      .orderBy('end_date', 'desc')
      .limit(1)
      .executeTakeFirst();

    // Get seasonal badges if there's an active season
    let seasonalBadges: Map<string, { seasonCode: string; bonusMultiplier: string }> = new Map();
    if (activeSeason) {
      const seasonalData = await trx
        .selectFrom('seasonal_badges')
        .innerJoin('badge_seasons', 'seasonal_badges.season_id', 'badge_seasons.id')
        .select([
          'seasonal_badges.series_id',
          'badge_seasons.season_code',
          'seasonal_badges.bonus_multiplier'
        ])
        .where('seasonal_badges.season_id', '=', activeSeason.id)
        .execute();

      seasonalBadges = new Map(
        seasonalData.map(sb => [
          sb.series_id, 
          { 
            seasonCode: sb.season_code, 
            bonusMultiplier: sb.bonus_multiplier 
          }
        ])
      );
    }

    // Group tiers by series
    const tiersBySeriesId = new Map<string, typeof tiers>();
    for (const tier of tiers) {
      const seriesTiers = tiersBySeriesId.get(tier.series_id) || [];
      seriesTiers.push(tier);
      tiersBySeriesId.set(tier.series_id, seriesTiers);
    }

    // Build the catalog series
    const catalogSeries: BadgeCatalogSeries[] = series.map(s => {
      const seriesTiers = tiersBySeriesId.get(s.id) || [];
      const seasonalInfo = seasonalBadges.get(s.id);

      return {
        id: s.id,
        seriesKey: s.series_key as BadgeSeries,
        displayName: s.display_name,
        description: s.description,
        category: s.category,
        baseIconUrl: s.base_icon_url || undefined,
        tiers: seriesTiers.map(t => ({
          id: t.id,
          tierLevel: t.tier_level as BadgeTierLevel,
          tierName: t.tier_name,
          displayName: t.display_name,
          iconUrl: t.icon_url || undefined,
          animationUrl: t.animation_url || undefined,
          colorHex: t.color_hex,
          threshold: t.criteria_threshold
        })),
        isSeasonalActive: !!seasonalInfo,
        seasonCode: seasonalInfo?.seasonCode,
        seasonBonus: seasonalInfo ? parseFloat(seasonalInfo.bonusMultiplier) : undefined
      };
    });

    // Build the response
    const response: BadgeCatalogResponse = {
      version: BadgeCatalogService.CATALOG_VERSION,
      lastUpdated: new Date().toISOString(),
      series: catalogSeries,
      activeSeason: activeSeason ? {
        id: activeSeason.id,
        code: activeSeason.season_code,
        displayName: activeSeason.display_name,
        description: activeSeason.description || undefined,
        endDate: activeSeason.end_date.toISOString()
      } : undefined
    };

    // Validate payload size
    const payloadSize = JSON.stringify(response).length;
    if (payloadSize > 50 * 1024) { // 50KB limit
      console.warn(`Badge catalog payload size (${payloadSize} bytes) exceeds 50KB limit`);
    }

    return response;
  }

  async invalidateCache(): Promise<void> {
    await redis.del(BadgeCatalogService.CATALOG_CACHE_KEY);
  }

  async getSeriesById(
    seriesId: BadgeSeriesId, 
    trx: KyselyDatabase = db
  ): Promise<BadgeSeriesDefinition | null> {
    const series = await trx
      .selectFrom('badge_series')
      .selectAll()
      .where('id', '=', seriesId)
      .executeTakeFirst();

    if (!series) {
      return null;
    }

    return {
      id: series.id as BadgeSeriesId,
      seriesKey: series.series_key as BadgeSeries,
      displayName: series.display_name,
      description: series.description,
      category: series.category as 'social' | 'dating' | 'engagement' | 'safety' | 'personal',
      baseIconUrl: series.base_icon_url || undefined
    };
  }

  async getTierById(
    tierId: BadgeId,
    trx: KyselyDatabase = db
  ): Promise<BadgeTierDefinition | null> {
    const tier = await trx
      .selectFrom('badge_tiers')
      .selectAll()
      .where('id', '=', tierId)
      .executeTakeFirst();

    if (!tier) {
      return null;
    }

    return {
      id: tier.id as BadgeId,
      seriesId: tier.series_id as BadgeSeriesId,
      tierLevel: tier.tier_level as BadgeTierLevel,
      tierName: tier.tier_name,
      displayName: tier.display_name,
      criteriaThreshold: tier.criteria_threshold,
      iconUrl: tier.icon_url || undefined,
      animationUrl: tier.animation_url || undefined,
      colorHex: tier.color_hex
    };
  }

  async getActiveSeason(trx: KyselyDatabase = db): Promise<BadgeSeason | null> {
    const season = await trx
      .selectFrom('badge_seasons')
      .selectAll()
      .where('is_active', '=', true)
      .where('start_date', '<=', new Date())
      .where('end_date', '>=', new Date())
      .orderBy('end_date', 'desc')
      .limit(1)
      .executeTakeFirst();

    if (!season) {
      return null;
    }

    return {
      id: season.id as BadgeSeasonId,
      seasonCode: season.season_code,
      displayName: season.display_name,
      description: season.description || undefined,
      startDate: season.start_date,
      endDate: season.end_date,
      isActive: season.is_active
    };
  }

  async getSeasonalMultiplier(
    seriesId: BadgeSeriesId,
    trx: KyselyDatabase = db
  ): Promise<number> {
    const activeSeason = await this.getActiveSeason(trx);
    if (!activeSeason) {
      return 1.0;
    }

    const seasonalBadge = await trx
      .selectFrom('seasonal_badges')
      .select('bonus_multiplier')
      .where('series_id', '=', seriesId)
      .where('season_id', '=', activeSeason.id)
      .executeTakeFirst();

    return seasonalBadge ? parseFloat(seasonalBadge.bonus_multiplier) : 1.0;
  }
}

export const badgeCatalogService = new BadgeCatalogService();