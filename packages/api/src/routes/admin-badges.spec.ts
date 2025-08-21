import { describe, expect, test, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { db } from '../db';
import { generateTestUser } from '../utils/test-helpers';
import type { BadgeSeriesId, BadgeSeason, UserId } from '../db/types';

describe('Admin Badge Routes', () => {
  let app: FastifyInstance;
  let adminToken: string;
  let adminUserId: UserId;
  let regularToken: string;
  let regularUserId: UserId;

  beforeEach(async () => {
    app = await buildApp({ logger: false });

    // Clean up database
    await db.deleteFrom('badge_decay_events').execute();
    await db.deleteFrom('badge_progression_history').execute();
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('badge_tier_definitions').execute();
    await db.deleteFrom('badge_series_definitions').execute();
    await db.deleteFrom('badge_series').execute();
    await db.deleteFrom('badge_seasons').execute();
    await db.deleteFrom('users').execute();

    // Create admin user
    const adminUser = await generateTestUser();
    adminUserId = adminUser.id;
    await db
      .updateTable('users')
      .set({ is_admin: true })
      .where('id', '=', adminUserId)
      .execute();

    const adminAuthResponse = await app.inject({
      method: 'POST',
      url: '/auth/phone',
      payload: { phone: adminUser.phone },
    });

    const adminOtpResponse = await app.inject({
      method: 'POST',
      url: '/auth/verify',
      payload: {
        phone: adminUser.phone,
        code: '000000', // Test OTP
      },
    });

    adminToken = JSON.parse(adminOtpResponse.body).token;

    // Create regular user
    const regularUser = await generateTestUser();
    regularUserId = regularUser.id;

    const regularAuthResponse = await app.inject({
      method: 'POST',
      url: '/auth/phone',
      payload: { phone: regularUser.phone },
    });

    const regularOtpResponse = await app.inject({
      method: 'POST',
      url: '/auth/verify',
      payload: {
        phone: regularUser.phone,
        code: '000000',
      },
    });

    regularToken = JSON.parse(regularOtpResponse.body).token;
  });

  describe('GET /admin/badges/overview', () => {
    test('requires admin access', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/admin/badges/overview',
        headers: {
          authorization: `Bearer ${regularToken}`,
        },
      });

      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).error).toBe('Admin access required');
    });

    test('returns badge system overview', async () => {
      // Setup test data
      await db.insertInto('badge_seasons').values({
        id: 'S2025Q1' as BadgeSeason['id'],
        name: 'Q1 2025',
        short_name: 'Q1',
        start_date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        is_active: true,
        decay_grace_period_days: 30,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      const response = await app.inject({
        method: 'GET',
        url: '/admin/badges/overview',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.seasons.active).toBeTruthy();
      expect(body.statistics).toBeDefined();
      expect(body.recentActivity).toBeDefined();
    });
  });

  describe('POST /admin/badges/seasons', () => {
    test('creates new season', async () => {
      const seasonData = {
        id: 'S2025Q2',
        name: 'Q2 2025',
        shortName: 'Q2',
        startDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
        decayGracePeriodDays: 30,
      };

      const response = await app.inject({
        method: 'POST',
        url: '/admin/badges/seasons',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: seasonData,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(seasonData.id);
      expect(body.is_active).toBe(true);
    });
  });

  describe('POST /admin/badges/series', () => {
    test('creates new badge series', async () => {
      // First create a season
      await db.insertInto('badge_seasons').values({
        id: 'S2025Q1' as BadgeSeason['id'],
        name: 'Q1 2025',
        short_name: 'Q1',
        start_date: new Date(),
        end_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        is_active: true,
        decay_grace_period_days: 30,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      const seriesData = {
        id: 'SERIES_TEST',
        slug: 'test-badge',
        name: 'Test Badge',
        description: 'A test badge',
        isMystery: false,
        iconUrl: '/badges/test.png',
        fxConfig: {
          glow: true,
          sparkle: false,
        },
        seasonDefinition: {
          seasonId: 'S2025Q1',
          rarity: 'rare',
          maxSupply: 100,
          allocationMethod: 'fixed',
        },
      };

      const response = await app.inject({
        method: 'POST',
        url: '/admin/badges/series',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: seriesData,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).success).toBe(true);

      // Verify series was created
      const series = await db
        .selectFrom('badge_series')
        .selectAll()
        .where('id', '=', seriesData.id)
        .executeTakeFirst();

      expect(series).toBeDefined();
      expect(series?.slug).toBe(seriesData.slug);
    });
  });

  describe('POST /admin/badges/grant', () => {
    test('grants badge to user', async () => {
      // Setup season and series
      const seasonId = 'S2025Q1' as BadgeSeason['id'];
      const seriesId = 'SERIES_001' as BadgeSeriesId;

      await db.insertInto('badge_seasons').values({
        id: seasonId,
        name: 'Q1 2025',
        short_name: 'Q1',
        start_date: new Date(),
        end_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        is_active: true,
        decay_grace_period_days: 30,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      await db.insertInto('badge_series').values({
        id: seriesId,
        slug: 'granted-badge',
        name: 'Granted Badge',
        description: 'Admin granted',
        is_mystery: false,
        icon_url: '/badges/granted.png',
        animated_icon_url: null,
        fx_config: null,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      await db.insertInto('badge_series_definitions').values({
        series_id: seriesId,
        season_id: seasonId,
        rarity: 'epic' as const,
        max_supply: 10,
        allocation_method: 'fixed' as const,
        seasonal_theme: null,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      await db.insertInto('badge_tier_definitions').values({
        series_id: seriesId,
        season_id: seasonId,
        tier: 1,
        threshold_value: 0,
        threshold_type: 'admin_grant' as const,
        multiplier: 1.0,
        bonus_fx: null,
        created_at: new Date(),
        updated_at: new Date(),
      }).execute();

      const response = await app.inject({
        method: 'POST',
        url: '/admin/badges/grant',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: {
          userId: regularUserId,
          seriesId: seriesId,
          tier: 3,
          progressValue: 100,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.badge.user_id).toBe(regularUserId);
      expect(body.badge.series_id).toBe(seriesId);
    });
  });

  describe('GET /admin/badges/users/:userId', () => {
    test('returns user badge details', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/admin/badges/users/${regularUserId}`,
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.badges).toBeDefined();
      expect(body.boosterInventory).toBeDefined();
      expect(body.hasDecayProtection).toBeDefined();
    });
  });

  describe('POST /admin/badges/decay/process', () => {
    test('processes decay in dry run mode', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/admin/badges/decay/process',
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
        payload: {
          dryRun: true,
          protectionLevel: 'partial',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.processedCount).toBeDefined();
      expect(body.decayedCount).toBeDefined();
    });
  });
});