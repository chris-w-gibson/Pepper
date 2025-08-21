import Expo, { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import { redisService } from './redis.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface PushNotificationData {
  userId: UserId;
  title: string;
  body: string;
  data?: Record<string, any>;
  priority?: 'default' | 'normal' | 'high';
  sound?: 'default' | null;
  badge?: number;
  categoryId?: string;
}

export class PushNotificationService {
  private expo: Expo;
  private readonly BATCH_SIZE = 100;
  private readonly TOKEN_CACHE_TTL = 3600; // 1 hour

  constructor() {
    // Create a new Expo SDK client
    this.expo = new Expo();
  }

  async registerPushToken(
    userId: UserId,
    token: string,
    deviceId: string,
    platform: 'ios' | 'android',
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Validate push token
    if (!Expo.isExpoPushToken(token)) {
      throw new Error('Invalid Expo push token');
    }

    // Store or update token in database
    await trx
      .insertInto('push_tokens')
      .values({
        user_id: userId,
        token,
        device_id: deviceId,
        platform,
        is_active: true,
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'device_id']).doUpdateSet({
          token,
          platform,
          is_active: true,
          updated_at: new Date(),
        }),
      )
      .execute();

    // Cache the token for quick access
    const cacheKey = `push_token:${userId}`;
    const tokens = await this.getUserPushTokens(userId, trx);
    await redisService.set(cacheKey, JSON.stringify(tokens), this.TOKEN_CACHE_TTL);
  }

  async unregisterPushToken(
    userId: UserId,
    deviceId: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('push_tokens')
      .set({
        is_active: false,
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('device_id', '=', deviceId)
      .execute();

    // Clear cache
    const cacheKey = `push_token:${userId}`;
    await redisService.del(cacheKey);
  }

  async sendPushNotification(data: PushNotificationData): Promise<void> {
    const tokens = await this.getUserPushTokens(data.userId);

    if (tokens.length === 0) {
      console.log(`No push tokens found for user ${data.userId}`);
      return;
    }

    // Create the messages
    const messages: ExpoPushMessage[] = tokens.map((token) => ({
      to: token,
      sound: data.sound !== undefined ? data.sound : 'default',
      title: data.title,
      body: data.body,
      data: data.data,
      priority: data.priority || 'default',
      badge: data.badge,
      categoryId: data.categoryId,
    }));

    // Send notifications in chunks
    const chunks = this.expo.chunkPushNotifications(messages);
    const tickets: ExpoPushTicket[] = [];

    for (const chunk of chunks) {
      try {
        const ticketChunk = await this.expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (error) {
        console.error('Error sending push notification chunk:', error);
      }
    }

    // Process tickets to handle errors
    await this.processTickets(data.userId, tokens, tickets);
  }

  async sendBulkPushNotifications(notifications: PushNotificationData[]): Promise<{
    sent: number;
    failed: number;
  }> {
    let sent = 0;
    let failed = 0;

    // Group notifications by user to reduce token lookups
    const notificationsByUser = new Map<UserId, PushNotificationData[]>();

    for (const notification of notifications) {
      const existing = notificationsByUser.get(notification.userId) || [];
      existing.push(notification);
      notificationsByUser.set(notification.userId, existing);
    }

    // Send notifications for each user
    for (const [userId, userNotifications] of notificationsByUser) {
      const tokens = await this.getUserPushTokens(userId);

      if (tokens.length === 0) {
        failed += userNotifications.length;
        continue;
      }

      for (const notification of userNotifications) {
        try {
          await this.sendPushNotification(notification);
          sent++;
        } catch (error) {
          console.error(`Failed to send notification to ${userId}:`, error);
          failed++;
        }
      }
    }

    return { sent, failed };
  }

  private async getUserPushTokens(userId: UserId, trx: KyselyDatabase = db): Promise<string[]> {
    // Check cache first
    const cacheKey = `push_token:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      return JSON.parse(cached);
    }

    // Get from database
    const tokenRecords = await trx
      .selectFrom('push_tokens')
      .select('token')
      .where('user_id', '=', userId)
      .where('is_active', '=', true)
      .execute();

    const tokens = tokenRecords.map((record) => record.token);

    // Cache for next time
    await redisService.set(cacheKey, JSON.stringify(tokens), this.TOKEN_CACHE_TTL);

    return tokens;
  }

  private async processTickets(
    userId: UserId,
    tokens: string[],
    tickets: ExpoPushTicket[],
  ): Promise<void> {
    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i];
      const token = tokens[i];

      if (ticket.status === 'error') {
        // Handle different error types
        if (ticket.details?.error === 'DeviceNotRegistered') {
          // Token is invalid, mark it as inactive
          await db
            .updateTable('push_tokens')
            .set({
              is_active: false,
              error_message: ticket.message,
              updated_at: new Date(),
            })
            .where('user_id', '=', userId)
            .where('token', '=', token)
            .execute();

          // Clear cache
          const cacheKey = `push_token:${userId}`;
          await redisService.del(cacheKey);
        } else {
          // Log other errors
          console.error(`Push notification error for ${userId}:`, ticket.message);
        }
      }
    }
  }

  async updateBadgeCount(userId: UserId, count: number): Promise<void> {
    // Send a silent notification to update badge count
    await this.sendPushNotification({
      userId,
      title: '',
      body: '',
      badge: count,
      sound: null,
      data: { badgeUpdate: true },
    });
  }

  async sendChatNotification(
    recipientId: UserId,
    senderName: string,
    message: string,
    conversationId: string,
  ): Promise<void> {
    await this.sendPushNotification({
      userId: recipientId,
      title: senderName,
      body: message,
      data: {
        type: 'new_message',
        conversationId,
      },
      priority: 'high',
      categoryId: 'message',
    });
  }

  async sendMatchNotification(userId: UserId, matchName: string, matchId: string): Promise<void> {
    await this.sendPushNotification({
      userId,
      title: '🎉 New Match!',
      body: `You matched with ${matchName}! Start a conversation now.`,
      data: {
        type: 'new_match',
        matchId,
      },
      priority: 'high',
      categoryId: 'match',
    });
  }

  async sendSpiceNotification(
    recipientId: UserId,
    senderName: string,
    messagePreview: string,
  ): Promise<void> {
    await this.sendPushNotification({
      userId: recipientId,
      title: '🌶️ Spice Message!',
      body: `${senderName} sent you a spicy message: ${messagePreview}`,
      data: {
        type: 'spice_message',
      },
      priority: 'high',
      categoryId: 'spice',
    });
  }
}
