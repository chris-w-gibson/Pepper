import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type {
  BadgeSeason,
  BadgeSeriesId,
  BadgeSeriesDefinition,
  UserId,
} from '../db/types';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type SeasonTransitionResult = {
  previousSeason: BadgeSeason;
  newSeason: BadgeSeason;
  migratedBadges: number;
  decayedBadges: number;
  newBadgesAvailable: number;
};

export type SeasonalTheme = {
  primaryColor: string;
  secondaryColor: string;
  specialEffects?: string[];
  themeElements?: string[];
};

export type SeasonStatistics = {
  season: BadgeSeason;
  totalBadgesEarned: number;
  uniqueEarners: number;
  mostPopularBadge: {
    seriesId: BadgeSeriesId;
    name: string;
    earnCount: number;
  } | null;
  rarityDistribution: Record<BadgeSeriesDefinition['rarity'], number>;
};

export const SeasonalBadgeService = {
  async createNewSeason(
    db: KyselyDatabase,
    seasonData: {
      id: string;
      name: string;
      shortName: string;
      startDate: Date;
      endDate: Date;
      decayGracePeriodDays: number;
    }
  ): Promise<BadgeSeason> {
    // Deactivate current seasons
    await db
      .updateTable('badge_seasons')
      .set({ is_active: false, updated_at: sql`NOW()` })
      .where('is_active', '=', true)
      .execute();

    // Create new season
    const newSeason = await db
      .insertInto('badge_seasons')
      .values({
        id: seasonData.id as BadgeSeason['id'],
        name: seasonData.name,
        short_name: seasonData.shortName,
        start_date: seasonData.startDate,
        end_date: seasonData.endDate,
        is_active: true,
        decay_grace_period_days: seasonData.decayGracePeriodDays,
        created_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return newSeason;
  },

  async transitionToNewSeason(
    db: KyselyDatabase,
    newSeasonId: BadgeSeason['id']
  ): Promise<SeasonTransitionResult> {
    return await db.transaction().execute(async (trx) => {
      // Get current active season
      const previousSeason = await trx
        .selectFrom('badge_seasons')
        .selectAll()
        .where('is_active', '=', true)
        .where('id', '!=', newSeasonId)
        .executeTakeFirst();

      if (!previousSeason) {
        throw new Error('No active season to transition from');
      }

      // Get new season
      const newSeason = await trx
        .selectFrom('badge_seasons')
        .selectAll()
        .where('id', '=', newSeasonId)
        .executeTakeFirstOrThrow();

      // Mark badges from previous season for decay check
      const decayDate = new Date(
        previousSeason.end_date.getTime() + 
        (previousSeason.decay_grace_period_days * 24 * 60 * 60 * 1000)
      );

      const decayedBadgesResult = await trx
        .updateTable('user_badges')
        .set({
          is_decayed: true,
          updated_at: sql`NOW()`,
        })
        .where('season_id', '=', previousSeason.id)
        .where('last_activity_at', '<', decayDate)
        .execute();

      // Count migrated badges (those that didn't decay)
      const migratedBadgesResult = await trx
        .selectFrom('user_badges')
        .select(trx.fn.count('id').as('count'))
        .where('season_id', '=', previousSeason.id)
        .where('is_decayed', '=', false)
        .executeTakeFirst();

      // Activate new season
      await trx
        .updateTable('badge_seasons')
        .set({ is_active: false, updated_at: sql`NOW()` })
        .where('id', '=', previousSeason.id)
        .execute();

      await trx
        .updateTable('badge_seasons')
        .set({ is_active: true, updated_at: sql`NOW()` })
        .where('id', '=', newSeasonId)
        .execute();

      // Count new badges available
      const newBadgesResult = await trx
        .selectFrom('badge_series_definitions')
        .select(trx.fn.count('series_id').as('count'))
        .where('season_id', '=', newSeasonId)
        .executeTakeFirst();

      return {
        previousSeason,
        newSeason,
        migratedBadges: Number(migratedBadgesResult?.count || 0),
        decayedBadges: Number(decayedBadgesResult.numUpdatedRows),
        newBadgesAvailable: Number(newBadgesResult?.count || 0),
      };
    });
  },

  async applySeasonalTheme(
    db: KyselyDatabase,
    seasonId: BadgeSeason['id'],
    seriesId: BadgeSeriesId,
    theme: SeasonalTheme
  ): Promise<void> {
    await db
      .updateTable('badge_series_definitions')
      .set({
        seasonal_theme: JSON.stringify(theme),
        updated_at: sql`NOW()`,
      })
      .where('season_id', '=', seasonId)
      .where('series_id', '=', seriesId)
      .execute();
  },

  async getSeasonStatistics(
    db: KyselyDatabase,
    seasonId: BadgeSeason['id']
  ): Promise<SeasonStatistics> {
    const season = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('id', '=', seasonId)
      .executeTakeFirstOrThrow();

    // Total badges earned
    const totalBadgesResult = await db
      .selectFrom('user_badges')
      .select(db.fn.count('id').as('count'))
      .where('season_id', '=', seasonId)
      .executeTakeFirst();

    // Unique earners
    const uniqueEarnersResult = await db
      .selectFrom('user_badges')
      .select(db.fn.countAll<number>().distinct().as('count'))
      .select('user_id')
      .where('season_id', '=', seasonId)
      .groupBy('user_id')
      .execute();

    // Most popular badge
    const popularBadgeResult = await db
      .selectFrom('user_badges as ub')
      .innerJoin('badge_series as bs', 'ub.series_id', 'bs.id')
      .select([
        'ub.series_id',
        'bs.name',
        db.fn.count('ub.id').as('earn_count'),
      ])
      .where('ub.season_id', '=', seasonId)
      .groupBy(['ub.series_id', 'bs.name'])
      .orderBy('earn_count', 'desc')
      .limit(1)
      .executeTakeFirst();

    // Rarity distribution
    const rarityDistResult = await db
      .selectFrom('user_badges as ub')
      .innerJoin('badge_series_definitions as bsd', (join) =>
        join
          .onRef('ub.series_id', '=', 'bsd.series_id')
          .onRef('ub.season_id', '=', 'bsd.season_id')
      )
      .select([
        'bsd.rarity',
        db.fn.count('ub.id').as('count'),
      ])
      .where('ub.season_id', '=', seasonId)
      .groupBy('bsd.rarity')
      .execute();

    const rarityDistribution: Record<BadgeSeriesDefinition['rarity'], number> = {
      common: 0,
      uncommon: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    };

    for (const row of rarityDistResult) {
      rarityDistribution[row.rarity] = Number(row.count);
    }

    return {
      season,
      totalBadgesEarned: Number(totalBadgesResult?.count || 0),
      uniqueEarners: uniqueEarnersResult.length,
      mostPopularBadge: popularBadgeResult
        ? {
            seriesId: popularBadgeResult.series_id,
            name: popularBadgeResult.name,
            earnCount: Number(popularBadgeResult.earn_count),
          }
        : null,
      rarityDistribution,
    };
  },

  async getUserSeasonProgress(
    db: KyselyDatabase,
    userId: UserId,
    seasonId: BadgeSeason['id']
  ): Promise<{
    badgesEarned: number;
    totalProgress: number;
    topTierAchieved: number;
    daysUntilSeasonEnd: number;
    seasonCompletion: number;
  }> {
    const season = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('id', '=', seasonId)
      .executeTakeFirstOrThrow();

    const userBadges = await db
      .selectFrom('user_badges')
      .select([
        db.fn.count('id').as('badge_count'),
        db.fn.sum('progress_value').as('total_progress'),
        db.fn.max('tier').as('max_tier'),
      ])
      .where('user_id', '=', userId)
      .where('season_id', '=', seasonId)
      .where('is_decayed', '=', false)
      .executeTakeFirst();

    const totalPossibleBadges = await db
      .selectFrom('badge_series_definitions')
      .select(db.fn.count('series_id').as('count'))
      .where('season_id', '=', seasonId)
      .executeTakeFirst();

    const daysUntilEnd = Math.max(
      0,
      Math.ceil((season.end_date.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
    );

    const badgesEarned = Number(userBadges?.badge_count || 0);
    const totalPossible = Number(totalPossibleBadges?.count || 0);
    const seasonCompletion = totalPossible > 0 
      ? Math.round((badgesEarned / totalPossible) * 100)
      : 0;

    return {
      badgesEarned,
      totalProgress: Number(userBadges?.total_progress || 0),
      topTierAchieved: Number(userBadges?.max_tier || 0),
      daysUntilSeasonEnd: daysUntilEnd,
      seasonCompletion,
    };
  },

  async getSeasonalLeaderboard(
    db: KyselyDatabase,
    seasonId: BadgeSeason['id'],
    limit: number = 100
  ): Promise<Array<{
    userId: UserId;
    rank: number;
    badgeCount: number;
    totalProgress: number;
    avgTier: number;
  }>> {
    return await db
      .selectFrom('user_badges')
      .select([
        'user_id as userId',
        sql<number>`RANK() OVER (ORDER BY COUNT(id) DESC, SUM(progress_value) DESC)`.as('rank'),
        db.fn.count('id').as('badgeCount'),
        db.fn.sum('progress_value').as('totalProgress'),
        db.fn.avg('tier').as('avgTier'),
      ])
      .where('season_id', '=', seasonId)
      .where('is_decayed', '=', false)
      .groupBy('user_id')
      .orderBy('badgeCount', 'desc')
      .orderBy('totalProgress', 'desc')
      .limit(limit)
      .execute() as Array<{
        userId: UserId;
        rank: number;
        badgeCount: number;
        totalProgress: number;
        avgTier: number;
      }>;
  },

  async scheduleSeasonTransition(
    db: KyselyDatabase,
    currentSeasonId: BadgeSeason['id'],
    nextSeasonData: {
      id: string;
      name: string;
      shortName: string;
      startDate: Date;
      endDate: Date;
      decayGracePeriodDays: number;
    }
  ): Promise<void> {
    const currentSeason = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('id', '=', currentSeasonId)
      .executeTakeFirstOrThrow();

    // Validate transition timing
    if (nextSeasonData.startDate <= currentSeason.end_date) {
      throw new Error('Next season cannot start before current season ends');
    }

    // Create the next season (inactive)
    await db
      .insertInto('badge_seasons')
      .values({
        id: nextSeasonData.id as BadgeSeason['id'],
        name: nextSeasonData.name,
        short_name: nextSeasonData.shortName,
        start_date: nextSeasonData.startDate,
        end_date: nextSeasonData.endDate,
        is_active: false,
        decay_grace_period_days: nextSeasonData.decayGracePeriodDays,
        created_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .execute();

    // Record scheduled transition
    await db
      .insertInto('season_transitions')
      .values({
        from_season_id: currentSeasonId,
        to_season_id: nextSeasonData.id as BadgeSeason['id'],
        scheduled_at: nextSeasonData.startDate,
        status: 'scheduled',
        created_at: sql`NOW()`,
      })
      .execute();
  },
};