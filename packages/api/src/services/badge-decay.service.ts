import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { BadgeId, UserId, UserBadge, BadgeSeason } from '../db/types';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type DecayCheckResult = {
  badgeId: BadgeId;
  userId: UserId;
  daysSinceActivity: number;
  currentTier: number;
  willDecay: boolean;
  daysUntilDecay: number;
};

export type DecayProcessResult = {
  processedCount: number;
  decayedCount: number;
  restoredCount: number;
  tierReductions: number;
};

export type DecayProtectionLevel = 'none' | 'partial' | 'full';

export const BadgeDecayService = {
  async checkBadgesForDecay(
    db: KyselyDatabase,
    seasonId?: BadgeSeason['id'],
  ): Promise<DecayCheckResult[]> {
    const baseQuery = db
      .selectFrom('user_badges as ub')
      .innerJoin('badge_seasons as bs', 'ub.season_id', 'bs.id')
      .select([
        'ub.id as badgeId',
        'ub.user_id as userId',
        'ub.tier as currentTier',
        'ub.last_activity_at',
        'ub.is_decayed',
        'bs.decay_grace_period_days',
        'bs.end_date',
      ])
      .where('ub.is_decayed', '=', false);

    const query = seasonId ? baseQuery.where('ub.season_id', '=', seasonId) : baseQuery;

    const badges = await query.execute();

    return badges.map((badge) => {
      const daysSinceActivity = Math.floor(
        (Date.now() - badge.last_activity_at.getTime()) / (24 * 60 * 60 * 1000),
      );

      const decayThreshold = this.calculateDecayThreshold(
        badge.end_date,
        badge.decay_grace_period_days,
      );

      const willDecay = daysSinceActivity >= decayThreshold;
      const daysUntilDecay = Math.max(0, decayThreshold - daysSinceActivity);

      return {
        badgeId: badge.badgeId,
        userId: badge.userId,
        daysSinceActivity,
        currentTier: badge.currentTier,
        willDecay,
        daysUntilDecay,
      };
    });
  },

  calculateDecayThreshold(seasonEndDate: Date, gracePeriodDays: number): number {
    const daysSinceSeasonEnd = Math.max(
      0,
      Math.floor((Date.now() - seasonEndDate.getTime()) / (24 * 60 * 60 * 1000)),
    );

    if (daysSinceSeasonEnd === 0) {
      return Infinity;
    }

    return gracePeriodDays;
  },

  async processDecay(
    db: KyselyDatabase,
    options: {
      seasonId?: BadgeSeason['id'];
      dryRun?: boolean;
      protectionLevel?: DecayProtectionLevel;
    } = {},
  ): Promise<DecayProcessResult> {
    const { seasonId, dryRun = false, protectionLevel = 'partial' } = options;

    const decayChecks = await this.checkBadgesForDecay(db, seasonId);
    const badgesToDecay = decayChecks.filter((check) => check.willDecay);

    if (dryRun) {
      return {
        processedCount: decayChecks.length,
        decayedCount: badgesToDecay.length,
        restoredCount: 0,
        tierReductions: 0,
      };
    }

    let decayedCount = 0;
    let tierReductions = 0;

    await db.transaction().execute(async (trx) => {
      for (const badge of badgesToDecay) {
        const decayResult = await this.applyDecayToBadge(trx, badge.badgeId, protectionLevel);

        if (decayResult.decayed) {
          decayedCount++;
        }
        if (decayResult.tierReduced) {
          tierReductions++;
        }
      }
    });

    return {
      processedCount: decayChecks.length,
      decayedCount,
      restoredCount: 0,
      tierReductions,
    };
  },

  async applyDecayToBadge(
    db: KyselyDatabase,
    badgeId: BadgeId,
    protectionLevel: DecayProtectionLevel,
  ): Promise<{ decayed: boolean; tierReduced: boolean }> {
    const badge = await db
      .selectFrom('user_badges')
      .selectAll()
      .where('id', '=', badgeId)
      .executeTakeFirstOrThrow();

    if (protectionLevel === 'full') {
      return { decayed: false, tierReduced: false };
    }

    const updates: Partial<UserBadge> = {
      updated_at: new Date(),
    };

    if (protectionLevel === 'partial' && badge.tier > 1) {
      updates.tier = badge.tier - 1;
      updates.progress_value = Math.floor(badge.progress_value * 0.75);

      await db.updateTable('user_badges').set(updates).where('id', '=', badgeId).execute();

      await this.recordDecayEvent(db, badgeId, 'tier_reduction', badge.tier, updates.tier);

      return { decayed: false, tierReduced: true };
    } else {
      updates.is_decayed = true;
      updates.tier = 0;
      updates.progress_value = 0;

      await db.updateTable('user_badges').set(updates).where('id', '=', badgeId).execute();

      await this.recordDecayEvent(db, badgeId, 'full_decay', badge.tier, 0);

      return { decayed: true, tierReduced: false };
    }
  },

  async restoreDecayedBadge(
    db: KyselyDatabase,
    badgeId: BadgeId,
    restoreToTier: number = 1,
  ): Promise<UserBadge> {
    await db
      .selectFrom('user_badges')
      .selectAll()
      .where('id', '=', badgeId)
      .where('is_decayed', '=', true)
      .executeTakeFirstOrThrow();

    const restoredBadge = await db
      .updateTable('user_badges')
      .set({
        is_decayed: false,
        tier: restoreToTier,
        progress_value: 0,
        last_activity_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', badgeId)
      .returningAll()
      .executeTakeFirstOrThrow();

    await this.recordDecayEvent(db, badgeId, 'restoration', 0, restoreToTier);

    return restoredBadge;
  },

  async recordDecayEvent(
    db: KyselyDatabase,
    badgeId: BadgeId,
    eventType: 'full_decay' | 'tier_reduction' | 'restoration',
    fromTier: number,
    toTier: number,
  ): Promise<void> {
    await db
      .insertInto('badge_decay_events')
      .values({
        badge_id: badgeId,
        event_type: eventType,
        from_tier: fromTier,
        to_tier: toTier,
        occurred_at: sql`NOW()`,
        created_at: sql`NOW()`,
      })
      .execute();
  },

  async preventDecayForUser(
    db: KyselyDatabase,
    userId: UserId,
    durationDays: number,
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

    await db
      .insertInto('decay_protection')
      .values({
        user_id: userId,
        protection_type: 'temporary',
        expires_at: expiresAt,
        created_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .onConflict((oc) =>
        oc.column('user_id').doUpdateSet({
          expires_at: sql`GREATEST(decay_protection.expires_at, ${expiresAt})`,
          updated_at: sql`NOW()`,
        }),
      )
      .execute();
  },

  async hasDecayProtection(db: KyselyDatabase, userId: UserId): Promise<boolean> {
    const protection = await db
      .selectFrom('decay_protection')
      .select('expires_at')
      .where('user_id', '=', userId)
      .where('expires_at', '>', sql`NOW()`)
      .executeTakeFirst();

    return !!protection;
  },

  async refreshBadgeActivity(db: KyselyDatabase, badgeId: BadgeId): Promise<void> {
    await db
      .updateTable('user_badges')
      .set({
        last_activity_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', badgeId)
      .execute();
  },

  async getDecayWarnings(
    db: KyselyDatabase,
    userId: UserId,
    warningThresholdDays: number = 7,
  ): Promise<
    Array<{
      badge: UserBadge;
      daysUntilDecay: number;
      protectionActive: boolean;
    }>
  > {
    const hasProtection = await this.hasDecayProtection(db, userId);

    const badges = await db
      .selectFrom('user_badges as ub')
      .innerJoin('badge_seasons as bs', 'ub.season_id', 'bs.id')
      .innerJoin('badge_series as bsr', 'ub.series_id', 'bsr.id')
      .selectAll('ub')
      .select([
        'bs.decay_grace_period_days',
        'bs.end_date as season_end_date',
        'bsr.name as series_name',
      ])
      .where('ub.user_id', '=', userId)
      .where('ub.is_decayed', '=', false)
      .execute();

    const warnings = [];

    for (const badge of badges) {
      const daysSinceActivity = Math.floor(
        (Date.now() - badge.last_activity_at.getTime()) / (24 * 60 * 60 * 1000),
      );

      const decayThreshold = this.calculateDecayThreshold(
        badge.season_end_date,
        badge.decay_grace_period_days,
      );

      const daysUntilDecay = decayThreshold - daysSinceActivity;

      if (daysUntilDecay <= warningThresholdDays && daysUntilDecay > 0) {
        warnings.push({
          badge: badge as UserBadge,
          daysUntilDecay,
          protectionActive: hasProtection,
        });
      }
    }

    return warnings.sort((a, b) => a.daysUntilDecay - b.daysUntilDecay);
  },

  async getDecayStatistics(
    db: KyselyDatabase,
    seasonId: BadgeSeason['id'],
  ): Promise<{
    totalBadges: number;
    activeBadges: number;
    decayedBadges: number;
    averageDaysSinceActivity: number;
    badgesAtRisk: number;
  }> {
    const stats = await db
      .selectFrom('user_badges')
      .select([
        db.fn.count('id').as('total'),
        db.fn.count(sql`CASE WHEN is_decayed = false THEN 1 END`).as('active'),
        db.fn.count(sql`CASE WHEN is_decayed = true THEN 1 END`).as('decayed'),
        db.fn.avg(sql`EXTRACT(DAY FROM NOW() - last_activity_at)`).as('avg_days_inactive'),
      ])
      .where('season_id', '=', seasonId)
      .executeTakeFirst();

    const atRiskCheck = await this.checkBadgesForDecay(db, seasonId);
    const badgesAtRisk = atRiskCheck.filter(
      (check) => check.daysUntilDecay <= 7 && !check.willDecay,
    ).length;

    return {
      totalBadges: Number(stats?.total || 0),
      activeBadges: Number(stats?.active || 0),
      decayedBadges: Number(stats?.decayed || 0),
      averageDaysSinceActivity: Number(stats?.avg_days_inactive || 0),
      badgesAtRisk,
    };
  },
};
