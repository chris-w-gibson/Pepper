import { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';
import { db } from '../db';
import { SeasonalBadgeService } from '../services/seasonal-badge.service';
import { BadgeDecayService } from '../services/badge-decay.service';
import { MysteryBoosterService } from '../services/mystery-booster.service';
import type { BadgeSeriesId, BadgeSeason, UserId } from '../db/types';

const adminBadgesRoutes: FastifyPluginAsync = async (fastify) => {
  // Admin authentication check
  fastify.addHook('onRequest', async (request, reply) => {
    try {
      await request.jwtVerify();
      const user = await db
        .selectFrom('users')
        .select('is_admin')
        .where('id', '=', request.user.userId)
        .executeTakeFirst();

      if (!user?.is_admin) {
        return reply.code(403).send({ error: 'Admin access required' });
      }
    } catch (err) {
      return reply.code(401).send({ error: 'Authentication required' });
    }
  });

  // Get badge system overview
  fastify.get('/admin/badges/overview', {
    schema: {
      response: {
        200: Type.Object({
          seasons: Type.Object({
            active: Type.Any(),
            upcoming: Type.Array(Type.Any()),
            past: Type.Array(Type.Any()),
          }),
          statistics: Type.Object({
            totalBadgesIssued: Type.Number(),
            uniqueEarners: Type.Number(),
            averageBadgesPerUser: Type.Number(),
            decayRate: Type.Number(),
          }),
          recentActivity: Type.Array(Type.Any()),
        }),
      },
    },
  }, async () => {
    const activeSeason = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('is_active', '=', true)
      .executeTakeFirst();

    const upcomingSeasons = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('start_date', '>', new Date())
      .orderBy('start_date', 'asc')
      .execute();

    const pastSeasons = await db
      .selectFrom('badge_seasons')
      .selectAll()
      .where('end_date', '<', new Date())
      .where('is_active', '=', false)
      .orderBy('end_date', 'desc')
      .limit(5)
      .execute();

    const stats = await db
      .selectFrom('user_badges')
      .select([
        db.fn.count('id').as('total'),
        db.fn.countAll<number>().distinct().as('unique_earners'),
      ])
      .executeTakeFirst();

    const decayStats = await db
      .selectFrom('user_badges')
      .select([
        db.fn.count('id').filter(w => w('is_decayed', '=', true)).as('decayed'),
        db.fn.count('id').as('total'),
      ])
      .executeTakeFirst();

    const recentActivity = await db
      .selectFrom('badge_progression_history as bph')
      .innerJoin('user_badges as ub', 'bph.badge_id', 'ub.id')
      .innerJoin('users as u', 'ub.user_id', 'u.id')
      .innerJoin('badge_series as bs', 'ub.series_id', 'bs.id')
      .select([
        'u.username',
        'bs.name as badge_name',
        'bph.from_tier',
        'bph.to_tier',
        'bph.created_at',
      ])
      .orderBy('bph.created_at', 'desc')
      .limit(10)
      .execute();

    const totalBadges = Number(stats?.total || 0);
    const uniqueEarners = Number(stats?.unique_earners || 0);
    const decayedCount = Number(decayStats?.decayed || 0);

    return {
      seasons: {
        active: activeSeason,
        upcoming: upcomingSeasons,
        past: pastSeasons,
      },
      statistics: {
        totalBadgesIssued: totalBadges,
        uniqueEarners,
        averageBadgesPerUser: uniqueEarners > 0 ? totalBadges / uniqueEarners : 0,
        decayRate: totalBadges > 0 ? (decayedCount / totalBadges) * 100 : 0,
      },
      recentActivity,
    };
  });

  // Create new season
  fastify.post('/admin/badges/seasons', {
    schema: {
      body: Type.Object({
        id: Type.String(),
        name: Type.String(),
        shortName: Type.String(),
        startDate: Type.String({ format: 'date-time' }),
        endDate: Type.String({ format: 'date-time' }),
        decayGracePeriodDays: Type.Number({ minimum: 0 }),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const season = await SeasonalBadgeService.createNewSeason(db, {
      id: request.body.id,
      name: request.body.name,
      shortName: request.body.shortName,
      startDate: new Date(request.body.startDate),
      endDate: new Date(request.body.endDate),
      decayGracePeriodDays: request.body.decayGracePeriodDays,
    });

    return season;
  });

  // Transition to new season
  fastify.post('/admin/badges/seasons/:seasonId/activate', {
    schema: {
      params: Type.Object({
        seasonId: Type.String(),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const result = await SeasonalBadgeService.transitionToNewSeason(
      db,
      request.params.seasonId as BadgeSeason['id']
    );

    return result;
  });

  // Create badge series
  fastify.post('/admin/badges/series', {
    schema: {
      body: Type.Object({
        id: Type.String(),
        slug: Type.String(),
        name: Type.String(),
        description: Type.String(),
        isMystery: Type.Boolean(),
        iconUrl: Type.String(),
        animatedIconUrl: Type.Optional(Type.String()),
        fxConfig: Type.Optional(Type.Object({
          glow: Type.Optional(Type.Boolean()),
          sparkle: Type.Optional(Type.Boolean()),
        })),
        seasonDefinition: Type.Object({
          seasonId: Type.String(),
          rarity: Type.Union([
            Type.Literal('common'),
            Type.Literal('uncommon'),
            Type.Literal('rare'),
            Type.Literal('epic'),
            Type.Literal('legendary'),
          ]),
          maxSupply: Type.Number({ minimum: 1 }),
          allocationMethod: Type.Union([
            Type.Literal('fixed'),
            Type.Literal('dynamic'),
            Type.Literal('booster'),
            Type.Literal('mixed'),
          ]),
        }),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const { seasonDefinition, ...seriesData } = request.body;

    await db.transaction().execute(async (trx) => {
      // Create badge series
      await trx
        .insertInto('badge_series')
        .values({
          id: seriesData.id as BadgeSeriesId,
          slug: seriesData.slug,
          name: seriesData.name,
          description: seriesData.description,
          is_mystery: seriesData.isMystery,
          icon_url: seriesData.iconUrl,
          animated_icon_url: seriesData.animatedIconUrl || null,
          fx_config: seriesData.fxConfig ? JSON.stringify(seriesData.fxConfig) : null,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();

      // Create season definition
      await trx
        .insertInto('badge_series_definitions')
        .values({
          series_id: seriesData.id as BadgeSeriesId,
          season_id: seasonDefinition.seasonId as BadgeSeason['id'],
          rarity: seasonDefinition.rarity,
          max_supply: seasonDefinition.maxSupply,
          allocation_method: seasonDefinition.allocationMethod,
          seasonal_theme: null,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();
    });

    return { success: true };
  });

  // Grant badge to user
  fastify.post('/admin/badges/grant', {
    schema: {
      body: Type.Object({
        userId: Type.String(),
        seriesId: Type.String(),
        tier: Type.Number({ minimum: 1, maximum: 3 }),
        progressValue: Type.Number({ minimum: 0 }),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const { BadgeProgressionService } = await import('../services/badge-progression.service');

    const result = await BadgeProgressionService.updateProgress(db, {
      userId: request.body.userId as UserId,
      seriesId: request.body.seriesId as BadgeSeriesId,
      progressType: 'admin_grant',
      incrementValue: request.body.progressValue,
      metadata: {
        grantedBy: request.user.userId,
        tier: request.body.tier,
      },
    });

    if (result && result.newTier < request.body.tier) {
      // Update to requested tier
      await db
        .updateTable('user_badges')
        .set({ tier: request.body.tier })
        .where('id', '=', result.badge.id)
        .execute();
    }

    return result;
  });

  // Process decay manually
  fastify.post('/admin/badges/decay/process', {
    schema: {
      body: Type.Object({
        seasonId: Type.Optional(Type.String()),
        dryRun: Type.Boolean({ default: true }),
        protectionLevel: Type.Union([
          Type.Literal('none'),
          Type.Literal('partial'),
          Type.Literal('full'),
        ]),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const result = await BadgeDecayService.processDecay(db, {
      seasonId: request.body.seasonId as BadgeSeason['id'] | undefined,
      dryRun: request.body.dryRun,
      protectionLevel: request.body.protectionLevel,
    });

    return result;
  });

  // Grant booster packs
  fastify.post('/admin/badges/boosters/grant', {
    schema: {
      body: Type.Object({
        userId: Type.String(),
        packTier: Type.Union([
          Type.Literal('bronze'),
          Type.Literal('silver'),
          Type.Literal('gold'),
          Type.Literal('platinum'),
        ]),
        quantity: Type.Number({ minimum: 1 }),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    await MysteryBoosterService.grantBoosterPack(
      db,
      request.body.userId as UserId,
      request.body.packTier,
      request.body.quantity
    );

    return { success: true };
  });

  // Get season statistics
  fastify.get('/admin/badges/seasons/:seasonId/stats', {
    schema: {
      params: Type.Object({
        seasonId: Type.String(),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const stats = await SeasonalBadgeService.getSeasonStatistics(
      db,
      request.params.seasonId as BadgeSeason['id']
    );

    const decayStats = await BadgeDecayService.getDecayStatistics(
      db,
      request.params.seasonId as BadgeSeason['id']
    );

    return {
      ...stats,
      decay: decayStats,
    };
  });

  // Get user badge details
  fastify.get('/admin/badges/users/:userId', {
    schema: {
      params: Type.Object({
        userId: Type.String(),
      }),
      response: {
        200: Type.Any(),
      },
    },
  }, async () => {
    const badges = await db
      .selectFrom('user_badges as ub')
      .innerJoin('badge_series as bs', 'ub.series_id', 'bs.id')
      .innerJoin('badge_series_definitions as bsd', (join) =>
        join
          .onRef('ub.series_id', '=', 'bsd.series_id')
          .onRef('ub.season_id', '=', 'bsd.season_id')
      )
      .innerJoin('badge_seasons as bsn', 'ub.season_id', 'bsn.id')
      .selectAll('ub')
      .select([
        'bs.name as series_name',
        'bs.slug as series_slug',
        'bsd.rarity',
        'bsn.name as season_name',
      ])
      .where('ub.user_id', '=', request.params.userId)
      .orderBy('ub.obtained_at', 'desc')
      .execute();

    const inventory = await MysteryBoosterService.getUserBoosterInventory(
      db,
      request.params.userId as UserId
    );

    const protectionStatus = await BadgeDecayService.hasDecayProtection(
      db,
      request.params.userId as UserId
    );

    return {
      badges,
      boosterInventory: inventory,
      hasDecayProtection: protectionStatus,
    };
  });
};

export default adminBadgesRoutes;