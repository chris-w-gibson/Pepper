import { describe, expect, test, beforeEach } from 'vitest';
import { BadgeDecayService } from './badge-decay.service';
import { db } from '../db';
import type { BadgeSeriesId, BadgeSeason, UserId, BadgeId } from '../db/types';

describe('BadgeDecayService', () => {
  const userId = 'user123' as UserId;
  const seriesId = 'SERIES_001' as BadgeSeriesId;
  const seasonId = 'S2024Q4' as BadgeSeason['id'];
  const now = new Date();

  beforeEach(async () => {
    await db.deleteFrom('badge_decay_events').execute();
    await db.deleteFrom('decay_protection').execute();
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();
  });

  async function setupTestData(seasonEndDaysAgo: number, lastActivityDaysAgo: number) {
    const seasonEndDate = new Date(now.getTime() - seasonEndDaysAgo * 24 * 60 * 60 * 1000);
    const lastActivityDate = new Date(now.getTime() - lastActivityDaysAgo * 24 * 60 * 60 * 1000);

    await db
      .insertInto('badge_seasons')
      .values({
        id: seasonId,
        name: 'Q4 2024',
        short_name: 'Q4',
        start_date: new Date(seasonEndDate.getTime() - 90 * 24 * 60 * 60 * 1000),
        end_date: seasonEndDate,
        is_active: false,
        decay_grace_period_days: 30,
        created_at: now,
        updated_at: now,
      })
      .execute();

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

    await db
      .insertInto('badge_series_definitions')
      .values({
        series_id: seriesId,
        season_id: seasonId,
        rarity: 'common' as const,
        max_supply: 100,
        allocation_method: 'fixed' as const,
        seasonal_theme: null,
        created_at: now,
        updated_at: now,
      })
      .execute();

    const badgeId = 'BADGE_001' as BadgeId;
    await db
      .insertInto('user_badges')
      .values({
        id: badgeId,
        user_id: userId,
        series_id: seriesId,
        season_id: seasonId,
        tier: 2,
        progress_value: 25,
        is_decayed: false,
        obtained_at: lastActivityDate,
        last_activity_at: lastActivityDate,
        created_at: now,
        updated_at: now,
      })
      .execute();

    return badgeId;
  }

  describe('checkBadgesForDecay', () => {
    test('identifies badges that should decay', async () => {
      // Season ended 40 days ago, last activity 35 days ago
      // With 30 day grace period, should decay
      await setupTestData(40, 35);

      const results = await BadgeDecayService.checkBadgesForDecay(db, seasonId);

      expect(results).toHaveLength(1);
      expect(results[0].willDecay).toBe(true);
      expect(results[0].daysSinceActivity).toBe(35);
      expect(results[0].daysUntilDecay).toBe(0);
    });

    test('respects grace period', async () => {
      // Season ended 40 days ago, last activity 20 days ago
      // With 30 day grace period, should not decay yet
      await setupTestData(40, 20);

      const results = await BadgeDecayService.checkBadgesForDecay(db, seasonId);

      expect(results).toHaveLength(1);
      expect(results[0].willDecay).toBe(false);
      expect(results[0].daysUntilDecay).toBe(10);
    });

    test('no decay during active season', async () => {
      // Active season
      await db
        .insertInto('badge_seasons')
        .values({
          id: 'ACTIVE' as BadgeSeason['id'],
          name: 'Active Season',
          short_name: 'AS',
          start_date: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
          end_date: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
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

      await db
        .insertInto('badge_series_definitions')
        .values({
          series_id: seriesId,
          season_id: 'ACTIVE' as BadgeSeason['id'],
          rarity: 'common' as const,
          max_supply: 100,
          allocation_method: 'fixed' as const,
          seasonal_theme: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      await db
        .insertInto('user_badges')
        .values({
          id: 'BADGE_ACTIVE' as BadgeId,
          user_id: userId,
          series_id: seriesId,
          season_id: 'ACTIVE' as BadgeSeason['id'],
          tier: 1,
          progress_value: 10,
          is_decayed: false,
          obtained_at: new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000),
          last_activity_at: new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000),
          created_at: now,
          updated_at: now,
        })
        .execute();

      const results = await BadgeDecayService.checkBadgesForDecay(
        db,
        'ACTIVE' as BadgeSeason['id'],
      );

      expect(results).toHaveLength(1);
      expect(results[0].willDecay).toBe(false);
    });
  });

  describe('processDecay', () => {
    test('processes decay with no protection', async () => {
      await setupTestData(40, 35);

      const result = await BadgeDecayService.processDecay(db, {
        seasonId,
        protectionLevel: 'none',
      });

      expect(result.processedCount).toBe(1);
      expect(result.decayedCount).toBe(1);
      expect(result.tierReductions).toBe(0);

      const badge = await db
        .selectFrom('user_badges')
        .selectAll()
        .where('id', '=', 'BADGE_001')
        .executeTakeFirst();

      expect(badge?.is_decayed).toBe(true);
      expect(badge?.tier).toBe(0);
    });

    test('processes decay with partial protection', async () => {
      await setupTestData(40, 35);

      const result = await BadgeDecayService.processDecay(db, {
        seasonId,
        protectionLevel: 'partial',
      });

      expect(result.processedCount).toBe(1);
      expect(result.decayedCount).toBe(0);
      expect(result.tierReductions).toBe(1);

      const badge = await db
        .selectFrom('user_badges')
        .selectAll()
        .where('id', '=', 'BADGE_001')
        .executeTakeFirst();

      expect(badge?.is_decayed).toBe(false);
      expect(badge?.tier).toBe(1); // Reduced from 2
      expect(badge?.progress_value).toBe(18); // 75% of 25
    });

    test('dry run does not modify data', async () => {
      await setupTestData(40, 35);

      const result = await BadgeDecayService.processDecay(db, {
        seasonId,
        dryRun: true,
      });

      expect(result.processedCount).toBe(1);
      expect(result.decayedCount).toBe(1);

      const badge = await db
        .selectFrom('user_badges')
        .selectAll()
        .where('id', '=', 'BADGE_001')
        .executeTakeFirst();

      expect(badge?.is_decayed).toBe(false);
      expect(badge?.tier).toBe(2);
    });
  });

  describe('restoreDecayedBadge', () => {
    test('restores decayed badge', async () => {
      const badgeId = await setupTestData(40, 35);

      // First decay the badge
      await db
        .updateTable('user_badges')
        .set({
          is_decayed: true,
          tier: 0,
          progress_value: 0,
        })
        .where('id', '=', badgeId)
        .execute();

      const restored = await BadgeDecayService.restoreDecayedBadge(db, badgeId, 1);

      expect(restored.is_decayed).toBe(false);
      expect(restored.tier).toBe(1);
      expect(restored.progress_value).toBe(0);
    });
  });

  describe('preventDecayForUser', () => {
    test('grants decay protection', async () => {
      await BadgeDecayService.preventDecayForUser(db, userId, 30);

      const hasProtection = await BadgeDecayService.hasDecayProtection(db, userId);
      expect(hasProtection).toBe(true);
    });

    test('extends existing protection', async () => {
      await BadgeDecayService.preventDecayForUser(db, userId, 10);
      await BadgeDecayService.preventDecayForUser(db, userId, 30);

      const protection = await db
        .selectFrom('decay_protection')
        .select('expires_at')
        .where('user_id', '=', userId)
        .executeTakeFirst();

      const daysUntilExpiry = Math.floor(
        (protection!.expires_at.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
      );

      expect(daysUntilExpiry).toBeGreaterThanOrEqual(29);
    });
  });

  describe('getDecayWarnings', () => {
    test('returns badges nearing decay', async () => {
      // Badge will decay in 5 days
      await setupTestData(40, 25);

      const warnings = await BadgeDecayService.getDecayWarnings(db, userId, 7);

      expect(warnings).toHaveLength(1);
      expect(warnings[0].daysUntilDecay).toBe(5);
      expect(warnings[0].protectionActive).toBe(false);
    });

    test('shows protection status', async () => {
      await setupTestData(40, 25);
      await BadgeDecayService.preventDecayForUser(db, userId, 30);

      const warnings = await BadgeDecayService.getDecayWarnings(db, userId, 7);

      expect(warnings).toHaveLength(1);
      expect(warnings[0].protectionActive).toBe(true);
    });
  });

  describe('refreshBadgeActivity', () => {
    test('updates last activity timestamp', async () => {
      const badgeId = await setupTestData(40, 35);
      const oldBadge = await db
        .selectFrom('user_badges')
        .select('last_activity_at')
        .where('id', '=', badgeId)
        .executeTakeFirst();

      await new Promise((resolve) => setTimeout(resolve, 10));
      await BadgeDecayService.refreshBadgeActivity(db, badgeId);

      const updatedBadge = await db
        .selectFrom('user_badges')
        .select('last_activity_at')
        .where('id', '=', badgeId)
        .executeTakeFirst();

      expect(updatedBadge!.last_activity_at.getTime()).toBeGreaterThan(
        oldBadge!.last_activity_at.getTime(),
      );
    });
  });

  describe('getDecayStatistics', () => {
    test('calculates season decay statistics', async () => {
      // Create multiple badges with different states
      await setupTestData(40, 35); // Will decay

      // Add active badge
      await db
        .insertInto('user_badges')
        .values({
          id: 'BADGE_002' as BadgeId,
          user_id: 'user2' as UserId,
          series_id: seriesId,
          season_id: seasonId,
          tier: 1,
          progress_value: 10,
          is_decayed: false,
          obtained_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
          last_activity_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Add already decayed badge
      await db
        .insertInto('user_badges')
        .values({
          id: 'BADGE_003' as BadgeId,
          user_id: 'user3' as UserId,
          series_id: seriesId,
          season_id: seasonId,
          tier: 0,
          progress_value: 0,
          is_decayed: true,
          obtained_at: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
          last_activity_at: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
          created_at: now,
          updated_at: now,
        })
        .execute();

      const stats = await BadgeDecayService.getDecayStatistics(db, seasonId);

      expect(stats.totalBadges).toBe(3);
      expect(stats.activeBadges).toBe(2);
      expect(stats.decayedBadges).toBe(1);
      expect(stats.averageDaysSinceActivity).toBeGreaterThan(0);
    });
  });
});
