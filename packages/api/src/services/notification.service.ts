import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, MatchId } from '@pepper/shared';
import { redisService } from './redis.service';
import { PushNotificationService } from './push-notification.service';
import { EmailService } from './email.service';
import { SmsService } from './sms.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type NotificationType =
  | 'streak_warning'
  | 'streak_broken'
  | 'new_match'
  | 'new_message'
  | 'spice_message'
  | 'pepper_refund'
  | 'badge_earned'
  | 'review_received';

export interface NotificationData {
  userId: UserId;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, any>;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  expiresAt?: Date;
}

export interface StreakNotificationData {
  matchId: MatchId;
  partnerName: string;
  streakCount: number;
  hoursRemaining: number;
}

export class NotificationService {
  private readonly STREAK_WARNING_THRESHOLD_HOURS = 22; // AC1: At 22h since last message
  private readonly NOTIFICATION_COOLDOWN_KEY = 'notification:cooldown:';
  private pushService: PushNotificationService;
  private emailService: EmailService;
  private smsService: SmsService;

  constructor() {
    this.pushService = new PushNotificationService();
    this.emailService = new EmailService();
    this.smsService = new SmsService();
  }

  async checkAndSendStreakWarnings(trx: KyselyDatabase = db): Promise<{
    notificationsSent: number;
    matchesChecked: number;
  }> {
    const now = new Date();
    const warningThreshold = new Date(
      now.getTime() - this.STREAK_WARNING_THRESHOLD_HOURS * 60 * 60 * 1000,
    );
    const breakThreshold = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Find matches with active streaks that need warnings
    const matchesAtRisk = await trx
      .selectFrom('matches')
      .innerJoin('conversations', 'matches.id', 'conversations.match_id')
      .selectAll('matches')
      .select([
        'conversations.id as conversation_id',
        'conversations.muted_by_user_a',
        'conversations.muted_by_user_b',
      ])
      .where('matches.streak_count', '>', 0)
      .where('matches.unmatched_at', 'is', null)
      .where('matches.last_message_at', '<', warningThreshold)
      .where('matches.last_message_at', '>', breakThreshold)
      .execute();

    let notificationsSent = 0;

    for (const match of matchesAtRisk) {
      // Check who needs to send a message today
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const todaysMessages = await trx
        .selectFrom('messages')
        .select(['sender_id', sql<Date>`MAX(created_at)`.as('last_message_at')])
        .where('conversation_id', '=', match.conversation_id)
        .where('created_at', '>=', todayStart)
        .groupBy('sender_id')
        .execute();

      const messagedUserIds = new Set(todaysMessages.map((m) => m.sender_id));
      const hoursRemaining = Math.ceil(
        24 - (now.getTime() - match.last_message_at!.getTime()) / (1000 * 60 * 60),
      );

      // Send notifications to users who haven't messaged today
      for (const userId of [match.user_a_id, match.user_b_id]) {
        if (!messagedUserIds.has(userId)) {
          // AC2: Skip if conversation muted
          const isMuted =
            (userId === match.user_a_id && match.muted_by_user_a) ||
            (userId === match.user_b_id && match.muted_by_user_b);

          if (isMuted) continue;

          // Check cooldown (AC4: Max one pre-break alert per streak per day)
          const cooldownKey = `${this.NOTIFICATION_COOLDOWN_KEY}streak:${match.id}:${userId}`;
          const hasCooldown = await redisService.get(cooldownKey);

          if (hasCooldown) continue;

          // Get partner name
          const partnerId = userId === match.user_a_id ? match.user_b_id : match.user_a_id;
          const partner = await trx
            .selectFrom('users')
            .select('username')
            .where('id', '=', partnerId)
            .executeTakeFirst();

          if (partner) {
            await this.sendNotification(
              {
                userId: userId as UserId,
                type: 'streak_warning',
                title: `⏰ ${hoursRemaining}h left to save your streak!`,
                body: `Message ${partner.username} to keep your ${match.streak_count}-day streak alive 🔥`,
                data: {
                  matchId: match.id,
                  partnerName: partner.username,
                  streakCount: match.streak_count,
                  hoursRemaining,
                },
                priority: 'high',
              },
              trx,
            );

            // Set cooldown for 24 hours
            await redisService.set(cooldownKey, '1', 24 * 60 * 60);
            notificationsSent++;
          }
        }
      }
    }

    return {
      notificationsSent,
      matchesChecked: matchesAtRisk.length,
    };
  }

