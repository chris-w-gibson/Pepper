import { describe, expect, test, beforeEach } from 'vitest';
import { SeasonalBadgeService } from './seasonal-badge.service';
import { db } from '../db';
import type { BadgeSeriesId, BadgeSeason, UserId } from '../db/types';

describe('SeasonalBadgeService', () => {
  const now = new Date();

  beforeEach(async () => {
    await db.deleteFrom('season_transitions').execute();
    await db.deleteFrom('badge_progression_history').execute();
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();
  });

  describe('createNewSeason', () => {
    test('creates new season and deactivates current', async () => {
      // Create current active season
      await db
        .insertInto('badge_seasons')
        .values({
          id: 'S2024Q4' as BadgeSeason['id'],
          name: 'Q4 2024',
          short_name: 'Q4',
          start_date: new Date('2024-10-01'),
          end_date: new Date('2024-12-31'),
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const newSeason = await SeasonalBadgeService.createNewSeason(db, {
        id: 'S2025Q1',
        name: 'Q1 2025',
        shortName: 'Q1',
        startDate: new Date('2025-01-01'),
        endDate: new Date('2025-03-31'),
        decayGracePeriodDays: 30,
      });

      expect(newSeason.id).toBe('S2025Q1');
      expect(newSeason.is_active).toBe(true);

      // Check old season is deactivated
      const oldSeason = await db
        .selectFrom('badge_seasons')
        .selectAll()
        .where('id', '=', 'S2024Q4')
        .executeTakeFirst();

      expect(oldSeason?.is_active).toBe(false);
    });
  });

  describe('transitionToNewSeason', () => {
    test('transitions seasons and handles badge decay', async () => {
      const oldSeasonId = 'S2024Q4' as BadgeSeason['id'];
      const newSeasonId = 'S2025Q1' as BadgeSeason['id'];
      const userId = 'user123' as UserId;
      const seriesId = 'SERIES_001' as BadgeSeriesId;

      // Setup old season
      await db
        .insertInto('badge_seasons')
        .values({
          id: oldSeasonId,
          name: 'Q4 2024',
          short_name: 'Q4',
          start_date: new Date('2024-10-01'),
          end_date: new Date('2024-12-31'),
          is_active: true,
          decay_grace_period_days: 7,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Setup new season
      await db
        .insertInto('badge_seasons')
        .values({
          id: newSeasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date('2025-01-01'),
          end_date: new Date('2025-03-31'),
          is_active: false,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Setup badge series
      await db
        .insertInto('badge_series')
        .values({
          id: seriesId,
          slug: 'test-badge',
          name: 'Test Badge',
          description: 'Test',
          is_mystery: false,
          icon_url: '/test.png',
          animated_icon_url: null,
          fx_config: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Setup series definitions for both seasons
      await db
        .insertInto('badge_series_definitions')
        .values([
          {
            series_id: seriesId,
            season_id: oldSeasonId,
            rarity: 'common' as const,
            max_supply: 100,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          },
          {
            series_id: seriesId,
            season_id: newSeasonId,
            rarity: 'common' as const,
            max_supply: 100,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      // Create badges - one active, one to be decayed
      const oldDate = new Date('2024-12-01'); // Will decay
      const recentDate = new Date('2024-12-30'); // Won't decay

      await db
        .insertInto('user_badges')
        .values([
          {
            id: 'BADGE_001' as any,
            user_id: userId,
            series_id: seriesId,
            season_id: oldSeasonId,
            tier: 1,
            progress_value: 10,
            is_decayed: false,
            obtained_at: oldDate,
            last_activity_at: oldDate,
            created_at: now,
            updated_at: now,
          },
          {
            id: 'BADGE_002' as any,
            user_id: userId,
            series_id: seriesId,
            season_id: oldSeasonId,
            tier: 2,
            progress_value: 25,
            is_decayed: false,
            obtained_at: recentDate,
            last_activity_at: recentDate,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      const result = await SeasonalBadgeService.transitionToNewSeason(db, newSeasonId);

      expect(result.previousSeason.id).toBe(oldSeasonId);
      expect(result.newSeason.id).toBe(newSeasonId);
      expect(result.decayedBadges).toBe(1);
      expect(result.migratedBadges).toBe(1);
      expect(result.newBadgesAvailable).toBe(1);
    });
  });

  describe('applySeasonalTheme', () => {
    test('applies theme to badge series definition', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const seriesId = 'SERIES_001' as BadgeSeriesId;

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date('2025-01-01'),
          end_date: new Date('2025-03-31'),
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
          slug: 'themed-badge',
          name: 'Themed Badge',
          description: 'Test',
          is_mystery: false,
          icon_url: '/test.png',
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
          rarity: 'rare' as const,
          max_supply: 50,
          allocation_method: 'fixed' as const,
          seasonal_theme: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      const theme = {
        primaryColor: '#FF0000',
        secondaryColor: '#00FF00',
        specialEffects: ['sparkle', 'glow'],
        themeElements: ['winter', 'snow'],
      };

      await SeasonalBadgeService.applySeasonalTheme(db, seasonId, seriesId, theme);

      const updated = await db
        .selectFrom('badge_series_definitions')
        .select('seasonal_theme')
        .where('season_id', '=', seasonId)
        .where('series_id', '=', seriesId)
        .executeTakeFirst();

      expect(JSON.parse(updated!.seasonal_theme!)).toEqual(theme);
    });
  });

  describe('getSeasonStatistics', () => {
    test('calculates season statistics correctly', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const seriesIds = ['SERIES_001', 'SERIES_002'] as BadgeSeriesId[];

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: new Date('2025-01-01'),
          end_date: new Date('2025-03-31'),
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Setup badge series
      await db
        .insertInto('badge_series')
        .values([
          {
            id: seriesIds[0],
            slug: 'popular',
            name: 'Popular Badge',
            description: 'Test',
            is_mystery: false,
            icon_url: '/test1.png',
            animated_icon_url: null,
            fx_config: null,
            created_at: now,
            updated_at: now,
          },
          {
            id: seriesIds[1],
            slug: 'rare',
            name: 'Rare Badge',
            description: 'Test',
            is_mystery: false,
            icon_url: '/test2.png',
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
            rarity: 'legendary' as const,
            max_supply: 10,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      // Create user badges
      await db
        .insertInto('user_badges')
        .values([
          // 3 users have popular badge
          {
            id: 'BADGE_001' as any,
            user_id: 'user1' as UserId,
            series_id: seriesIds[0],
            season_id: seasonId,
            tier: 1,
            progress_value: 10,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
          {
            id: 'BADGE_002' as any,
            user_id: 'user2' as UserId,
            series_id: seriesIds[0],
            season_id: seasonId,
            tier: 1,
            progress_value: 15,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
          {
            id: 'BADGE_003' as any,
            user_id: 'user3' as UserId,
            series_id: seriesIds[0],
            season_id: seasonId,
            tier: 2,
            progress_value: 20,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
          // 1 user has rare badge
          {
            id: 'BADGE_004' as any,
            user_id: 'user1' as UserId,
            series_id: seriesIds[1],
            season_id: seasonId,
            tier: 1,
            progress_value: 5,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      const stats = await SeasonalBadgeService.getSeasonStatistics(db, seasonId);

      expect(stats.totalBadgesEarned).toBe(4);
      expect(stats.uniqueEarners).toBe(3);
      expect(stats.mostPopularBadge?.seriesId).toBe(seriesIds[0]);
      expect(stats.mostPopularBadge?.earnCount).toBe(3);
      expect(stats.rarityDistribution.common).toBe(3);
      expect(stats.rarityDistribution.legendary).toBe(1);
    });
  });

  describe('getUserSeasonProgress', () => {
    test('calculates user progress for season', async () => {
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const userId = 'user123' as UserId;
      const seriesIds = ['SERIES_001', 'SERIES_002', 'SERIES_003'] as BadgeSeriesId[];

      const futureDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days from now

      await db
        .insertInto('badge_seasons')
        .values({
          id: seasonId,
          name: 'Q1 2025',
          short_name: 'Q1',
          start_date: now,
          end_date: futureDate,
          is_active: true,
          decay_grace_period_days: 30,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Setup 3 possible badges
      for (let i = 0; i < seriesIds.length; i++) {
        await db
          .insertInto('badge_series')
          .values({
            id: seriesIds[i],
            slug: `badge-${i}`,
            name: `Badge ${i}`,
            description: 'Test',
            is_mystery: false,
            icon_url: '/test.png',
            animated_icon_url: null,
            fx_config: null,
            created_at: now,
            updated_at: now,
          })
          .execute();

        await db
          .insertInto('badge_series_definitions')
          .values({
            series_id: seriesIds[i],
            season_id: seasonId,
            rarity: 'common' as const,
            max_supply: 100,
            allocation_method: 'fixed' as const,
            seasonal_theme: null,
            created_at: now,
            updated_at: now,
          })
          .execute();
      }

      // User has earned 2 out of 3 badges
      await db
        .insertInto('user_badges')
        .values([
          {
            id: 'BADGE_001' as any,
            user_id: userId,
            series_id: seriesIds[0],
            season_id: seasonId,
            tier: 2,
            progress_value: 25,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
          {
            id: 'BADGE_002' as any,
            user_id: userId,
            series_id: seriesIds[1],
            season_id: seasonId,
            tier: 3,
            progress_value: 50,
            is_decayed: false,
            obtained_at: now,
            last_activity_at: now,
            created_at: now,
            updated_at: now,
          },
        ])
        .execute();

      const progress = await SeasonalBadgeService.getUserSeasonProgress(db, userId, seasonId);

      expect(progress.badgesEarned).toBe(2);
      expect(progress.totalProgress).toBe(75);
      expect(progress.topTierAchieved).toBe(3);
      expect(progress.seasonCompletion).toBe(67); // 2/3 = 66.67%
      expect(progress.daysUntilSeasonEnd).toBeGreaterThan(25);
    });
  });
});
