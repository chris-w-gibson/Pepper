import { FastifyPluginAsync } from 'fastify';
import { StreakService } from '../services/streak.service';
import type { MatchId } from '@pepper/shared';

const streakService = new StreakService();

interface GetStreakResponse {
  matchId: MatchId;
  conversationId: string;
  streakCount: number;
  lastMessageAt: string;
  isActive: boolean;
  hoursUntilBreak?: number;
  participants: Array<{
    userId: string;
    username: string;
    lastMessageAt?: string;
    needsToMessage: boolean;
  }>;
  milestones: {
    reached: number[];
    next?: number;
    progress?: number; // percentage to next milestone
  };
  displayInfo: {
    emoji: string;
    label: string;
    color: string;
  };
}

interface GetUserStreaksResponse {
  activeStreaks: Array<{
    matchId: MatchId;
    partnerUsername: string;
    streakCount: number;
    hoursUntilBreak: number;
    emoji: string;
  }>;
  stats: {
    activeStreaks: number;
    longestCurrentStreak: number;
    totalStreaks: number;
    brokenStreaks: number;
    averageStreakLength: number;
  };
}

interface GetStreakHistoryResponse {
  history: Array<{
    date: string;
    streakChanges: Array<{
      matchId: MatchId;
      partnerUsername: string;
      oldStreak: number;
      newStreak: number;
      event: 'increment' | 'break' | 'start';
    }>;
  }>;
}

const streakRoutes: FastifyPluginAsync = async (fastify) => {
  // Get streak info for a specific match (AC3: Fire emoji with day count)
  fastify.get<{ Params: { matchId: string }; Reply: GetStreakResponse }>(
    '/match/:matchId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { matchId } = request.params;

      // Verify user is part of this match
      const match = await fastify.db
        .selectFrom('matches')
        .select(['user_a_id', 'user_b_id'])
        .where('id', '=', matchId)
        .executeTakeFirst();

      if (!match || (match.user_a_id !== userId && match.user_b_id !== userId)) {
        return reply.code(403).send({ error: 'Not your match' });
      }

      const streakInfo = await streakService.getStreakInfo(matchId as MatchId);

      // Determine who needs to message today
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const participants = await Promise.all(
        streakInfo.participants.map(async (p) => {
          const hasMessagedToday = p.lastMessageAt && p.lastMessageAt >= todayStart;
          return {
            ...p,
            lastMessageAt: p.lastMessageAt?.toISOString(),
            needsToMessage: !hasMessagedToday && streakInfo.isActive,
          };
        }),
      );

      // Calculate progress to next milestone
      let progress: number | undefined;
      if (streakInfo.milestones.next) {
        const lastMilestone =
          streakInfo.milestones.reached[streakInfo.milestones.reached.length - 1] || 0;
        const range = streakInfo.milestones.next - lastMilestone;
        const current = streakInfo.streakCount - lastMilestone;
        progress = Math.round((current / range) * 100);
      }

      // Get display info based on streak count
      const displayInfo = getStreakDisplayInfo(streakInfo.streakCount);

      return reply.send({
        matchId: streakInfo.matchId,
        conversationId: streakInfo.conversationId,
        streakCount: streakInfo.streakCount,
        lastMessageAt: streakInfo.lastMessageAt.toISOString(),
        isActive: streakInfo.isActive,
        hoursUntilBreak: streakInfo.hoursUntilBreak,
        participants,
        milestones: {
          ...streakInfo.milestones,
          progress,
        },
        displayInfo,
      });
    },
  );

  // Get all user's active streaks
  fastify.get<{ Reply: GetUserStreaksResponse }>(
    '/my-streaks',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Get all active matches with streaks
      const matches = await fastify.db
        .selectFrom('matches')
        .innerJoin('users as partner', (join) =>
          join.on((eb) =>
            eb.or([
              eb.and([
                eb('matches.user_a_id', '=', userId),
                eb('matches.user_b_id', '=', eb.ref('partner.id')),
              ]),
              eb.and([
                eb('matches.user_b_id', '=', userId),
                eb('matches.user_a_id', '=', eb.ref('partner.id')),
              ]),
            ]),
          ),
        )
        .select([
          'matches.id',
          'matches.streak_count',
          'matches.last_message_at',
          'partner.username',
        ])
        .where('matches.streak_count', '>', 0)
        .where('matches.unmatched_at', 'is', null)
        .execute();

      const now = new Date();
      const activeStreaks = matches
        .filter((m) => {
          if (!m.last_message_at) return false;
          const hoursSince = (now.getTime() - m.last_message_at.getTime()) / (1000 * 60 * 60);
          return hoursSince < 24;
        })
        .map((m) => ({
          matchId: m.id as MatchId,
          partnerUsername: m.username,
          streakCount: m.streak_count,
          hoursUntilBreak: Math.max(
            0,
            24 - (now.getTime() - m.last_message_at!.getTime()) / (1000 * 60 * 60),
          ),
          emoji: getStreakEmoji(m.streak_count),
        }))
        .sort((a, b) => b.streakCount - a.streakCount);

      const stats = await streakService.getUserStreakStats(userId);

      return reply.send({
        activeStreaks,
        stats,
      });
    },
  );

  // Get streak history
  fastify.get<{
    Querystring: { days?: number };
    Reply: GetStreakHistoryResponse;
  }>(
    '/history',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { days = 30 } = request.query;

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      // This would need a more complex query to track historical changes
      // For now, return empty history
      return reply.send({
        history: [],
      });
    },
  );

  // Force streak check (for testing)
  fastify.post(
    '/check',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      // This would trigger the streak checking job
      // In production, this might be admin-only
      return reply.send({
        message: 'Streak check initiated',
      });
    },
  );
};

// Helper functions
function getStreakEmoji(days: number): string {
  if (days === 0) return '💔';
  if (days < 3) return '🔥';
  if (days < 7) return '🔥🔥';
  if (days < 14) return '🔥🔥🔥';
  if (days < 30) return '🔥💪';
  if (days < 50) return '🔥🏆';
  if (days < 100) return '🔥👑';
  return '🔥💎';
}

function getStreakDisplayInfo(days: number): {
  emoji: string;
  label: string;
  color: string;
} {
  if (days === 0) {
    return { emoji: '💔', label: 'No streak', color: '#95A5A6' };
  }
  if (days < 3) {
    return { emoji: '🔥', label: `${days} day streak`, color: '#E74C3C' };
  }
  if (days < 7) {
    return { emoji: '🔥🔥', label: `${days} day streak!`, color: '#E67E22' };
  }
  if (days < 14) {
    return { emoji: '🔥🔥🔥', label: `${days} day streak!!`, color: '#F39C12' };
  }
  if (days < 30) {
    return { emoji: '🔥💪', label: `${days} day power streak!`, color: '#F1C40F' };
  }
  if (days < 50) {
    return { emoji: '🔥🏆', label: `${days} day champion streak!`, color: '#2ECC71' };
  }
  if (days < 100) {
    return { emoji: '🔥👑', label: `${days} day royal streak!`, color: '#3498DB' };
  }
  return {
    emoji: '🔥💎',
    label: `${days} day legendary streak!`,
    color: '#9B59B6',
  };
}

export default streakRoutes;
