import { describe, expect, test, beforeEach } from 'vitest';
import { BadgeProgressionService } from './badge-progression.service';
import { db } from '../db';
import type { BadgeSeriesId, BadgeSeason, UserId, BadgeId } from '../db/types';
import { sql } from 'kysely';

describe('BadgeProgressionService', () => {
  const userId = 'user123' as UserId;
  const seriesId = 'SERIES_001' as BadgeSeriesId;
  const seasonId = 'S2025Q1' as BadgeSeason['id'];
  const now = new Date();

  beforeEach(async () => {
    await db.deleteFrom('badge_progression_history').execute();
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();

    // Setup test data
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
        slug: 'reviewer',
        name: 'The Reviewer',
        description: 'For dedicated reviewers',
        is_mystery: false,
        icon_url: '/badges/reviewer.png',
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
        rarity: 'common' as const,
        max_supply: 1000,
        allocation_method: 'fixed' as const,
        seasonal_theme: null,
        created_at: now,
        updated_at: now,
      })
      .execute();

    // Setup tier definitions
    await db
      .insertInto('badge_tier_definitions')
      .values([
        {
          series_id: seriesId,
          season_id: seasonId,
          tier: 1,
          threshold_value: 0,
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
          threshold_value: 10,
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
          threshold_value: 50,
          threshold_type: 'review_count' as const,
          multiplier: 2.0,
          bonus_fx: JSON.stringify({ sparkle: true, glow: true }),
          created_at: now,
          updated_at: now,
        },
      ])
      .execute();
  });

  describe('updateProgress', () => {
    test('creates initial badge if none exists', async () => {
      const result = await BadgeProgressionService.updateProgress(db, {
        userId,
        seriesId,
        progressType: 'review_count',
        incrementValue: 5,
      });

      expect(result).toBeTruthy();
      expect(result?.badge.user_id).toBe(userId);
      expect(result?.badge.series_id).toBe(seriesId);
      expect(result?.badge.tier).toBe(1);
      expect(result?.badge.progress_value).toBe(5);
      expect(result?.previousTier).toBe(1);
      expect(result?.newTier).toBe(1);
    });

    test('progresses to tier 2 when threshold is met', async () => {
      // Create initial badge
      await BadgeProgressionService.updateProgress(db, {
        userId,
        seriesId,
        progressType: 'review_count',
        incrementValue: 5,
      });

      // Progress to tier 2
      const result = await BadgeProgressionService.updateProgress(db, {
        userId,
        seriesId,
        progressType: 'review_count',
        incrementValue: 5, // Total: 10
      });

      expect(result?.badge.tier).toBe(2);
      expect(result?.badge.progress_value).toBe(10);
      expect(result?.previousTier).toBe(1);
      expect(result?.newTier).toBe(2);
      expect(result?.progressionRewards).toEqual({
        multiplierIncrease: 0.5,
        bonusFx: { sparkle: true },
      });
    });

    test('stores progression history', async () => {
      const result = await BadgeProgressionService.updateProgress(db, {
        userId,
        seriesId,
        progressType: 'review_count',
        incrementValue: 15,
        metadata: { source: 'unit_test' },
      });

      const history = await db
        .selectFrom('badge_progression_history')
        .selectAll()
        .where('badge_id', '=', result!.badge.id)
        .execute();

      expect(history).toHaveLength(1);
      expect(history[0].from_tier).toBe(1);
      expect(history[0].to_tier).toBe(2);
      expect(history[0].progress_value).toBe(15);
      expect(history[0].event_type).toBe('review_count');
      expect(JSON.parse(history[0].event_metadata!)).toEqual({ source: 'unit_test' });
    });
  });

  describe('calculateTier', () => {
    test('correctly calculates tier based on progress', () => {
      const tierDefs = [
        { tier: 1, threshold_value: 0 },
        { tier: 2, threshold_value: 10 },
        { tier: 3, threshold_value: 50 },
      ] as any;

      expect(BadgeProgressionService.calculateTier(0, tierDefs)).toBe(1);
      expect(BadgeProgressionService.calculateTier(5, tierDefs)).toBe(1);
      expect(BadgeProgressionService.calculateTier(10, tierDefs)).toBe(2);
      expect(BadgeProgressionService.calculateTier(49, tierDefs)).toBe(2);
      expect(BadgeProgressionService.calculateTier(50, tierDefs)).toBe(3);
      expect(BadgeProgressionService.calculateTier(100, tierDefs)).toBe(3);
    });
  });

  describe('getProgressToNextTier', () => {
    test('calculates progress percentage for tier 1', async () => {
      const badge = await BadgeProgressionService.createInitialBadge(
        db,
        userId,
        seriesId,
        seasonId,
      );

      await db
        .updateTable('user_badges')
        .set({ progress_value: 7 })
        .where('id', '=', badge.id)
        .execute();

      const progress = await BadgeProgressionService.getProgressToNextTier(db, badge.id);

      expect(progress).toEqual({
        currentProgress: 7,
        nextTierThreshold: 10,
        percentageComplete: 70,
      });
    });

    test('returns 100% for max tier', async () => {
      const badge = await BadgeProgressionService.createInitialBadge(
        db,
        userId,
        seriesId,
        seasonId,
      );

      await db
        .updateTable('user_badges')
        .set({ tier: 3, progress_value: 75 })
        .where('id', '=', badge.id)
        .execute();

      const progress = await BadgeProgressionService.getProgressToNextTier(db, badge.id);

      expect(progress).toEqual({
        currentProgress: 75,
        nextTierThreshold: null,
        percentageComplete: 100,
      });
    });
  });

  describe('bulkUpdateProgress', () => {
    test('processes multiple progression events in transaction', async () => {
      const events = [
        {
          userId: 'user1' as UserId,
          seriesId,
          progressType: 'review_count' as const,
          incrementValue: 5,
        },
        {
          userId: 'user2' as UserId,
          seriesId,
          progressType: 'review_count' as const,
          incrementValue: 15,
        },
        {
          userId: 'user3' as UserId,
          seriesId,
          progressType: 'review_count' as const,
          incrementValue: 60,
        },
      ];

      const results = await BadgeProgressionService.bulkUpdateProgress(db, events);

      expect(results).toHaveLength(3);
      expect(results[0].badge.tier).toBe(1);
      expect(results[1].badge.tier).toBe(2);
      expect(results[2].badge.tier).toBe(3);
    });
  });

  describe('getLeaderboard', () => {
    test('returns ranked users by tier and progress', async () => {
      // Create badges for multiple users
      const users = [
        { userId: 'user1' as UserId, progress: 5 }, // Tier 1
        { userId: 'user2' as UserId, progress: 15 }, // Tier 2
        { userId: 'user3' as UserId, progress: 55 }, // Tier 3
        { userId: 'user4' as UserId, progress: 12 }, // Tier 2
      ];

      for (const user of users) {
        await BadgeProgressionService.updateProgress(db, {
          userId: user.userId,
          seriesId,
          progressType: 'review_count',
          incrementValue: user.progress,
        });
      }

      const leaderboard = await BadgeProgressionService.getLeaderboard(db, seriesId, seasonId, 3);

      expect(leaderboard).toHaveLength(3);
      expect(leaderboard[0].userId).toBe('user3');
      expect(leaderboard[0].tier).toBe(3);
      expect(leaderboard[0].rank).toBe(1);
      expect(leaderboard[1].userId).toBe('user2');
      expect(leaderboard[1].tier).toBe(2);
      expect(leaderboard[2].userId).toBe('user4');
      expect(leaderboard[2].tier).toBe(2);
    });
  });
});
