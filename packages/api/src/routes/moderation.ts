import { FastifyPluginAsync } from 'fastify';
import { ModerationService } from '../services/moderation.service';
import { ReviewService } from '../services/review.service';
import { db } from '../db';
import type {
  CreateReportRequest,
  CreateReportResponse,
  GetModerationQueueRequest,
  GetModerationQueueResponse,
  ResolveModerationRequest,
  FlagReviewRequest,
  FlagReviewResponse,
  UserModerationStatus,
  PhotoModerationRequest,
  PhotoModerationResponse,
} from '../types/moderation.types';
import type { UserId, ReviewId, ModerationId } from '@pepper/shared';

const moderationService = new ModerationService();
const reviewService = new ReviewService();

const moderationRoutes: FastifyPluginAsync = async (fastify) => {
  // Create user report
  fastify.post<{ Body: CreateReportRequest; Reply: CreateReportResponse }>(
    '/reports',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Capture device info for AC3
      const deviceInfo = {
        timestamp: new Date().toISOString(),
        headers: request.headers,
      };
      const ipAddress = request.ip;
      const userAgent = request.headers['user-agent'];

      const result = await moderationService.createUserReport({
        reporterId: userId,
        ...request.body,
        deviceInfo,
        ipAddress,
        userAgent,
      });

      return reply.send({
        reportId: result.reportId,
        severityScore: result.severityScore,
        status: 'pending' as const,
        userBlocked: result.userBlocked,
      });
    },
  );

  // Flag a review
  fastify.post<{ Body: FlagReviewRequest; Reply: FlagReviewResponse }>(
    '/reviews/:reviewId/flag',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { reviewId } = request.params as { reviewId: string };

      const flagResult = await reviewService.flagReview(
        reviewId as ReviewId,
        userId,
        request.body.reason,
        request.body.details,
      );

      return reply.send({
        flagId: flagResult.flagId,
        reviewStatus: flagResult.reviewStatus as 'flagged' | 'hidden',
      });
    },
  );

  // Report a specific message (AC1: Report Message functionality)
  fastify.post<{ Body: CreateReportRequest; Reply: CreateReportResponse }>(
    '/messages/:messageId/report',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { messageId } = request.params as { messageId: string };

      // Get message details to determine the reported user
      const message = await db
        .selectFrom('messages')
        .innerJoin('conversations', 'messages.conversation_id', 'conversations.id')
        .innerJoin('matches', 'conversations.match_id', 'matches.id')
        .select([
          'messages.sender_id',
          'matches.user_a_id',
          'matches.user_b_id',
          'conversations.id as conversation_id',
        ])
        .where('messages.id', '=', messageId)
        .where('messages.deleted_at', 'is', null)
        .executeTakeFirst();

      if (!message) {
        return reply.code(404).send({ error: 'Message not found' });
      }

      // Verify the reporting user is part of the conversation
      const isParticipant = message.user_a_id === userId || message.user_b_id === userId;

      if (!isParticipant) {
        return reply.code(403).send({ error: 'Unauthorized to report this message' });
      }

      // The reported user is the sender of the message
      const reportedUserId = message.sender_id as UserId;

      if (reportedUserId === userId) {
        return reply.code(400).send({ error: 'Cannot report your own message' });
      }

      // Capture device info for AC3
      const deviceInfo = {
        timestamp: new Date().toISOString(),
        headers: request.headers,
      };
      const ipAddress = request.ip;
      const userAgent = request.headers['user-agent'];

      const result = await moderationService.createUserReport({
        reporterId: userId,
        reportedUserId,
        reportType: request.body.reportType,
        description: request.body.description,
        contextType: 'message',
        contextId: messageId,
        messageIds: [messageId], // AC3: Store message ID for evidence
        screenshotUrls: request.body.screenshotUrls,
        deviceInfo,
        ipAddress,
        userAgent,
      });

      return reply.send({
        reportId: result.reportId,
        severityScore: result.severityScore,
        status: 'pending' as const,
        userBlocked: result.userBlocked,
      });
    },
  );

  // Report a spice message
  fastify.post<{ Body: CreateReportRequest; Reply: CreateReportResponse }>(
    '/spice-messages/:spiceMessageId/report',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { spiceMessageId } = request.params as { spiceMessageId: string };

      // Get spice message details
      const spiceMessage = await db
        .selectFrom('spice_messages')
        .select(['sender_id', 'recipient_id'])
        .where('id', '=', spiceMessageId)
        .executeTakeFirst();

      if (!spiceMessage) {
        return reply.code(404).send({ error: 'Spice message not found' });
      }

      // Verify the reporting user is the recipient
      if (spiceMessage.recipient_id !== userId) {
        return reply.code(403).send({ error: 'Unauthorized to report this spice message' });
      }

      const reportedUserId = spiceMessage.sender_id as UserId;

      // Capture device info for AC3
      const deviceInfo = {
        timestamp: new Date().toISOString(),
        headers: request.headers,
      };
      const ipAddress = request.ip;
      const userAgent = request.headers['user-agent'];

      const result = await moderationService.createUserReport({
        reporterId: userId,
        reportedUserId,
        reportType: request.body.reportType,
        description: request.body.description,
        contextType: 'spice_message',
        contextId: spiceMessageId,
        messageIds: [spiceMessageId], // Store spice message ID for evidence
        screenshotUrls: request.body.screenshotUrls,
        deviceInfo,
        ipAddress,
        userAgent,
      });

      return reply.send({
        reportId: result.reportId,
        severityScore: result.severityScore,
        status: 'pending' as const,
        userBlocked: result.userBlocked,
      });
    },
  );

  // Get user's moderation status
  fastify.get<{ Reply: UserModerationStatus }>(
    '/users/:userId/status',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };

      // Check if user is requesting their own status or is admin
      if (request.user.id !== userId && !request.user.isAdmin) {
        throw fastify.httpErrors.forbidden('Forbidden');
      }

      const [sanctions, history] = await Promise.all([
        moderationService.checkUserSanctions(userId as UserId),
        moderationService.getUserReportHistory(userId as UserId),
      ]);

      return reply.send({
        isSuspended: sanctions.isSuspended,
        suspendedUntil: sanctions.suspendedUntil,
        activeRestrictions: sanctions.activeRestrictions,
        sanctions: history.sanctions.map((s) => ({
          id: s.type as any, // TODO: fix when we have sanction IDs
          sanctionType: s.type as any,
          reason: s.reason,
          issuedAt: s.issuedAt,
          endsAt: s.endsAt,
        })),
        trustScore: history.trustScore,
        reportsAgainst: history.reportsAgainst,
        reportsFiled: history.reportsFiled,
      });
    },
  );

  // Admin routes
  fastify.register(async (adminRoutes) => {
    adminRoutes.addHook('onRequest', async (request, reply) => {
      await fastify.authenticate(request);
      if (!request.user.isAdmin) {
        return reply.code(403).send({ error: 'Admin access required' });
      }
    });

    // Get moderation queue
    adminRoutes.get<{
      Querystring: GetModerationQueueRequest;
      Reply: GetModerationQueueResponse;
    }>('/queue', async (request, reply) => {
      const items = await moderationService.getModerationQueue(
        request.query.status,
        request.query.limit,
      );

      return reply.send({
        items,
        total: items.length,
      });
    });

    // Resolve moderation item
    adminRoutes.post<{ Body: ResolveModerationRequest }>(
      '/queue/:moderationId/resolve',
      async (request, reply) => {
        const { moderationId } = request.params as { moderationId: string };
        const adminId = request.user.id;

        await moderationService.resolveModerationItem(
          moderationId as ModerationId,
          request.body.resolution,
          request.body.notes,
          adminId,
        );

        return reply.send({ success: true });
      },
    );

    // Apply sanction
    adminRoutes.post('/sanctions', async (request, reply) => {
      const adminId = request.user.id;
      const body = request.body as any;

      const sanctionId = await moderationService.applySanction({
        ...body,
        issuedBy: adminId,
      });

      return reply.send({ sanctionId });
    });
  });

  // Photo moderation (mock for now)
  fastify.post<{ Body: PhotoModerationRequest; Reply: PhotoModerationResponse }>(
    '/photos/moderate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Mock AI results for now
      const mockAiResults = {
        provider: 'mock',
        nudityScore: 0.1,
        violenceScore: 0.05,
        explicitScore: 0.02,
        faceCount: 1,
      };

      const result = await moderationService.moderatePhoto(
        userId,
        request.body.photoUrl,
        mockAiResults,
      );

      return reply.send(result);
    },
  );
};

export default moderationRoutes;
