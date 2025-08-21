import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type {
  BadgeSeriesId,
  BadgeId,
  UserId,
  BadgeSeason,
  UserBadge,
  BadgeTierDefinition,
} from '../db/types';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type ProgressionEvent = {
  userId: UserId;
  seriesId: BadgeSeriesId;
  progressType: BadgeTierDefinition['threshold_type'];
  incrementValue: number;
  metadata?: Record<string, unknown>;
};

export type TierProgressionResult = {
  badge: UserBadge;
  previousTier: number;
  newTier: number;
  progressionRewards?: {
    multiplierIncrease: number;
    bonusFx?: Record<string, unknown>;
  };
};

export const BadgeProgressionService = {
  async updateProgress(
    db: KyselyDatabase,
    event: ProgressionEvent
  ): Promise<TierProgressionResult | null> {
    const activeSeason = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('is_active', '=', true)
      .where('start_date', '<=', sql`NOW()`)
      .where('end_date', '>=', sql`NOW()`)
      .orderBy('start_date', 'desc')
      .executeTakeFirst();

    if (!activeSeason) {
      return null;
    }

    // Get or create user badge
    let userBadge = await db
      .selectFrom('user_badges')
      .selectAll()
      .where('user_id', '=', event.userId)
      .where('series_id', '=', event.seriesId)
      .where('season_id', '=', activeSeason.id)
      .executeTakeFirst();

    if (!userBadge) {
      userBadge = await this.createInitialBadge(
        db,
        event.userId,
        event.seriesId,
        activeSeason.id
      );
    }

    // Update progress value
    const previousTier = userBadge.tier;
    const newProgressValue = userBadge.progress_value + event.incrementValue;

    // Get tier definitions to determine new tier
    const tierDefinitions = await db
      .selectFrom('badge_tier_definitions')
      .selectAll()
      .where('series_id', '=', event.seriesId)
      .where('season_id', '=', activeSeason.id)
      .where('threshold_type', '=', event.progressType)
      .orderBy('tier', 'asc')
      .execute();

    // Calculate new tier based on progress
    const newTier = this.calculateTier(newProgressValue, tierDefinitions);

    // Update badge with new progress and tier
    const updatedBadge = await db
      .updateTable('user_badges')
      .set({
        progress_value: newProgressValue,
        tier: newTier,
        last_activity_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', userBadge.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    // Track progression history
    await db
      .insertInto('badge_progression_history')
      .values({
        badge_id: userBadge.id,
        from_tier: previousTier,
        to_tier: newTier,
        progress_value: newProgressValue,
        event_type: event.progressType,
        event_metadata: event.metadata ? JSON.stringify(event.metadata) : null,
        created_at: sql`NOW()`,
      })
      .execute();

    // Get tier rewards if tier increased
    let progressionRewards;
    if (newTier > previousTier) {
      const newTierDef = tierDefinitions.find(t => t.tier === newTier);
      if (newTierDef) {
        progressionRewards = {
          multiplierIncrease: newTierDef.multiplier - 1.0,
          bonusFx: newTierDef.bonus_fx ? JSON.parse(newTierDef.bonus_fx) : undefined,
        };
      }
    }

    return {
      badge: updatedBadge,
      previousTier,
      newTier,
      progressionRewards,
    };
  },

  async createInitialBadge(
    db: KyselyDatabase,
    userId: UserId,
    seriesId: BadgeSeriesId,
    seasonId: BadgeSeason['id']
  ): Promise<UserBadge> {
    const badgeId = `BADGE_${Date.now()}_${Math.random().toString(36).substr(2, 9)}` as BadgeId;

    return await db
      .insertInto('user_badges')
      .values({
        id: badgeId,
        user_id: userId,
        series_id: seriesId,
        season_id: seasonId,
        tier: 1,
        progress_value: 0,
        is_decayed: false,
        obtained_at: sql`NOW()`,
        last_activity_at: sql`NOW()`,
        created_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  },

  calculateTier(progressValue: number, tierDefinitions: BadgeTierDefinition[]): number {
    let currentTier = 1;
    
    for (const tierDef of tierDefinitions) {
      if (progressValue >= tierDef.threshold_value) {
        currentTier = tierDef.tier;
      } else {
        break;
      }
    }
    
    return currentTier;
  },

  async getProgressToNextTier(
    db: KyselyDatabase,
    badgeId: BadgeId
  ): Promise<{
    currentProgress: number;
    nextTierThreshold: number | null;
    percentageComplete: number;
  } | null> {
    const badge = await db
      .selectFrom('user_badges')
      .selectAll()
      .where('id', '=', badgeId)
      .executeTakeFirst();

    if (!badge) {
      return null;
    }

    const tierDefinitions = await db
      .selectFrom('badge_tier_definitions')
      .selectAll()
      .where('series_id', '=', badge.series_id)
      .where('season_id', '=', badge.season_id)
      .orderBy('tier', 'asc')
      .execute();

    const currentTierDef = tierDefinitions.find(t => t.tier === badge.tier);
    const nextTierDef = tierDefinitions.find(t => t.tier === badge.tier + 1);

    if (!nextTierDef) {
      return {
        currentProgress: badge.progress_value,
        nextTierThreshold: null,
        percentageComplete: 100,
      };
    }

    const currentThreshold = currentTierDef?.threshold_value || 0;
    const progressInTier = badge.progress_value - currentThreshold;
    const tierRange = nextTierDef.threshold_value - currentThreshold;
    const percentageComplete = Math.min(100, (progressInTier / tierRange) * 100);

    return {
      currentProgress: badge.progress_value,
      nextTierThreshold: nextTierDef.threshold_value,
      percentageComplete: Math.round(percentageComplete),
    };
  },

  async bulkUpdateProgress(
    db: KyselyDatabase,
    events: ProgressionEvent[]
  ): Promise<TierProgressionResult[]> {
    const results: TierProgressionResult[] = [];

    await db.transaction().execute(async (trx) => {
      for (const event of events) {
        const result = await this.updateProgress(trx, event);
        if (result) {
          results.push(result);
        }
      }
    });

    return results;
  },

  async getLeaderboard(
    db: KyselyDatabase,
    seriesId: BadgeSeriesId,
    seasonId: BadgeSeason['id'],
    limit: number = 10
  ): Promise<Array<{
    userId: UserId;
    tier: number;
    progressValue: number;
    rank: number;
  }>> {
    const results = await db
      .selectFrom('user_badges')
      .select([
        'user_id as userId',
        'tier',
        'progress_value as progressValue',
        sql<number>`RANK() OVER (ORDER BY tier DESC, progress_value DESC)`.as('rank'),
      ])
      .where('series_id', '=', seriesId)
      .where('season_id', '=', seasonId)
      .where('is_decayed', '=', false)
      .orderBy('tier', 'desc')
      .orderBy('progress_value', 'desc')
      .limit(limit)
      .execute();

    return results;
  },
};