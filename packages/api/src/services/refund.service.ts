import { db } from '../db';
import { PepperService } from './pepper.service';
import { NotificationService } from './notification.service';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { MatchId, UserId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export class RefundService {
  private pepperService: PepperService;
  private notificationService: NotificationService;

  constructor() {
    this.pepperService = new PepperService();
    this.notificationService = new NotificationService();
  }

  async processExpiredSpiceMessages(trx: KyselyDatabase = db): Promise<{
    refundedCount: number;
    refundedPeppers: number;
    notifications: Array<{ userId: string; messageId: string }>;
  }> {
    // AC1: Hourly job identifies expired Spice-ups (≥72h, no reply)
    const expiredMessages = await trx
      .selectFrom('spice_messages')
      .innerJoin('users as sender', 'spice_messages.sender_id', 'sender.id')
      .innerJoin('users as recipient', 'spice_messages.recipient_id', 'recipient.id')
      .select([
        'spice_messages.id',
        'spice_messages.sender_id',
        'spice_messages.recipient_id',
        'spice_messages.transaction_id',
        'spice_messages.pepper_cost',
        'sender.username as sender_username',
        'recipient.username as recipient_username',
      ])
      .where('spice_messages.expires_at', '<=', new Date())
      .where('spice_messages.responded_at', 'is', null)
      .where('spice_messages.refunded_at', 'is', null)
      .execute();

    let refundedCount = 0;
    let refundedPeppers = 0;
    const notifications: Array<{ userId: string; messageId: string }> = [];

    for (const message of expiredMessages) {
      try {
        await trx.transaction().execute(async (innerTrx) => {
          // AC2: Credit 1 pepper back, mark "Refunded"
          await innerTrx
            .updateTable('spice_messages')
            .set({ refunded_at: new Date() })
            .where('id', '=', message.id)
            .execute();

          // Use PepperService for proper refund handling
          await this.pepperService.refundPeppers(
            message.sender_id as UserId,
            message.pepper_cost,
            'spice_refund',
            message.id,
            {
              recipientId: message.recipient_id,
              recipientUsername: message.recipient_username,
              originalTransactionId: message.transaction_id,
            },
            innerTrx,
          );

          refundedCount++;
          refundedPeppers += message.pepper_cost;

          // AC3: Push and in-app notification of refund
          notifications.push({
            userId: message.sender_id,
            messageId: message.id,
          });
        });
      } catch (error) {
        console.error(`Failed to refund spice message ${message.id}:`, error);
      }
    }

    return { refundedCount, refundedPeppers, notifications };
  }

  async getPendingRefunds(trx: KyselyDatabase = db): Promise<
    Array<{
      messageId: string;
      senderId: string;
      recipientId: string;
      pepperCost: number;
      expiresAt: Date;
      hoursUntilRefund: number;
    }>
  > {
    const now = new Date();

    const pendingRefunds = await trx
      .selectFrom('spice_messages')
      .select(['id', 'sender_id', 'recipient_id', 'pepper_cost', 'expires_at', 'created_at'])
      .where('responded_at', 'is', null)
      .where('refunded_at', 'is', null)
      .where('expires_at', '>', now)
      .orderBy('expires_at', 'asc')
      .execute();

    return pendingRefunds.map((msg) => ({
      messageId: msg.id,
      senderId: msg.sender_id,
      recipientId: msg.recipient_id,
      pepperCost: msg.pepper_cost,
      expiresAt: msg.expires_at,
      hoursUntilRefund: Math.ceil((msg.expires_at.getTime() - now.getTime()) / (1000 * 60 * 60)),
    }));
  }

  async checkRefundEligibility(
    messageId: string,
    trx: KyselyDatabase = db,
  ): Promise<{
    eligible: boolean;
    reason?: string;
    hoursRemaining?: number;
  }> {
    const message = await trx
      .selectFrom('spice_messages')
      .select(['expires_at', 'responded_at', 'refunded_at'])
      .where('id', '=', messageId)
      .executeTakeFirst();

    if (!message) {
      return { eligible: false, reason: 'Message not found' };
    }

    if (message.responded_at) {
      return { eligible: false, reason: 'Message has been responded to' };
    }

    if (message.refunded_at) {
      return { eligible: false, reason: 'Already refunded' };
    }

    const now = new Date();
    if (message.expires_at > now) {
      const hoursRemaining = Math.ceil(
        (message.expires_at.getTime() - now.getTime()) / (1000 * 60 * 60),
      );
      return {
        eligible: false,
        reason: 'Not yet expired',
        hoursRemaining,
      };
    }

    return { eligible: true };
  }

  async checkAndBreakStreaks(): Promise<{ brokenStreaks: number }> {
    // Find matches with active streaks that haven't had messages in 24 hours
    const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const expiredStreaks = await db
      .selectFrom('matches')
      .select(['id', 'user_a_id', 'user_b_id'])
      .where('streak_count', '>', 0)
      .where('last_message_at', '<', cutoffTime)
      .where('unmatched_at', 'is', null)
      .execute();

    let brokenStreaks = 0;

    for (const match of expiredStreaks) {
      // Check if there's been a message from both users in the last 24 hours
      const recentMessages = await db
        .selectFrom('messages')
        .innerJoin('conversations', 'messages.conversation_id', 'conversations.id')
        .select('messages.sender_id')
        .where('conversations.match_id', '=', match.id)
        .where('messages.created_at', '>', cutoffTime)
        .groupBy('messages.sender_id')
        .execute();

      const senderIds = new Set(recentMessages.map((m) => m.sender_id));

      // If both users haven't sent messages, break the streak
      if (!senderIds.has(match.user_a_id) || !senderIds.has(match.user_b_id)) {
        await db
          .updateTable('matches')
          .set({ streak_count: 0 })
          .where('id', '=', match.id)
          .execute();

        // Send streak broken notification
        await this.notificationService.sendStreakBrokenNotification(match.id as MatchId);

        brokenStreaks++;
      }
    }

    return { brokenStreaks };
  }
}
