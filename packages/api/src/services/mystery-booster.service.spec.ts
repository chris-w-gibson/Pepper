import { describe, expect, test, beforeEach, vi } from 'vitest';
import fc from 'fast-check';
import { MysteryBoosterService } from './mystery-booster.service';
import { db } from '../db';
import type { BadgeSeriesId, BadgeSeason, UserId } from '../db/types';

describe('MysteryBoosterService', () => {
  const userId = 'user123' as UserId;
  const seasonId = 'S2025Q1' as BadgeSeason['id'];
  const now = new Date();

  beforeEach(async () => {
    await db.deleteFrom('booster_opening_history').execute();
    await db.deleteFrom('user_booster_inventory').execute();
    await db.deleteFrom('badge_progression_history').execute();
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();

    // Setup active season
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

    // Setup test badges with different rarities
    const badgeData = [
      {
        id: 'SERIES_001' as BadgeSeriesId,
        slug: 'common1',
        rarity: 'common' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_002' as BadgeSeriesId,
        slug: 'common2',
        rarity: 'common' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_003' as BadgeSeriesId,
        slug: 'uncommon1',
        rarity: 'uncommon' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_004' as BadgeSeriesId,
        slug: 'rare1',
        rarity: 'rare' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_005' as BadgeSeriesId,
        slug: 'epic1',
        rarity: 'epic' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_006' as BadgeSeriesId,
        slug: 'legendary1',
        rarity: 'legendary' as const,
        is_mystery: false,
      },
      {
        id: 'SERIES_007' as BadgeSeriesId,
        slug: 'mystery1',
        rarity: 'rare' as const,
        is_mystery: true,
      },
    ];

    for (const badge of badgeData) {
      await db
        .insertInto('badge_series')
        .values({
          id: badge.id,
          slug: badge.slug,
          name: `Badge ${badge.slug}`,
          description: `Description for ${badge.slug}`,
          is_mystery: badge.is_mystery,
          icon_url: `/badges/${badge.slug}.png`,
          animated_icon_url: null,
          fx_config: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      await db
        .insertInto('badge_series_definitions')
        .values({
          series_id: badge.id,
          season_id: seasonId,
          rarity: badge.rarity,
          max_supply: 1000,
          allocation_method: 'booster' as const,
          seasonal_theme: null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      // Add tier definitions for progression
      await db
        .insertInto('badge_tier_definitions')
        .values({
          series_id: badge.id,
          season_id: seasonId,
          tier: 1,
          threshold_value: 0,
          threshold_type: 'booster_grant' as const,
          multiplier: 1.0,
          bonus_fx: null,
          created_at: now,
          updated_at: now,
        })
        .execute();
    }
  });

  describe('openBoosterPack', () => {
    test('opens bronze pack with correct badge count', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'bronze', 1);

      const result = await MysteryBoosterService.openBoosterPack(db, userId, 'bronze');

      expect(result.badges).toHaveLength(3);
      expect(result.badges.some((b) => b.rarity === 'common')).toBe(true);
    });

    test('gold pack guarantees rare or better', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'gold', 1);

      const result = await MysteryBoosterService.openBoosterPack(db, userId, 'gold');

      expect(result.badges).toHaveLength(5);

      const hasRareOrBetter = result.badges.some((b) =>
        ['rare', 'epic', 'legendary'].includes(b.rarity),
      );
      expect(hasRareOrBetter).toBe(true);
    });

    test('calculates bonus rewards correctly', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'platinum', 1);

      const result = await MysteryBoosterService.openBoosterPack(db, userId, 'platinum');

      expect(result.bonusRewards).toBeDefined();
      expect(result.bonusRewards?.experiencePoints).toBeGreaterThan(0);
    });

    test('records booster opening history', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'silver', 1);

      await MysteryBoosterService.openBoosterPack(db, userId, 'silver');

      const history = await db
        .selectFrom('booster_opening_history')
        .selectAll()
        .where('user_id', '=', userId)
        .execute();

      expect(history).toHaveLength(1);
      expect(history[0].pack_tier).toBe('silver');
      expect(JSON.parse(history[0].badges_received)).toHaveLength(4);
    });
  });

  describe('selectBadgeByRarity', () => {
    test('selects badge of specified rarity', () => {
      const badges = [
        { id: 'B1', rarity: 'common' },
        { id: 'B2', rarity: 'uncommon' },
        { id: 'B3', rarity: 'rare' },
      ] as any;

      const selected = MysteryBoosterService.selectBadgeByRarity(badges, 'uncommon');
      expect(selected?.rarity).toBe('uncommon');
    });

    test('falls back to lower rarity if target not available', () => {
      const badges = [
        { id: 'B1', rarity: 'common' },
        { id: 'B2', rarity: 'uncommon' },
      ] as any;

      const selected = MysteryBoosterService.selectBadgeByRarity(badges, 'legendary');
      expect(['common', 'uncommon']).toContain(selected?.rarity);
    });
  });

  describe('selectMysteryBadge', () => {
    test('selects only mystery badges', () => {
      const badges = [
        { id: 'B1', is_mystery: false },
        { id: 'B2', is_mystery: true },
        { id: 'B3', is_mystery: true },
      ] as any;

      const selected = MysteryBoosterService.selectMysteryBadge(badges);
      expect(selected?.is_mystery).toBe(true);
    });

    test('returns null if no mystery badges', () => {
      const badges = [
        { id: 'B1', is_mystery: false },
        { id: 'B2', is_mystery: false },
      ] as any;

      const selected = MysteryBoosterService.selectMysteryBadge(badges);
      expect(selected).toBeNull();
    });
  });

  describe('getUserBoosterInventory', () => {
    test('returns correct inventory counts', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'bronze', 3);
      await MysteryBoosterService.grantBoosterPack(db, userId, 'gold', 1);

      const inventory = await MysteryBoosterService.getUserBoosterInventory(db, userId);

      expect(inventory).toEqual({
        bronze: 3,
        silver: 0,
        gold: 1,
        platinum: 0,
      });
    });
  });

  describe('grantBoosterPack', () => {
    test('grants new booster pack', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'silver', 2);

      const inventory = await db
        .selectFrom('user_booster_inventory')
        .selectAll()
        .where('user_id', '=', userId)
        .executeTakeFirst();

      expect(inventory?.pack_tier).toBe('silver');
      expect(inventory?.quantity).toBe(2);
    });

    test('increments existing booster pack quantity', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'gold', 1);
      await MysteryBoosterService.grantBoosterPack(db, userId, 'gold', 2);

      const inventory = await db
        .selectFrom('user_booster_inventory')
        .selectAll()
        .where('user_id', '=', userId)
        .where('pack_tier', '=', 'gold')
        .executeTakeFirst();

      expect(inventory?.quantity).toBe(3);
    });
  });

  describe('consumeBoosterPack', () => {
    test('consumes booster pack when available', async () => {
      await MysteryBoosterService.grantBoosterPack(db, userId, 'bronze', 2);

      const consumed = await MysteryBoosterService.consumeBoosterPack(db, userId, 'bronze');

      expect(consumed).toBe(true);

      const inventory = await MysteryBoosterService.getUserBoosterInventory(db, userId);
      expect(inventory.bronze).toBe(1);
    });

    test('returns false when no packs available', async () => {
      const consumed = await MysteryBoosterService.consumeBoosterPack(db, userId, 'platinum');
      expect(consumed).toBe(false);
    });
  });

  describe('calculateBonusRewards', () => {
    test('calculates higher rewards for higher tier packs', () => {
      const badges = [
        {
          seriesId: 'S1' as BadgeSeriesId,
          seriesName: 'Badge 1',
          rarity: 'common' as const,
          isMystery: false,
        },
        {
          seriesId: 'S2' as BadgeSeriesId,
          seriesName: 'Badge 2',
          rarity: 'rare' as const,
          isMystery: false,
        },
      ];

      const bronzeRewards = MysteryBoosterService.calculateBonusRewards('bronze', badges);
      const platinumRewards = MysteryBoosterService.calculateBonusRewards('platinum', badges);

      expect(platinumRewards.experiencePoints!).toBeGreaterThan(bronzeRewards.experiencePoints!);
    });

    test('adds multiplier boost for mystery badges', () => {
      const badges = [
        {
          seriesId: 'S1' as BadgeSeriesId,
          seriesName: 'Badge 1',
          rarity: 'common' as const,
          isMystery: true,
        },
        {
          seriesId: 'S2' as BadgeSeriesId,
          seriesName: 'Badge 2',
          rarity: 'rare' as const,
          isMystery: true,
        },
      ];

      const rewards = MysteryBoosterService.calculateBonusRewards('gold', badges);

      expect(rewards.multiplierBoost).toBe(0.1);
    });
  });

  describe('property-based tests', () => {
    test('selectWeightedRandomBadge always returns a valid badge', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              id: fc.string(),
              rarity: fc.oneof(
                fc.constant('common'),
                fc.constant('uncommon'),
                fc.constant('rare'),
                fc.constant('epic'),
                fc.constant('legendary'),
              ),
            }),
            { minLength: 1, maxLength: 100 },
          ),
          (badges) => {
            const result = MysteryBoosterService.selectWeightedRandomBadge(badges as any);
            expect(result).toBeTruthy();
            expect(badges).toContainEqual(result);
          },
        ),
      );
    });

    test('selectBadgeByRarity respects rarity hierarchy', () => {
      const rarityOrder = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              id: fc.string(),
              rarity: fc.constantFrom(...rarityOrder),
            }),
            { minLength: 5, maxLength: 20 },
          ),
          fc.constantFrom(...rarityOrder),
          (badges, targetRarity) => {
            const result = MysteryBoosterService.selectBadgeByRarity(
              badges as any,
              targetRarity as any,
            );

            if (result) {
              const targetIndex = rarityOrder.indexOf(targetRarity);
              const resultIndex = rarityOrder.indexOf(result.rarity);
              expect(resultIndex).toBeGreaterThanOrEqual(targetIndex);
            }
          },
        ),
      );
    });
  });
});
