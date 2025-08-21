import { db } from '../db';
import type { UserId } from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import { redisService } from './redis.service';
import { NotificationService } from './notification.service';
import { BadgeService } from './badge.service';
import { sql } from 'kysely';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface ConversationStreak {
  matchId: string;
  userAId: UserId;
  userBId: UserId;
  currentStreak: number;
  longestStreak: number;
  lastMessageAt: Date;
  streakStartedAt: Date;
  isActive: boolean;
}

export interface StreakUpdate {
  matchId: string;
  previousStreak: number;
  newStreak: number;
  milestone?: 7 | 14 | 30;
  badgeAwarded?: string;
}

export class ConversationStreakService {
  private notificationService: NotificationService;
  private badgeService: BadgeService;
  private readonly CACHE_KEY_PREFIX = 'streak:';
  private readonly CACHE_TTL = 3600; // 1 hour
  private readonly STREAK_WINDOW_HOURS = 24;
  private readonly NOTIFICATION_THRESHOLD_HOURS = 22;

  constructor() {
    this.notificationService = new NotificationService();
    this.badgeService = new BadgeService();
  }

  // Get conversation streak for a match
  async getStreak(matchId: string, trx: KyselyDatabase = db): Promise<ConversationStreak | null> {
    // Check cache first
    const cacheKey = `${this.CACHE_KEY_PREFIX}${matchId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      return JSON.parse(cached);
    }

    const match = await trx
      .selectFrom('matches')
      .select([
        'id',
        'user_a_id',
        'user_b_id',
        'streak_count',
        'last_message_at',
        'conversation_started_at',
      ])
      .where('id', '=', matchId)
      .executeTakeFirst();

    if (!match || !match.last_message_at) {
      return null;
    }

    // Check if streak is still active
    const hoursSinceLastMessage = this.getHoursSince(match.last_message_at);
    const isActive = hoursSinceLastMessage < this.STREAK_WINDOW_HOURS;

    const streak: ConversationStreak = {
      matchId: match.id,
      userAId: match.user_a_id as UserId,
      userBId: match.user_b_id as UserId,
      currentStreak: isActive ? match.streak_count : 0,
      longestStreak: match.streak_count, // Would need to track this separately in production
      lastMessageAt: match.last_message_at,
      streakStartedAt: match.conversation_started_at || match.last_message_at,
      isActive,
    };

    // Cache the result
    await redisService.set(cacheKey, JSON.stringify(streak), this.CACHE_TTL);

    return streak;
  }

  // Update streak after a message is sent (US-011 AC1: Increments if both exchange ≥1 message within 24h)
  async updateStreak(
    matchId: string,
    senderId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<StreakUpdate> {
    const match = await trx
      .selectFrom('matches')
      .select(['id', 'user_a_id', 'user_b_id', 'streak_count', 'last_message_at'])
      .where('id', '=', matchId)
      .executeTakeFirst();

    if (!match) {
      throw new Error('Match not found');
    }

    const previousStreak = match.streak_count;
    const otherUserId = match.user_a_id === senderId ? match.user_b_id : match.user_a_id;

    // Check if both users have sent messages in the current 24h window
    const windowStart = new Date();
    windowStart.setHours(windowStart.getHours() - this.STREAK_WINDOW_HOURS);

    const messageCounts = await trx
      .selectFrom('messages')
      .innerJoin('conversations', 'messages.conversation_id', 'conversations.id')
      .select(['messages.sender_id', sql<number>`count(*)`.as('count')])
      .where('conversations.match_id', '=', matchId)
      .where('messages.created_at', '>=', windowStart)
      .where('messages.deleted_at', 'is', null)
      .groupBy('messages.sender_id')
      .execute();

    const senderCount = messageCounts.find((m) => m.sender_id === senderId)?.count || 0;
    const otherCount = messageCounts.find((m) => m.sender_id === otherUserId)?.count || 0;

    let newStreak = previousStreak;
    let milestone: 7 | 14 | 30 | undefined;

    if (Number(senderCount) > 0 && Number(otherCount) > 0) {
      // Both users have messaged - check if we should increment
      if (
        !match.last_message_at ||
        this.getHoursSince(match.last_message_at) > this.STREAK_WINDOW_HOURS
      ) {
        // Streak was broken, restart from 1
        newStreak = 1;
      } else {
        // Continue streak
        const lastMessageDate = new Date(match.last_message_at);
        const currentDate = new Date();

        // Check if this is a new day
        if (this.isDifferentDay(lastMessageDate, currentDate)) {
          newStreak = previousStreak + 1;

          // Check for milestones (US-011 AC4)
          if (newStreak === 7 || newStreak === 14 || newStreak === 30) {
            milestone = newStreak as 7 | 14 | 30;
          }
        }
      }
    } else if (
      match.last_message_at &&
      this.getHoursSince(match.last_message_at) > this.STREAK_WINDOW_HOURS
    ) {
      // US-011 AC2: Breaks if no mutual message in 24h; resets to zero
      newStreak = 0;
    }

    // Update the match record
    await trx
      .updateTable('matches')
      .set({
        streak_count: newStreak,
        last_message_at: new Date(),
      })
      .where('id', '=', matchId)
      .execute();

    // Clear cache
    await redisService.del(`${this.CACHE_KEY_PREFIX}${matchId}`);

    // Handle milestone rewards
    let badgeAwarded: string | undefined;
    if (milestone) {
      // Award badges to both users
      badgeAwarded = await this.awardStreakBadge(
        match.user_a_id as UserId,
        match.user_b_id as UserId,
        milestone,
        trx,
      );

      // Send milestone notification
      await this.sendStreakMilestoneNotification(
        match.user_a_id as UserId,
        match.user_b_id as UserId,
        matchId,
        milestone,
        trx,
      );
    }

    // Cancel any pending streak break notifications
    await this.cancelStreakBreakNotification(matchId);

    return {
      matchId,
      previousStreak,
      newStreak,
      milestone,
      badgeAwarded,
    };
  }

  // Check all active streaks and schedule notifications (US-012 AC1)
  async checkStreaksForNotifications(trx: KyselyDatabase = db): Promise<void> {
    const thresholdTime = new Date();
    thresholdTime.setHours(thresholdTime.getHours() - this.NOTIFICATION_THRESHOLD_HOURS);

    // Find matches with active streaks near breaking
    const matches = await trx
      .selectFrom('matches')
      .select(['id', 'user_a_id', 'user_b_id', 'streak_count', 'last_message_at'])
      .where('streak_count', '>', 0)
      .where('last_message_at', '<=', thresholdTime)
      .where('last_message_at', '>', sql`NOW() - INTERVAL '24 hours'`)
      .execute();

    for (const match of matches) {
      await this.scheduleStreakBreakNotification(
        match.id,
        match.user_a_id as UserId,
        match.user_b_id as UserId,
        match.streak_count,
      );
    }
  }

  // Schedule a streak break notification
  private async scheduleStreakBreakNotification(
    matchId: string,
    userAId: UserId,
    userBId: UserId,
    currentStreak: number,
  ): Promise<void> {
    const notificationKey = `streak_notification:${matchId}`;

    // Check if notification already scheduled
    const exists = await redisService.get(notificationKey);
    if (exists) {
      return; // US-012 AC4: Max one pre-break alert per streak per day
    }

    // The NotificationService already handles streak warnings via checkAndSendStreakWarnings
    // Mark as scheduled to prevent duplicates
    await redisService.set(notificationKey, '1', 86400); // 24 hour expiry
  }

  // Send streak milestone notification
  private async sendStreakMilestoneNotification(
    userAId: UserId,
    userBId: UserId,
    matchId: string,
    milestone: 7 | 14 | 30,
    trx: KyselyDatabase,
  ): Promise<void> {
    const emoji = milestone === 7 ? '🔥' : milestone === 14 ? '🎉' : '🏆';
    const title = `${milestone}-Day Streak! ${emoji}`;

    // Get usernames
    const users = await trx
      .selectFrom('users')
      .select(['id', 'username'])
      .where('id', 'in', [userAId, userBId])
      .execute();

    const userAName = users.find((u) => u.id === userAId)?.username || 'User';
    const userBName = users.find((u) => u.id === userBId)?.username || 'User';

    await Promise.all([
      this.notificationService.sendNotification(
        {
          userId: userAId,
          type: 'badge_earned',
          title,
          body: `You and ${userBName} have maintained a ${milestone}-day conversation streak!`,
          data: {
            matchId,
            milestone,
            otherUserId: userBId,
          },
          priority: 'high',
        },
        trx,
      ),
      this.notificationService.sendNotification(
        {
          userId: userBId,
          type: 'badge_earned',
          title,
          body: `You and ${userAName} have maintained a ${milestone}-day conversation streak!`,
          data: {
            matchId,
            milestone,
            otherUserId: userAId,
          },
          priority: 'high',
        },
        trx,
      ),
    ]);
  }

  // Cancel streak break notification (US-012 AC3)
  private async cancelStreakBreakNotification(matchId: string): Promise<void> {
    const notificationKey = `streak_notification:${matchId}`;
    await redisService.del(notificationKey);

    // The NotificationService handles cooldowns internally
    // Clear any cooldown keys for this match
    const match = await db
      .selectFrom('matches')
      .select(['user_a_id', 'user_b_id'])
      .where('id', '=', matchId)
      .executeTakeFirst();

    if (match) {
      // Clear cooldowns for both users
      const cooldownKeyA = `notification:cooldown:streak:${matchId}:${match.user_a_id}`;
      const cooldownKeyB = `notification:cooldown:streak:${matchId}:${match.user_b_id}`;
      await Promise.all([redisService.del(cooldownKeyA), redisService.del(cooldownKeyB)]);
    }
  }

  // Award streak milestone badge
  private async awardStreakBadge(
    userAId: UserId,
    userBId: UserId,
    milestone: 7 | 14 | 30,
    trx: KyselyDatabase,
  ): Promise<string | undefined> {
    const badgeName = `${milestone}-Day Streak`;

    // Award to both users
    const awardsA = await this.badgeService.evaluateAndAwardBadges(userAId, trx);
    const awardsB = await this.badgeService.evaluateAndAwardBadges(userBId, trx);

    // Check if the streak badge was awarded
    const streakBadgeAwarded = [...awardsA, ...awardsB].some((badgeId) => {
      // In production, would look up badge name by ID
      return true; // Placeholder
    });

    return streakBadgeAwarded ? badgeName : undefined;
  }

  // Get user's active streaks
  async getUserStreaks(userId: UserId, trx: KyselyDatabase = db): Promise<ConversationStreak[]> {
    const matches = await trx
      .selectFrom('matches')
      .select([
        'id',
        'user_a_id',
        'user_b_id',
        'streak_count',
        'last_message_at',
        'conversation_started_at',
      ])
      .where((eb) => eb.or([eb('user_a_id', '=', userId), eb('user_b_id', '=', userId)]))
      .where('streak_count', '>', 0)
      .orderBy('streak_count', 'desc')
      .execute();

    const streaks: ConversationStreak[] = [];

    for (const match of matches) {
      if (match.last_message_at) {
        const hoursSinceLastMessage = this.getHoursSince(match.last_message_at);
        const isActive = hoursSinceLastMessage < this.STREAK_WINDOW_HOURS;

        streaks.push({
          matchId: match.id,
          userAId: match.user_a_id as UserId,
          userBId: match.user_b_id as UserId,
          currentStreak: isActive ? match.streak_count : 0,
          longestStreak: match.streak_count,
          lastMessageAt: match.last_message_at,
          streakStartedAt: match.conversation_started_at || match.last_message_at,
          isActive,
        });
      }
    }

    return streaks;
  }

  // Helper: Calculate hours since a date
  private getHoursSince(date: Date): number {
    return (Date.now() - date.getTime()) / (1000 * 60 * 60);
  }

  // Helper: Check if two dates are different days
  private isDifferentDay(date1: Date, date2: Date): boolean {
    return date1.toDateString() !== date2.toDateString();
  }

  // Get streak statistics for analytics
  async getStreakStats(trx: KyselyDatabase = db): Promise<{
    totalActiveStreaks: number;
    averageStreakLength: number;
    longestCurrentStreak: number;
    milestonesReached: {
      sevenDay: number;
      fourteenDay: number;
      thirtyDay: number;
    };
  }> {
    const activeStreaks = await trx
      .selectFrom('matches')
      .select([
        sql<number>`count(*)`.as('total'),
        sql<number>`avg(streak_count)`.as('average'),
        sql<number>`max(streak_count)`.as('longest'),
        sql<number>`sum(case when streak_count >= 7 then 1 else 0 end)`.as('seven_day'),
        sql<number>`sum(case when streak_count >= 14 then 1 else 0 end)`.as('fourteen_day'),
        sql<number>`sum(case when streak_count >= 30 then 1 else 0 end)`.as('thirty_day'),
      ])
      .where('streak_count', '>', 0)
      .where('last_message_at', '>', sql`NOW() - INTERVAL '24 hours'`)
      .executeTakeFirst();

    return {
      totalActiveStreaks: Number(activeStreaks?.total || 0),
      averageStreakLength: Number(activeStreaks?.average || 0),
      longestCurrentStreak: Number(activeStreaks?.longest || 0),
      milestonesReached: {
        sevenDay: Number(activeStreaks?.seven_day || 0),
        fourteenDay: Number(activeStreaks?.fourteen_day || 0),
        thirtyDay: Number(activeStreaks?.thirty_day || 0),
      },
    };
  }
}
