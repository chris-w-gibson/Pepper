import { describe, expect, test, beforeEach } from 'vitest';
import { BadgeCatalogService } from './badge-catalog.service';
import { db } from '../db';
import type { BadgeSeriesId, BadgeSeason } from '../db/types';
import { sql } from 'kysely';

describe('BadgeCatalogService', () => {
  beforeEach(async () => {
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();
  });

  describe('getActiveSeasons', () => {
    test('returns only active seasons', async () => {
      const now = new Date();
      const activeSeason: BadgeSeason = {
        id: 'S2025Q1' as BadgeSeason['id'],
        name: 'Q1 2025',
        short_name: 'Q1',
        start_date: new Date(now.getTime() - 86400000), // yesterday
        end_date: new Date(now.getTime() + 86400000), // tomorrow
        is_active: true,
        decay_grace_period_days: 30,
        created_at: now,
        updated_at: now,
      };

      const inactiveSeason: BadgeSeason = {
        id: 'S2024Q4' as BadgeSeason['id'],
        name: 'Q4 2024',
        short_name: 'Q4',
        start_date: new Date('2024-10-01'),
        end_date: new Date('2024-12-31'),
        is_active: false,
        decay_grace_period_days: 30,
        created_at: now,
        updated_at: now,
      };

      await db.insertInto('badge_seasons').values([activeSeason, inactiveSeason]).execute();

      const result = await BadgeCatalogService.getActiveSeasons(db);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(activeSeason.id);
    });
  });

  describe('getSeriesBySeason', () => {
    test('returns all series for a given season', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const now = new Date();

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date(now.getTime() - 86400000),
          end_date: new Date(now.getTime() + 86400000),
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const series1: BadgeSeries = {
        id: 'SERIES_001' as BadgeSeriesId,
        slug: 'explorer',
        name: 'The Explorer',
        description: 'For those who venture beyond boundaries',
        is_mystery: false,
        icon_url: '/badges/explorer.png',
        animated_icon_url: null,
        fx_config: null,
        created_at: now,
        updated_at: now,
      };

      const series2: BadgeSeries = {
        id: 'SERIES_002' as BadgeSeriesId,
        slug: 'innovator',
        name: 'The Innovator',
        description: 'For creative minds',
        is_mystery: true,
        icon_url: '/badges/innovator.png',
        animated_icon_url: '/badges/innovator.gif',
        fx_config: JSON.stringify({ glow: true }),
        created_at: now,
        updated_at: now,
      };

      await db.insertInto('badge_series').values([series1, series2]).execute();

      await db
        .insertInto('badge_series_definitions')
        .values([
          {
            series_id: series1.id,
            season_id: seasonId,
            rarity: 'common' as const,
            max_supply: 1000,
            allocation_method: 'fixed' as const,
            seasonal_theme: JSON.stringify({ color: 'blue' }),
            created_at: now,
            updated_at: now,
          },
          {
            series_id: series2.id,
            season_id: seasonId,
            rarity: 'legendary' as const,
            max_supply: 10,
            allocation_method: 'dynamic' as const,
            seasonal_theme: JSON.stringify({ color: 'gold' }),
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      const result = await BadgeCatalogService.getSeriesBySeason(db, seasonId);

      expect(result).toHaveLength(2);
      expect(result.map((s) => s.slug).sort()).toEqual(['explorer', 'innovator']);
    });
  });

  describe('getSeriesWithTiers', () => {
    test('returns series with all tier definitions', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const seriesId = 'SERIES_001' as BadgeSeriesId;
      const now = new Date();

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date(now.getTime() - 86400000),
          end_date: new Date(now.getTime() + 86400000),
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      await db
        .insertInto('badge_series')
        .values({
          id: seriesId,
          slug: 'explorer',
          name: 'The Explorer',
          description: 'For those who venture beyond boundaries',
          is_mystery: false,
          icon_url: '/badges/explorer.png',
          animated_icon_url: null,
          fx_config: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      await db
        .insertInto('badge_series_definitions')
        .values({
          series_id: seriesId,
          season_id: seasonId,
          rarity: 'uncommon' as const,
          max_supply: 500,
          allocation_method: 'fixed' as const,
          seasonal_theme: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const tierDefinitions = [
        {
          series_id: seriesId,
          season_id: seasonId,
          tier: 1,
          threshold_value: 10,
          threshold_type: 'review_count' as const,
          multiplier: 1.0,
          bonus_fx: null,
          created_at: now,
          updated_at: now,
        },
        {
          series_id: seriesId,
          season_id: seasonId,
          tier: 2,
          threshold_value: 50,
          threshold_type: 'review_count' as const,
          multiplier: 1.5,
          bonus_fx: JSON.stringify({ sparkle: true }),
          created_at: now,
          updated_at: now,
        },
        {
          series_id: seriesId,
          season_id: seasonId,
          tier: 3,
          threshold_value: 100,
          threshold_type: 'review_count' as const,
          multiplier: 2.0,
          bonus_fx: JSON.stringify({ sparkle: true, glow: true }),
          created_at: now,
          updated_at: now,
        },
      ];

      await db.insertInto('badge_tier_definitions').values(tierDefinitions).execute();

      const result = await BadgeCatalogService.getSeriesWithTiers(db, seriesId, seasonId);

      expect(result).toBeTruthy();
      expect(result?.series.slug).toBe('explorer');
      expect(result?.definition.rarity).toBe('uncommon');
      expect(result?.tiers).toHaveLength(3);
      expect(result?.tiers.map((t) => t.tier).sort()).toEqual([1, 2, 3]);
    });
  });

  describe('getAvailableBadgeTypes', () => {
    test('returns badges with available supply', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const now = new Date();

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date(now.getTime() - 86400000),
          end_date: new Date(now.getTime() + 86400000),
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const seriesIds = ['SERIES_001', 'SERIES_002'] as BadgeSeriesId[];

      await db
        .insertInto('badge_series')
        .values([
          {
            id: seriesIds[0],
            slug: 'available',
            name: 'Available Badge',
            description: 'Has supply remaining',
            is_mystery: false,
            icon_url: '/badges/available.png',
            animated_icon_url: null,
            fx_config: null,
            created_at: now,
            updated_at: now,
          },
          {
            id: seriesIds[1],
            slug: 'unavailable',
            name: 'Unavailable Badge',
            description: 'No supply remaining',
            is_mystery: false,
            icon_url: '/badges/unavailable.png',
            animated_icon_url: null,
            fx_config: null,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      await db
        .insertInto('badge_series_definitions')
        .values([
          {
            series_id: seriesIds[0],
            season_id: seasonId,
            rarity: 'common' as const,
            max_supply: 100,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          },
          {
            series_id: seriesIds[1],
            season_id: seasonId,
            rarity: 'rare' as const,
            max_supply: 1,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      // Create one badge for the unavailable series (maxing out supply)
      await db
        .insertInto('user_badges')
        .values({
          id: 'BADGE_001' as BadgeId,
          user_id: 'user1',
          series_id: seriesIds[1],
          season_id: seasonId,
          tier: 1,
          progress_value: 10,
          is_decayed: false,
          obtained_at: now,
          last_activity_at: now,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const result = await BadgeCatalogService.getAvailableBadgeTypes(db, seasonId);

      expect(result).toHaveLength(1);
      expect(result[0].slug).toBe('available');
    });
  });
});
