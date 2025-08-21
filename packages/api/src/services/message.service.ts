import { db } from '../db';
import { sql } from 'kysely';
import type { Message, Conversation, SpiceMessage, UserId } from '@pepper/shared';
import { PEPPER_COST_SPICE_UP, SPICE_UP_REFUND_HOURS, MAX_SPICE_UPS_PER_DAY } from '@pepper/shared';
import { redisService } from './redis.service';
import { BlockService } from './block.service';
import { StreakService } from './streak.service';
import { WebSocketService } from './websocket.service';
import { PushNotificationService } from './push-notification.service';

export class MessageService {
  private blockService: BlockService;
  private streakService: StreakService;
  private websocketService: WebSocketService;
  private pushService: PushNotificationService;

  constructor() {
    this.blockService = new BlockService();
    this.streakService = new StreakService();
    this.websocketService = new WebSocketService();
    this.pushService = new PushNotificationService();
  }

  async sendMessage(senderId: string, matchId: string, content: string): Promise<Message> {
    // Verify sender is part of the match
    const match = await db
      .selectFrom('matches')
      .select(['id', 'user_a_id', 'user_b_id'])
      .where('id', '=', matchId)
      .where('unmatched_at', 'is', null)
      .where((eb) => eb.or([eb('user_a_id', '=', senderId), eb('user_b_id', '=', senderId)]))
      .executeTakeFirst();

    if (!match) {
      throw new Error('Match not found or unauthorized');
    }

    // Check if users are blocking each other
    const otherUserId = match.user_a_id === senderId ? match.user_b_id : match.user_a_id;
    const blockingStatus = await this.blockService.areUsersBlocking(
      senderId as UserId,
      otherUserId as UserId,
    );

    if (blockingStatus.aBlocksB || blockingStatus.bBlocksA) {
      throw new Error('Cannot send message - users are blocking each other');
    }

    // Get conversation
    const conversation = await db
      .selectFrom('conversations')
      .select('id')
      .where('match_id', '=', matchId)
      .executeTakeFirst();

    if (!conversation) {
      throw new Error('Conversation not found');
    }

    // Insert message
    const message = await db
      .insertInto('messages')
      .values({
        conversation_id: conversation.id,
        sender_id: senderId,
        content,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Update conversation streak
    await this.streakService.updateStreakOnMessage(conversation.id as any, senderId as UserId);

    // Get recipient ID for WebSocket notification
    const recipientId = match.user_a_id === senderId ? match.user_b_id : match.user_a_id;

    // Send real-time notification to recipient
    await this.websocketService.sendToUser(recipientId as UserId, {
      type: 'new_message',
      data: {
        id: message.id,
        conversationId: message.conversation_id!,
        senderId: message.sender_id,
        content: message.content,
        createdAt: message.created_at,
        matchId: matchId,
      },
    });

    // Get sender name for push notification
    const sender = await db
      .selectFrom('users')
      .select('username')
      .where('id', '=', senderId)
      .executeTakeFirst();

    if (sender) {
      // Send push notification
      await this.pushService.sendChatNotification(
        recipientId as UserId,
        sender.username,
        content,
        conversation.id,
      );
    }

    return {
      id: message.id,
      conversationId: message.conversation_id!,
      senderId: message.sender_id as any,
      content: message.content,
      createdAt: message.created_at,
      readAt: message.read_at || undefined,
      editedAt: message.edited_at || undefined,
      deletedAt: message.deleted_at || undefined,
    };
  }

  async getConversation(userId: string, matchId: string): Promise<Conversation> {
    // Get match with conversation
    const match = await db
      .selectFrom('matches')
      .innerJoin('conversations', 'matches.id', 'conversations.match_id')
      .select([
        'matches.id',
        'matches.user_a_id',
        'matches.user_b_id',
        'conversations.id as conversation_id',
        'conversations.message_count',
        'conversations.created_at',
      ])
      .where('matches.id', '=', matchId)
      .where('matches.unmatched_at', 'is', null)
      .where((eb) =>
        eb.or([eb('matches.user_a_id', '=', userId), eb('matches.user_b_id', '=', userId)]),
      )
      .executeTakeFirst();

    if (!match) {
      throw new Error('Match not found or unauthorized');
    }

    // Get other user details
    const otherUserId = match.user_a_id === userId ? match.user_b_id : match.user_a_id;
    const users = await db
      .selectFrom('users')
      .leftJoin('profiles', 'users.id', 'profiles.user_id')
      .select(['users.id', 'users.username', 'users.dating_type', 'profiles.photo_urls'])
      .where('users.id', 'in', [userId, otherUserId])
      .execute();

    // Get last message
    const lastMessage = await db
      .selectFrom('messages')
      .select(['content', 'sender_id', 'created_at'])
      .where('conversation_id', '=', match.conversation_id)
      .where('deleted_at', 'is', null)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst();

    // Get unread count
    const unreadCount = await db
      .selectFrom('messages')
      .select(db.fn.count('id').as('count'))
      .where('conversation_id', '=', match.conversation_id)
      .where('sender_id', '!=', userId)
      .where('read_at', 'is', null)
      .executeTakeFirst();

    return {
      id: match.conversation_id,
      matchId: match.id,
      participants: users.map((u) => ({
        userId: u.id as any,
        username: u.username,
        profilePhotoUrl: u.photo_urls?.[0],
        datingType: u.dating_type,
      })),
      lastMessage: lastMessage
        ? {
            content: lastMessage.content,
            senderId: lastMessage.sender_id as any,
            createdAt: lastMessage.created_at,
          }
        : undefined,
      messageCount: match.message_count,
      unreadCount: Number(unreadCount?.count || 0),
      createdAt: match.created_at,
    };
  }

  async getMessages(
    userId: string,
    conversationId: string,
    limit = 50,
    before?: string,
  ): Promise<Message[]> {
    // Verify user has access to this conversation
    const hasAccess = await db
      .selectFrom('conversations')
      .innerJoin('matches', 'conversations.match_id', 'matches.id')
      .select('conversations.id')
      .where('conversations.id', '=', conversationId)
      .where((eb) =>
        eb.or([eb('matches.user_a_id', '=', userId), eb('matches.user_b_id', '=', userId)]),
      )
      .executeTakeFirst();

    if (!hasAccess) {
      throw new Error('Unauthorized access to conversation');
    }

    let query = db
      .selectFrom('messages')
      .selectAll()
      .where('conversation_id', '=', conversationId)
      .where('deleted_at', 'is', null)
      .orderBy('created_at', 'desc')
      .limit(limit);

    if (before) {
      query = query.where('created_at', '<', new Date(before));
    }

    const messages = await query.execute();

    // Mark messages as read
    await db
      .updateTable('messages')
      .set({ read_at: new Date() })
      .where('conversation_id', '=', conversationId)
      .where('sender_id', '!=', userId)
      .where('read_at', 'is', null)
      .execute();

    return messages.map((m) => ({
      id: m.id,
      conversationId: m.conversation_id!,
      senderId: m.sender_id as any,
      content: m.content,
      createdAt: m.created_at,
      readAt: m.read_at || undefined,
      editedAt: m.edited_at || undefined,
      deletedAt: m.deleted_at || undefined,
    }));
  }

  async sendSpiceMessage(
    senderId: string,
    recipientId: string,
    content: string,
  ): Promise<SpiceMessage> {
    // Check if users are blocking each other
    const blockingStatus = await this.blockService.areUsersBlocking(
      senderId as UserId,
      recipientId as UserId,
    );

    if (blockingStatus.aBlocksB || blockingStatus.bBlocksA) {
      throw new Error('Cannot send spice message - users are blocking each other');
    }

    // Check if users are already matched
    const isMatched = await db
      .selectFrom('matches')
      .select('id')
      .where('unmatched_at', 'is', null)
      .where((eb) =>
        eb.or([
          eb.and([
            eb('user_a_id', '=', senderId < recipientId ? senderId : recipientId),
            eb('user_b_id', '=', senderId < recipientId ? recipientId : senderId),
          ]),
        ]),
      )
      .executeTakeFirst();

    if (isMatched) {
      throw new Error('Already matched with this user. Use regular messaging.');
    }

    // Check daily limit
    const today = new Date().toISOString().split('T')[0];
    const dailyCountKey = `spice:${senderId}:${today}`;
    const dailyCount = await redisService.incr(dailyCountKey);

    if (dailyCount === 1) {
      await redisService.expire(dailyCountKey, 86400); // 24 hours
    }

    if (dailyCount > MAX_SPICE_UPS_PER_DAY) {
      await redisService.incr(dailyCountKey); // Decrement back
      throw new Error(`Daily limit of ${MAX_SPICE_UPS_PER_DAY} Spice messages reached`);
    }

    // Check pepper balance
    const user = await db
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', senderId)
      .executeTakeFirst();

    if (!user || user.pepper_balance < PEPPER_COST_SPICE_UP) {
      throw new Error('Insufficient pepper balance');
    }

    // Start transaction
    const result = await db.transaction().execute(async (trx) => {
      // Deduct pepper
      await trx
        .updateTable('users')
        .set({ pepper_balance: sql`pepper_balance - ${PEPPER_COST_SPICE_UP}` })
        .where('id', '=', senderId)
        .execute();

      // Get updated balance
      const updatedUser = await trx
        .selectFrom('users')
        .select('pepper_balance')
        .where('id', '=', senderId)
        .executeTakeFirst();

      // Create transaction record
      const transaction = await trx
        .insertInto('pepper_transactions')
        .values({
          user_id: senderId,
          type: 'debit',
          amount: PEPPER_COST_SPICE_UP,
          category: 'spice_up',
          description: `Spice message to user`,
          metadata: JSON.stringify({ recipientId }),
          balance_after: updatedUser?.pepper_balance || 0,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      // Create spice message
      const expiresAt = new Date(Date.now() + SPICE_UP_REFUND_HOURS * 60 * 60 * 1000);
      const spiceMessage = await trx
        .insertInto('spice_messages')
        .values({
          sender_id: senderId,
          recipient_id: recipientId,
          content,
          expires_at: expiresAt,
          transaction_id: transaction.id,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return spiceMessage;
    });

    // Send real-time notification to recipient
    await this.websocketService.sendToUser(recipientId as UserId, {
      type: 'spice_message',
      data: {
        id: result.id,
        senderId: result.sender_id,
        content: result.content,
        createdAt: result.created_at,
        expiresAt: result.expires_at,
      },
    });

    // Get sender name for push notification
    const sender = await db
      .selectFrom('users')
      .select('username')
      .where('id', '=', senderId)
      .executeTakeFirst();

    if (sender) {
      // Send push notification
      const messagePreview = content.length > 50 ? content.substring(0, 47) + '...' : content;
      await this.pushService.sendSpiceNotification(
        recipientId as UserId,
        sender.username,
        messagePreview,
      );
    }

    return {
      id: result.id,
      senderId: result.sender_id as any,
      recipientId: result.recipient_id as any,
      content: result.content,
      pepperCost: result.pepper_cost,
      createdAt: result.created_at,
      expiresAt: result.expires_at,
      respondedAt: result.responded_at || undefined,
      refundedAt: result.refunded_at || undefined,
    };
  }

  async getSpiceMessages(userId: string): Promise<SpiceMessage[]> {
    const messages = await db
      .selectFrom('spice_messages')
      .innerJoin('users', 'spice_messages.sender_id', 'users.id')
      .leftJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'spice_messages.id',
        'spice_messages.sender_id',
        'spice_messages.recipient_id',
        'spice_messages.content',
        'spice_messages.pepper_cost',
        'spice_messages.created_at',
        'spice_messages.expires_at',
        'spice_messages.responded_at',
        'spice_messages.refunded_at',
        'users.username',
        'users.dating_type',
        'profiles.photo_urls',
      ])
      .where('spice_messages.recipient_id', '=', userId)
      .where('spice_messages.responded_at', 'is', null)
      .orderBy('spice_messages.created_at', 'desc')
      .execute();

    // Filter out messages from blocked users
    const senderIds = messages.map((m) => m.sender_id as UserId);
    const allowedSenderIds = await this.blockService.filterBlockedUsers(
      userId as UserId,
      senderIds,
    );
    const allowedSenderSet = new Set(allowedSenderIds);
    const filteredMessages = messages.filter((m) => allowedSenderSet.has(m.sender_id as UserId));

    return filteredMessages.map((m) => ({
      id: m.id,
      senderId: m.sender_id as any,
      recipientId: m.recipient_id as any,
      content: m.content,
      pepperCost: m.pepper_cost,
      createdAt: m.created_at,
      expiresAt: m.expires_at,
      respondedAt: m.responded_at || undefined,
      refundedAt: m.refunded_at || undefined,
      sender: {
        username: m.username,
        profilePhotoUrl: m.photo_urls?.[0],
        datingType: m.dating_type,
      },
    }));
  }

  async respondToSpiceMessage(userId: string, spiceMessageId: string): Promise<void> {
    const spiceMessage = await db
      .selectFrom('spice_messages')
      .select(['sender_id', 'recipient_id', 'responded_at'])
      .where('id', '=', spiceMessageId)
      .where('recipient_id', '=', userId)
      .executeTakeFirst();

    if (!spiceMessage) {
      throw new Error('Spice message not found');
    }

    if (spiceMessage.responded_at) {
      throw new Error('Already responded to this message');
    }

    await db
      .updateTable('spice_messages')
      .set({ responded_at: new Date() })
      .where('id', '=', spiceMessageId)
      .execute();
  }
}