  async sendNotification(data: NotificationData, trx: KyselyDatabase = db): Promise<void> {
    // Check user notification preferences
    const user = await trx
      .selectFrom('users')
      .select('notification_preferences')
      .where('id', '=', data.userId)
      .executeTakeFirst();

    if (!user) return;

    // Default preferences if not set
    const preferences = user.notification_preferences || {
      push: true,
      email: true,
      sms: false,
    };

    // Map notification types to preference keys
    const preferenceKey = this.getPreferenceKey(data.type);

    // Check if this type of notification is enabled
    if (!preferences[preferenceKey] && preferences[preferenceKey] !== undefined) {
      return;
    }

    // Send notifications based on user preferences
    const promises: Promise<void>[] = [];

    // Send push notification
    if (preferences.push !== false) {
      promises.push(
        this.pushService
          .sendPushNotification({
            userId: data.userId,
            title: data.title,
            body: data.body,
            data: data.data,
            priority:
              data.priority === 'urgent' ? 'high' : data.priority === 'high' ? 'high' : 'default',
          })
          .catch((error) => {
            console.error(`Failed to send push notification to ${data.userId}:`, error);
          }),
      );
    }

    // Send email notification
    if (preferences.email && this.shouldSendEmail(data.type)) {
      promises.push(
        this.emailService
          .sendNotificationEmail(data.userId, data.title, data.body, data.data)
          .catch((error) => {
            console.error(`Failed to send email to ${data.userId}:`, error);
          }),
      );
    }

    // Send SMS notification
    if (preferences.sms && this.shouldSendSMS(data.type)) {
      promises.push(
        this.smsService.sendNotificationSMS(data.userId, data.body).catch((error) => {
          console.error(`Failed to send SMS to ${data.userId}:`, error);
        }),
      );
    }

    await Promise.all(promises);

    // AC3: Sending message cancels queued alert
    // This is handled by the cooldown mechanism
  }

  async sendStreakBrokenNotification(matchId: MatchId, trx: KyselyDatabase = db): Promise<void> {
    const match = await trx
      .selectFrom('matches')
      .innerJoin('users as user_a', 'matches.user_a_id', 'user_a.id')
      .innerJoin('users as user_b', 'matches.user_b_id', 'user_b.id')
      .select([
        'matches.user_a_id',
        'matches.user_b_id',
        'matches.streak_count',
        'user_a.username as user_a_username',
        'user_b.username as user_b_username',
      ])
      .where('matches.id', '=', matchId)
      .executeTakeFirst();

    if (!match || match.streak_count === 0) return;

    // Send to both users
    await Promise.all([
      this.sendNotification(
        {
          userId: match.user_a_id as UserId,
          type: 'streak_broken',
          title: '💔 Streak broken',
          body: `Your ${match.streak_count}-day streak with ${match.user_b_username} has ended`,
          data: {
            matchId,
            partnerName: match.user_b_username,
            lostStreakCount: match.streak_count,
          },
          priority: 'normal',
        },
        trx,
      ),

      this.sendNotification(
        {
          userId: match.user_b_id as UserId,
          type: 'streak_broken',
          title: '💔 Streak broken',
          body: `Your ${match.streak_count}-day streak with ${match.user_a_username} has ended`,
          data: {
            matchId,
            partnerName: match.user_a_username,
            lostStreakCount: match.streak_count,
          },
          priority: 'normal',
        },
        trx,
      ),
    ]);
  }

  private getPreferenceKey(type: NotificationType): string {
    const typeMap: Record<NotificationType, string> = {
      streak_warning: 'streak_notifications',
      streak_broken: 'streak_notifications',
      new_match: 'match_notifications',
      new_message: 'message_notifications',
      spice_message: 'message_notifications',
      pepper_refund: 'pepper_notifications',
      badge_earned: 'achievement_notifications',
      review_received: 'review_notifications',
    };

    return typeMap[type] || 'other_notifications';
  }

  private shouldSendEmail(type: NotificationType): boolean {
    // Only send emails for important notifications
    const emailTypes: NotificationType[] = [
      'new_match',
      'pepper_refund',
      'badge_earned',
      'review_received',
    ];
    return emailTypes.includes(type);
  }

  private shouldSendSMS(type: NotificationType): boolean {
    // Only send SMS for urgent notifications
    const smsTypes: NotificationType[] = ['streak_warning'];
    return smsTypes.includes(type);
  }

  async updateNotificationPreferences(
    userId: UserId,
    preferences: Record<string, boolean>,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('users')
      .set({
        notification_preferences: preferences,
        updated_at: new Date(),
      })
      .where('id', '=', userId)
      .execute();
  }
}
