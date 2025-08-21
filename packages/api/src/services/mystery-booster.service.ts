import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type {
  BadgeSeriesId,
  UserId,
  BadgeSeason,
  BadgeSeries,
  BadgeSeriesDefinition,
} from '../db/types';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type MysteryBoosterTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type MysteryBoosterPack = {
  tier: MysteryBoosterTier;
  guaranteedRarity: BadgeSeriesDefinition['rarity'];
  badgeCount: number;
  mysteryChance: number; // 0-100 percentage
};

export type BoosterOpenResult = {
  badges: Array<{
    seriesId: BadgeSeriesId;
    seriesName: string;
    rarity: BadgeSeriesDefinition['rarity'];
    isMystery: boolean;
  }>;
  bonusRewards?: {
    experiencePoints?: number;
    multiplierBoost?: number;
  };
};

const BOOSTER_PACKS: Record<MysteryBoosterTier, MysteryBoosterPack> = {
  bronze: {
    tier: 'bronze',
    guaranteedRarity: 'common',
    badgeCount: 3,
    mysteryChance: 10,
  },
  silver: {
    tier: 'silver',
    guaranteedRarity: 'uncommon',
    badgeCount: 4,
    mysteryChance: 20,
  },
  gold: {
    tier: 'gold',
    guaranteedRarity: 'rare',
    badgeCount: 5,
    mysteryChance: 35,
  },
  platinum: {
    tier: 'platinum',
    guaranteedRarity: 'epic',
    badgeCount: 6,
    mysteryChance: 50,
  },
};

const RARITY_WEIGHTS = {
  common: 50,
  uncommon: 30,
  rare: 15,
  epic: 4,
  legendary: 1,
};

