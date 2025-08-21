import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, MatchId, ConversationId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface StreakInfo {
  matchId: MatchId;
  conversationId: ConversationId;
  streakCount: number;
  lastMessageAt: Date;
  isActive: boolean;
  hoursUntilBreak?: number;
  participants: {
    userId: UserId;
    username: string;
    lastMessageAt?: Date;
  }[];
  milestones: {
    reached: number[];
    next?: number;
  };
}

export interface StreakStats {
  activeStreaks: number;
  longestCurrentStreak: number;
  totalStreaks: number;
  brokenStreaks: number;
  averageStreakLength: number;
}

export class StreakService {
  private readonly STREAK_WINDOW_HOURS = 24;
  private readonly STREAK_MILESTONES = [7, 14, 30, 50, 100];

  async updateStreakOnMessage(
    conversationId: ConversationId,
    senderId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<number> {
    // Get conversation and match details
    const conversation = await trx
      .selectFrom('conversations')
      .innerJoin('matches', 'conversations.match_id', 'matches.id')
      .select([
        'matches.id as match_id',
        'matches.user_a_id',
        'matches.user_b_id',
        'matches.streak_count',
        'matches.last_message_at',
      ])
      .where('conversations.id', '=', conversationId)
      .executeTakeFirstOrThrow();

    const now = new Date();
    const otherUserId =
      conversation.user_a_id === senderId ? conversation.user_b_id : conversation.user_a_id;

    // Check if both users have sent messages today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todaysMessages = await trx
      .selectFrom('messages')
      .select('sender_id')
      .where('conversation_id', '=', conversationId)
      .where('created_at', '>=', todayStart)
      .where('sender_id', 'in', [senderId, otherUserId])
      .groupBy('sender_id')
      .execute();

    const senderIds = new Set(todaysMessages.map((m) => m.sender_id));

    // AC1: Increments if both exchange ≥1 message within 24h window
    if (senderIds.has(senderId) && senderIds.has(otherUserId)) {
      // Check if we already incremented today
      const lastMessageDate = conversation.last_message_at
        ? new Date(conversation.last_message_at)
        : null;

      const isSameDay = lastMessageDate && lastMessageDate.toDateString() === now.toDateString();

      if (!isSameDay) {
        // Increment streak
        const newStreakCount = conversation.streak_count + 1;

        await trx
          .updateTable('matches')
          .set({
            streak_count: newStreakCount,
            last_message_at: now,
          })
          .where('id', '=', conversation.match_id)
          .execute();

        // Check for milestone achievements
        await this.checkStreakMilestones(
          conversation.match_id as MatchId,
          newStreakCount,
          senderId,
          otherUserId as UserId,
          trx,
        );

        return newStreakCount;
      }
    }

    // Update last message time even if streak doesn't increment
    await trx
      .updateTable('matches')
      .set({ last_message_at: now })
      .where('id', '=', conversation.match_id)
      .execute();

    return conversation.streak_count;
  }

  async getStreakInfo(matchId: MatchId, trx: KyselyDatabase = db): Promise<StreakInfo> {
    const match = await trx
      .selectFrom('matches')
      .innerJoin('conversations', 'matches.id', 'conversations.match_id')
      .innerJoin('users as user_a', 'matches.user_a_id', 'user_a.id')
      .innerJoin('users as user_b', 'matches.user_b_id', 'user_b.id')
      .select([
        'matches.id',
        'matches.streak_count',
        'matches.last_message_at',
        'conversations.id as conversation_id',
        'user_a.id as user_a_id',
        'user_a.username as user_a_username',
        'user_b.id as user_b_id',
        'user_b.username as user_b_username',
      ])
      .where('matches.id', '=', matchId)
      .executeTakeFirstOrThrow();

    // Get last message from each user
    const lastMessages = await trx
      .selectFrom('messages')
      .innerJoin('conversations', 'messages.conversation_id', 'conversations.id')
      .select(['messages.sender_id', sql<Date>`MAX(messages.created_at)`.as('last_message_at')])
      .where('conversations.match_id', '=', matchId)
      .groupBy('messages.sender_id')
      .execute();

    const lastMessageMap = new Map(lastMessages.map((m) => [m.sender_id, m.last_message_at]));

    // AC2: Breaks if no mutual message in 24h
    const now = new Date();
    const hoursUntilBreak = match.last_message_at
      ? Math.max(
          0,
          this.STREAK_WINDOW_HOURS -
            (now.getTime() - match.last_message_at.getTime()) / (1000 * 60 * 60),
        )
      : 0;

    const isActive = match.streak_count > 0 && hoursUntilBreak > 0;

    // Determine reached milestones
    const reachedMilestones = this.STREAK_MILESTONES.filter((m) => match.streak_count >= m);
    const nextMilestone = this.STREAK_MILESTONES.find((m) => match.streak_count < m);

    return {
      matchId: match.id as MatchId,
      conversationId: match.conversation_id as ConversationId,
      streakCount: match.streak_count,
      lastMessageAt: match.last_message_at || new Date(0),
      isActive,
      hoursUntilBreak: isActive ? hoursUntilBreak : undefined,
      participants: [
        {
          userId: match.user_a_id as UserId,
          username: match.user_a_username,
          lastMessageAt: lastMessageMap.get(match.user_a_id),
        },
        {
          userId: match.user_b_id as UserId,
          username: match.user_b_username,
          lastMessageAt: lastMessageMap.get(match.user_b_id),
        },
      ],
      milestones: {
        reached: reachedMilestones,
        next: nextMilestone,
      },
    };
  }

  async getUserStreakStats(userId: UserId, trx: KyselyDatabase = db): Promise<StreakStats> {
    const userMatches = await trx
      .selectFrom('matches')
      .select(['id', 'streak_count', 'last_message_at', 'unmatched_at'])
      .where((eb) => eb.or([eb('user_a_id', '=', userId), eb('user_b_id', '=', userId)]))
      .execute();

    const now = new Date();
    const activeStreaks = userMatches.filter((m) => {
      if (m.unmatched_at || m.streak_count === 0) return false;
      if (!m.last_message_at) return false;

      const hoursSinceLastMessage =
        (now.getTime() - m.last_message_at.getTime()) / (1000 * 60 * 60);
      return hoursSinceLastMessage < this.STREAK_WINDOW_HOURS;
    });

    const longestCurrentStreak = Math.max(0, ...activeStreaks.map((s) => s.streak_count));

    const totalStreaks = userMatches.filter((m) => m.streak_count > 0).length;
    const brokenStreaks = userMatches.filter((m) => {
      if (!m.last_message_at || m.streak_count === 0) return false;
      const hoursSinceLastMessage =
        (now.getTime() - m.last_message_at.getTime()) / (1000 * 60 * 60);
      return hoursSinceLastMessage >= this.STREAK_WINDOW_HOURS;
    }).length;

    const averageStreakLength =
      totalStreaks > 0 ? userMatches.reduce((sum, m) => sum + m.streak_count, 0) / totalStreaks : 0;

    return {
      activeStreaks: activeStreaks.length,
      longestCurrentStreak,
      totalStreaks,
      brokenStreaks,
      averageStreakLength: Math.round(averageStreakLength * 10) / 10,
    };
  }

  private async checkStreakMilestones(
    matchId: MatchId,
    streakCount: number,
    userAId: UserId,
    userBId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // AC4: 7, 14, 30-day milestones trigger confetti and optional badge
    const milestone = this.STREAK_MILESTONES.find((m) => m === streakCount);
    if (!milestone) return;

    // Record milestone achievement
    // In a real app, this would trigger push notifications and confetti
    console.log(`Streak milestone reached: ${milestone} days for match ${matchId}`);

    // Award badges if applicable
    const badgeMap: Record<number, string> = {
      7: 'Week Warrior',
      14: 'Fortnight Friend',
      30: 'Monthly Master',
      50: 'Consistent Connector',
      100: 'Century Champion',
    };

    const badgeName = badgeMap[milestone];
    if (badgeName) {
      // Find or create the badge
      const badge = await trx
        .selectFrom('badges')
        .select('id')
        .where('name', '=', badgeName)
        .executeTakeFirst();

      if (badge) {
        // Award to both users
        for (const userId of [userAId, userBId]) {
          await trx
            .insertInto('user_badges')
            .values({
              user_id: userId,
              badge_id: badge.id,
            })
            .onConflict((oc) => oc.columns(['user_id', 'badge_id']).doNothing())
            .execute();
        }
      }
    }
  }
}
