import { FastifyPluginAsync } from 'fastify';
import { ShareService } from '../services/share.service';
import { ReferralService } from '../services/referral.service';
import { AnalyticsService } from '../services/analytics.service';
import type { SharePlatform, ShareType } from '../db/types';

const shareService = new ShareService();
const referralService = new ReferralService();
const analyticsService = new AnalyticsService();

interface ShareRequest {
  platform: SharePlatform;
  shareType: ShareType;
  metadata?: Record<string, any>;
}

interface ShareResponse {
  shareId: string;
  linkId: string;
  profileUrl: string;
  webFallbackUrl: string;
  content: {
    title: string;
    description: string;
    hashtags: string[];
    imageUrl?: string;
    sticker?: Record<string, any>;
  };
}

interface ShareStatsResponse {
  totalShares: number;
  sharesByPlatform: Record<string, number>;
  recentShares: Array<{
    platform: SharePlatform;
    shareType: ShareType;
    sharedAt: string;
  }>;
}

interface ReferralStatsResponse {
  totalReferrals: number;
  completedReferrals: number;
  peppersEarned: number;
  monthlyStats: {
    referralsThisMonth: number;
    peppersThisMonth: number;
    remainingThisMonth: number;
  };
  referralCode: string;
}

interface TrackInstallRequest {
  referralCode?: string;
  shareLinkId?: string;
  deviceFingerprint?: string;
  platform: 'ios' | 'android';
}

const shareRoutes: FastifyPluginAsync = async (fastify) => {
  // Create share event (AC1: Share sheet pre-loads OG image thumbnail + deep link)
  fastify.post<{ Body: ShareRequest; Reply: ShareResponse }>(
    '/share',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { platform, shareType, metadata } = request.body;

      // Create share event
      const shareResult = await shareService.createShareEvent({
        userId,
        platform,
        shareType,
        metadata,
      });

      // Get platform-specific content
      const content = await shareService.getShareContent(userId, platform);

      // AC4: Each share event logs to analytics
      await analyticsService.trackEvent({
        userId,
        eventName: 'share_click',
        properties: {
          platform,
          shareType,
          linkId: shareResult.linkId,
        },
        platform: 'web', // Will be overridden by mobile apps
      });

      return reply.send({
        ...shareResult,
        content,
      });
    },
  );

  // Get share stats for user
  fastify.get<{ Reply: ShareStatsResponse }>(
    '/stats',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const stats = await shareService.getUserShareStats(userId);

      return reply.send({
        ...stats,
        recentShares: stats.recentShares.map((share) => ({
          ...share,
          sharedAt: share.sharedAt.toISOString(),
        })),
      });
    },
  );

  // Get referral stats (US-032)
  fastify.get<{ Reply: ReferralStatsResponse }>(
    '/referral/stats',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const stats = await referralService.getUserReferralStats(userId);

      // Get user's referral code
      const user = await fastify.db
        .selectFrom('users')
        .select('referral_code')
        .where('id', '=', userId)
        .executeTakeFirst();

      let referralCode = user?.referral_code;
      if (!referralCode) {
        // Generate one if it doesn't exist
        referralCode = await referralService.generateReferralCode(userId);
      }

      return reply.send({
        ...stats,
        referralCode,
      });
    },
  );

  // Track app install from share (US-032 & US-033)
  fastify.post<{ Body: TrackInstallRequest }>('/track-install', async (request, reply) => {
    const { referralCode, shareLinkId, deviceFingerprint, platform } = request.body;

    // Track analytics event
    await analyticsService.trackEvent({
      eventName: 'install_from_share',
      properties: {
        referralCode,
        shareLinkId,
        platform,
      },
      deviceId: deviceFingerprint,
      platform,
    });

    // Process share conversion if link ID provided
    let referrerInfo = {};
    if (shareLinkId) {
      referrerInfo = await shareService.trackShareConversion(shareLinkId, deviceFingerprint);
    }

    return reply.send({
      success: true,
      referralCode: referrerInfo.referralCode || referralCode,
    });
  });

  // Process referral during registration (US-032)
  fastify.post<{ Body: { referralCode: string; deviceFingerprint?: string } }>(
    '/referral/process',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { referralCode, deviceFingerprint } = request.body;

      const result = await referralService.processReferral({
        refereeId: userId,
        referralCode,
        deviceFingerprint,
        ipAddress: request.ip,
      });

      if (!result.isValid) {
        return reply.code(400).send({ error: result.error });
      }

      return reply.send({
        success: true,
        referrerId: result.referrerId,
        message: 'Referral recorded. Complete your profile to earn peppers!',
      });
    },
  );

  // Complete referral after onboarding (called automatically by profile service)
  fastify.post(
    '/referral/complete',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const completed = await referralService.completeReferral(userId);

      if (completed) {
        // Track analytics
        await analyticsService.trackEvent({
          userId,
          eventName: 'referral_bonus_award',
          properties: {
            peppers: 3,
          },
        });
      }

      return reply.send({ completed });
    },
  );

  // Analytics endpoints (US-033)
  fastify.get(
    '/analytics/share',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      const { startDate, endDate } = request.query as {
        startDate?: string;
        endDate?: string;
      };

      const start = startDate
        ? new Date(startDate)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();

      const analytics = await analyticsService.getShareAnalytics({ start, end });
      return reply.send(analytics);
    },
  );

  fastify.get(
    '/analytics/subscription',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      const { startDate, endDate } = request.query as {
        startDate?: string;
        endDate?: string;
      };

      const start = startDate
        ? new Date(startDate)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();

      const analytics = await analyticsService.getSubscriptionAnalytics({ start, end });
      return reply.send(analytics);
    },
  );

  // AC3: Dashboard shows metrics
  fastify.get(
    '/analytics/daily',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      const { date } = request.query as { date?: string };
      const targetDate = date ? new Date(date) : new Date();

      const metrics = await analyticsService.getDailyMetrics(targetDate);
      return reply.send(metrics);
    },
  );
};

export default shareRoutes;
