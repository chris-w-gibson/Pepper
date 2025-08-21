import { FastifyPluginAsync } from 'fastify';
import { ConversationStreakService } from '../services/conversation-streak.service';
import type { UserId } from '@pepper/shared';

const conversationStreakService = new ConversationStreakService();

interface StreakResponse {
  matchId: string;
  currentStreak: number;
  longestStreak: number;
  lastMessageAt: string;
  streakStartedAt: string;
  isActive: boolean;
  hoursUntilBreak?: number;
}

interface UserStreaksResponse {
  activeStreaks: StreakResponse[];
  totalActiveStreaks: number;
  longestCurrentStreak: number;
}

interface StreakStatsResponse {
  totalActiveStreaks: number;
  averageStreakLength: number;
  longestCurrentStreak: number;
  milestonesReached: {
    sevenDay: number;
    fourteenDay: number;
    thirtyDay: number;
  };
}

const conversationStreakRoutes: FastifyPluginAsync = async (fastify) => {
  // Get streak for a specific match (US-011 AC3: Fire emoji with day count in chat header)
  fastify.get<{
    Params: { matchId: string };
    Reply: StreakResponse;
  }>(
    '/match/:matchId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const { matchId } = request.params;
      const userId = request.user.id;

      // Verify user is part of this match
      const match = await fastify.db
        .selectFrom('matches')
        .select(['user_a_id', 'user_b_id'])
        .where('id', '=', matchId)
        .executeTakeFirst();

      if (!match || (match.user_a_id !== userId && match.user_b_id !== userId)) {
        throw fastify.httpErrors.forbidden('Not your match');
      }

      const streak = await conversationStreakService.getStreak(matchId);

      if (!streak) {
        throw fastify.httpErrors.notFound('Streak not found');
      }

      // Calculate hours until break
      let hoursUntilBreak: number | undefined;
      if (streak.isActive) {
        const hoursSince = (Date.now() - streak.lastMessageAt.getTime()) / (1000 * 60 * 60);
        hoursUntilBreak = Math.max(0, 24 - hoursSince);
      }

      return reply.send({
        matchId: streak.matchId,
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        lastMessageAt: streak.lastMessageAt.toISOString(),
        streakStartedAt: streak.streakStartedAt.toISOString(),
        isActive: streak.isActive,
        hoursUntilBreak,
      });
    },
  );

  // Get all active streaks for current user
  fastify.get<{ Reply: UserStreaksResponse }>(
    '/my-streaks',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const streaks = await conversationStreakService.getUserStreaks(userId);

      const activeStreaks = streaks
        .filter((s) => s.isActive)
        .map((streak) => {
          const hoursSince = (Date.now() - streak.lastMessageAt.getTime()) / (1000 * 60 * 60);
          const hoursUntilBreak = Math.max(0, 24 - hoursSince);

          return {
            matchId: streak.matchId,
            currentStreak: streak.currentStreak,
            longestStreak: streak.longestStreak,
            lastMessageAt: streak.lastMessageAt.toISOString(),
            streakStartedAt: streak.streakStartedAt.toISOString(),
            isActive: streak.isActive,
            hoursUntilBreak,
          };
        });

      const longestCurrentStreak = activeStreaks.reduce(
        (max, streak) => Math.max(max, streak.currentStreak),
        0,
      );

      return reply.send({
        activeStreaks,
        totalActiveStreaks: activeStreaks.length,
        longestCurrentStreak,
      });
    },
  );

  // Update streak after sending a message (called internally by message service)
  fastify.post<{
    Body: { matchId: string; senderId: string };
    Reply: {
      previousStreak: number;
      newStreak: number;
      milestone?: 7 | 14 | 30;
      badgeAwarded?: string;
    };
  }>(
    '/update',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const { matchId, senderId } = request.body;

      // Verify sender is authenticated user
      if (senderId !== request.user.id) {
        throw fastify.httpErrors.forbidden('Forbidden');
      }

      const update = await conversationStreakService.updateStreak(matchId, senderId as UserId);

      return reply.send(update);
    },
  );

  // Admin: Get global streak statistics
  fastify.get<{ Reply: StreakStatsResponse }>(
    '/stats',
    {
      onRequest: [fastify.authenticate, fastify.requireAdmin],
    },
    async (request, reply) => {
      const stats = await conversationStreakService.getStreakStats();

      return reply.send(stats);
    },
  );

  // Admin: Check and send streak warnings (usually called by cron job)
  fastify.post(
    '/check-warnings',
    {
      onRequest: [fastify.authenticate, fastify.requireAdmin],
    },
    async (request, reply) => {
      await conversationStreakService.checkStreaksForNotifications();

      return reply.send({
        success: true,
        message: 'Streak warnings checked',
      });
    },
  );
};

export default conversationStreakRoutes;