export const MysteryBoosterService = {
  async openBoosterPack(
    db: KyselyDatabase,
    userId: UserId,
    packTier: MysteryBoosterTier,
  ): Promise<BoosterOpenResult> {
    const pack = BOOSTER_PACKS[packTier];
    const activeSeason = await this.getActiveSeason(db);

    if (!activeSeason) {
      throw new Error('No active season found');
    }

    // Get available badges for the season
    const availableBadges = await this.getAvailableBadgesForBooster(db, activeSeason.id);

    if (availableBadges.length === 0) {
      throw new Error('No badges available for boosters');
    }

    const selectedBadges: BoosterOpenResult['badges'] = [];

    // First, add the guaranteed rarity badge
    const guaranteedBadge = this.selectBadgeByRarity(availableBadges, pack.guaranteedRarity);

    if (guaranteedBadge) {
      selectedBadges.push({
        seriesId: guaranteedBadge.id,
        seriesName: guaranteedBadge.name,
        rarity: guaranteedBadge.rarity,
        isMystery: guaranteedBadge.is_mystery,
      });
    }

    // Fill remaining slots
    const remainingSlots = pack.badgeCount - selectedBadges.length;

    for (let i = 0; i < remainingSlots; i++) {
      // Check for mystery badge chance
      const rollMystery = Math.random() * 100 < pack.mysteryChance;

      if (rollMystery) {
        const mysteryBadge = this.selectMysteryBadge(availableBadges);
        if (mysteryBadge) {
          selectedBadges.push({
            seriesId: mysteryBadge.id,
            seriesName: mysteryBadge.name,
            rarity: mysteryBadge.rarity,
            isMystery: mysteryBadge.is_mystery,
          });
          continue;
        }
      }

      // Select random badge based on rarity weights
      const randomBadge = this.selectWeightedRandomBadge(availableBadges);
      if (randomBadge) {
        selectedBadges.push({
          seriesId: randomBadge.id,
          seriesName: randomBadge.name,
          rarity: randomBadge.rarity,
          isMystery: randomBadge.is_mystery,
        });
      }
    }

    // Grant badges to user
    await this.grantBadgesToUser(db, userId, selectedBadges, activeSeason.id);

    // Record booster opening
    await this.recordBoosterOpening(db, userId, packTier, selectedBadges);

    // Calculate bonus rewards based on pack tier
    const bonusRewards = this.calculateBonusRewards(packTier, selectedBadges);

    return {
      badges: selectedBadges,
      bonusRewards,
    };
  },

  async getActiveSeason(db: KyselyDatabase): Promise<BadgeSeason | null> {
    return (
      (await db
        .selectFrom('badge_seasons')
        .selectAll()
        .where('is_active', '=', true)
        .where('start_date', '<=', sql`NOW()`)
        .where('end_date', '>=', sql`NOW()`)
        .executeTakeFirst()) || null
    );
  },

  async getAvailableBadgesForBooster(
    db: KyselyDatabase,
    seasonId: BadgeSeason['id'],
  ): Promise<Array<BadgeSeries & BadgeSeriesDefinition>> {
    return await db
      .selectFrom('badge_series as bs')
      .innerJoin('badge_series_definitions as bsd', 'bs.id', 'bsd.series_id')
      .selectAll('bs')
      .select(['bsd.rarity', 'bsd.max_supply', 'bsd.allocation_method', 'bsd.seasonal_theme'])
      .where('bsd.season_id', '=', seasonId)
      .where('bsd.allocation_method', 'in', ['booster', 'mixed'])
      .execute();
  },

  selectBadgeByRarity(
    badges: Array<BadgeSeries & BadgeSeriesDefinition>,
    targetRarity: BadgeSeriesDefinition['rarity'],
  ): (BadgeSeries & BadgeSeriesDefinition) | null {
    const rarityBadges = badges.filter((b) => b.rarity === targetRarity);

    if (rarityBadges.length === 0) {
      // Fallback to next lower rarity
      const rarityOrder = ['legendary', 'epic', 'rare', 'uncommon', 'common'];
      const currentIndex = rarityOrder.indexOf(targetRarity);

      for (let i = currentIndex + 1; i < rarityOrder.length; i++) {
        const fallbackBadges = badges.filter((b) => b.rarity === rarityOrder[i]);
        if (fallbackBadges.length > 0) {
          return fallbackBadges[Math.floor(Math.random() * fallbackBadges.length)];
        }
      }
    }

    return rarityBadges.length > 0
      ? rarityBadges[Math.floor(Math.random() * rarityBadges.length)]
      : null;
  },

  selectMysteryBadge(
    badges: Array<BadgeSeries & BadgeSeriesDefinition>,
  ): (BadgeSeries & BadgeSeriesDefinition) | null {
    const mysteryBadges = badges.filter((b) => b.is_mystery);
    return mysteryBadges.length > 0
      ? mysteryBadges[Math.floor(Math.random() * mysteryBadges.length)]
      : null;
  },

  selectWeightedRandomBadge(
    badges: Array<BadgeSeries & BadgeSeriesDefinition>,
  ): (BadgeSeries & BadgeSeriesDefinition) | null {
    const weightedBadges: Array<{
      badge: BadgeSeries & BadgeSeriesDefinition;
      weight: number;
    }> = badges.map((badge) => ({
      badge,
      weight: RARITY_WEIGHTS[badge.rarity],
    }));

    const totalWeight = weightedBadges.reduce((sum, item) => sum + item.weight, 0);
    const random = Math.random() * totalWeight;

    let accumulator = 0;
    for (const item of weightedBadges) {
      accumulator += item.weight;
      if (random <= accumulator) {
        return item.badge;
      }
    }

    return badges[0] || null;
  },

  async grantBadgesToUser(
    db: KyselyDatabase,
    userId: UserId,
    badges: BoosterOpenResult['badges'],
    _seasonId: BadgeSeason['id'],
  ): Promise<void> {
    const { BadgeProgressionService } = await import('./badge-progression.service');

    for (const badge of badges) {
      await BadgeProgressionService.updateProgress(db, {
        userId,
        seriesId: badge.seriesId,
        progressType: 'booster_grant',
        incrementValue: 0,
        metadata: {
          source: 'mystery_booster',
          rarity: badge.rarity,
          isMystery: badge.isMystery,
        },
      });
    }
  },

  async recordBoosterOpening(
    db: KyselyDatabase,
    userId: UserId,
    packTier: MysteryBoosterTier,
    badges: BoosterOpenResult['badges'],
  ): Promise<void> {
    await db
      .insertInto('booster_opening_history')
      .values({
        user_id: userId,
        pack_tier: packTier,
        badges_received: JSON.stringify(badges),
        opened_at: sql`NOW()`,
        created_at: sql`NOW()`,
      })
      .execute();
  },

  calculateBonusRewards(
    packTier: MysteryBoosterTier,
    badges: BoosterOpenResult['badges'],
  ): BoosterOpenResult['bonusRewards'] {
    const tierMultipliers = {
      bronze: 1,
      silver: 1.5,
      gold: 2,
      platinum: 3,
    };

    const rarityPoints = {
      common: 10,
      uncommon: 25,
      rare: 50,
      epic: 100,
      legendary: 250,
    };

    const totalPoints = badges.reduce((sum, badge) => sum + rarityPoints[badge.rarity], 0);

    const mysteryBadgeCount = badges.filter((b) => b.isMystery).length;
    const mysteryMultiplier = 1 + mysteryBadgeCount * 0.1;

    return {
      experiencePoints: Math.floor(totalPoints * tierMultipliers[packTier] * mysteryMultiplier),
      multiplierBoost: mysteryBadgeCount > 0 ? 0.05 * mysteryBadgeCount : undefined,
    };
  },

  async getUserBoosterInventory(
    db: KyselyDatabase,
    userId: UserId,
  ): Promise<Record<MysteryBoosterTier, number>> {
    const inventory = await db
      .selectFrom('user_booster_inventory')
      .select(['pack_tier', 'quantity'])
      .where('user_id', '=', userId)
      .where('quantity', '>', 0)
      .execute();

    const result: Record<MysteryBoosterTier, number> = {
      bronze: 0,
      silver: 0,
      gold: 0,
      platinum: 0,
    };

    for (const item of inventory) {
      result[item.pack_tier as MysteryBoosterTier] = item.quantity;
    }

    return result;
  },

  async grantBoosterPack(
    db: KyselyDatabase,
    userId: UserId,
    packTier: MysteryBoosterTier,
    quantity: number = 1,
  ): Promise<void> {
    await db
      .insertInto('user_booster_inventory')
      .values({
        user_id: userId,
        pack_tier: packTier,
        quantity,
        created_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'pack_tier']).doUpdateSet({
          quantity: sql`user_booster_inventory.quantity + ${quantity}`,
          updated_at: sql`NOW()`,
        }),
      )
      .execute();
  },

  async consumeBoosterPack(
    db: KyselyDatabase,
    userId: UserId,
    packTier: MysteryBoosterTier,
  ): Promise<boolean> {
    const result = await db
      .updateTable('user_booster_inventory')
      .set({
        quantity: sql`quantity - 1`,
        updated_at: sql`NOW()`,
      })
      .where('user_id', '=', userId)
      .where('pack_tier', '=', packTier)
      .where('quantity', '>', 0)
      .executeTakeFirst();

    return result.numUpdatedRows > 0;
  },
};
