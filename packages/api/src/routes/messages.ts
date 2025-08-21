import type { FastifyPluginAsync } from 'fastify';
import { MessageService } from '../services/message.service';
import { FollowService } from '../services/follow.service';
import {
  sendMessageSchema,
  sendSpiceMessageSchema,
  respondToSpiceMessageSchema,
  reactToMessageSchema,
  type SendMessageRequest,
  type SendMessageResponse,
  type GetConversationResponse,
  type GetMessagesResponse,
  type SendSpiceMessageRequest,
  type SendSpiceMessageResponse,
  type GetSpiceMessagesResponse,
  type RespondToSpiceMessageRequest,
  type RespondToSpiceMessageResponse,
  type ReactToMessageRequest,
  type ReactToMessageResponse,
  type GetConversationsResponse,
} from '@pepper/api-types';

const messageRoutes: FastifyPluginAsync = async (fastify) => {
  const messageService = new MessageService();
  const followService = new FollowService();

  // Send message to match
  fastify.post<{ Body: SendMessageRequest; Reply: SendMessageResponse }>(
    '/messages/send',
    {
      preHandler: [
        fastify.authenticate,
        fastify.customRateLimit('message', {
          requireCaptchaOnLimit: true,
        }),
      ],
      schema: {
        body: sendMessageSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const { matchId, content } = request.body;

      try {
        const message = await messageService.sendMessage(userId, matchId, content);

        return {
          message,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('not found') || msg.includes('unauthorized')) {
          throw fastify.httpErrors.notFound('Match not found or unauthorized');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to send message');
      }
    },
  );

  // Get conversation details
  fastify.get<{ Params: { matchId: string }; Reply: GetConversationResponse }>(
    '/conversations/:matchId',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;
      const { matchId } = request.params;

      try {
        const conversation = await messageService.getConversation(userId, matchId);

        return {
          conversation,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('not found') || msg.includes('unauthorized')) {
          throw fastify.httpErrors.notFound('Match not found or unauthorized');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to get conversation');
      }
    },
  );

  // Get messages in conversation
  fastify.get<{
    Params: { conversationId: string };
    Querystring: { limit?: string; before?: string };
    Reply: GetMessagesResponse;
  }>(
    '/conversations/:conversationId/messages',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;
      const { conversationId } = request.params;
      const limit = parseInt(request.query.limit || '50');
      const { before } = request.query;

      try {
        const messages = await messageService.getMessages(userId, conversationId, limit, before);

        return {
          messages: messages.reverse(), // Return in chronological order
          hasMore: messages.length === limit,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('Unauthorized')) {
          throw fastify.httpErrors.forbidden('Unauthorized access to conversation');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to get messages');
      }
    },
  );

  // Get all conversations
  fastify.get<{ Reply: GetConversationsResponse }>(
    '/conversations',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;

      const matches = await followService.getMatches(userId);

      const conversations = await Promise.all(
        matches.map(async (match) => {
          try {
            const conversation = await messageService.getConversation(userId, match.matchId);
            return {
              conversation,
              match: {
                id: match.matchId,
                streakCount: match.streakCount,
              },
            };
          } catch (error) {
            // Skip if conversation not found
            return null;
          }
        }),
      );

      return {
        conversations: conversations.filter((c): c is NonNullable<typeof c> => c !== null),
      };
    },
  );

  // Send spice message
  fastify.post<{ Body: SendSpiceMessageRequest; Reply: SendSpiceMessageResponse }>(
    '/messages/spice',
    {
      preHandler: [
        fastify.authenticate,
        fastify.customRateLimit('spiceMessage', {
          requireCaptchaOnLimit: true,
        }),
      ],
      schema: {
        body: sendSpiceMessageSchema,
      },
    },
    async (request) => {
      const senderId = request.user!.id;
      const { recipientId, content } = request.body;

      try {
        const spiceMessage = await messageService.sendSpiceMessage(senderId, recipientId, content);

        // Get updated pepper balance
        const user = await fastify.db
          .selectFrom('users')
          .select('pepper_balance')
          .where('id', '=', senderId)
          .executeTakeFirstOrThrow();

        return {
          spiceMessage,
          newPepperBalance: user.pepper_balance,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('Already matched')) {
          throw fastify.httpErrors.badRequest('Already matched with this user');
        }
        if (msg.includes('Daily limit')) {
          throw fastify.httpErrors.tooManyRequests(msg);
        }
        if (msg.includes('Insufficient pepper')) {
          throw fastify.httpErrors.paymentRequired('Insufficient pepper balance');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to send spice message');
      }
    },
  );

  // Get received spice messages
  fastify.get<{ Reply: GetSpiceMessagesResponse }>(
    '/messages/spice/received',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;

      const messages = await messageService.getSpiceMessages(userId);

      return {
        messages,
      };
    },
  );

  // Respond to spice message
  fastify.post<{ Body: RespondToSpiceMessageRequest; Reply: RespondToSpiceMessageResponse }>(
    '/messages/spice/respond',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: respondToSpiceMessageSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const { spiceMessageId, action } = request.body;

      try {
        // Mark as responded
        await messageService.respondToSpiceMessage(userId, spiceMessageId);

        if (action === 'accept') {
          // Get spice message details
          const spiceMessage = await fastify.db
            .selectFrom('spice_messages')
            .select('sender_id')
            .where('id', '=', spiceMessageId)
            .executeTakeFirstOrThrow();

          // Follow back to create match
          await followService.follow(userId, spiceMessage.sender_id);

          return {
            success: true,
            followedBack: true,
          };
        }

        return {
          success: true,
          followedBack: false,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('not found')) {
          throw fastify.httpErrors.notFound('Spice message not found');
        }
        if (msg.includes('Already responded')) {
          throw fastify.httpErrors.conflict('Already responded to this message');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to respond to spice message');
      }
    },
  );

  // React to message
  fastify.post<{ Body: ReactToMessageRequest; Reply: ReactToMessageResponse }>(
    '/messages/react',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: reactToMessageSchema,
      },
    },
    async (request) => {
      const userId = request.user!.id;
      const { messageId, emoji } = request.body;

      try {
        // Verify user has access to the message
        const message = await fastify.db
          .selectFrom('messages')
          .innerJoin('conversations', 'messages.conversation_id', 'conversations.id')
          .innerJoin('matches', 'conversations.match_id', 'matches.id')
          .select('messages.id')
          .where('messages.id', '=', messageId)
          .where((eb) =>
            eb.or([eb('matches.user_a_id', '=', userId), eb('matches.user_b_id', '=', userId)]),
          )
          .executeTakeFirst();

        if (!message) {
          throw new Error('Message not found or unauthorized');
        }

        // Add or update reaction
        await fastify.db
          .insertInto('message_reactions')
          .values({
            message_id: messageId,
            user_id: userId,
            emoji,
          })
          .onConflict((oc) => oc.columns(['message_id', 'user_id', 'emoji']).doNothing())
          .execute();

        return {
          success: true,
        };
      } catch (error) {
        const msg = (error as Error).message;
        if (msg.includes('not found') || msg.includes('unauthorized')) {
          throw fastify.httpErrors.notFound('Message not found or unauthorized');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to add reaction');
      }
    },
  );
};

export default messageRoutes;
