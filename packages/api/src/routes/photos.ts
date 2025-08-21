import { FastifyPluginAsync } from 'fastify';
import { PhotoModerationService } from '../services/photo-moderation.service';
import { ModerationService } from '../services/moderation.service';
import type { UserId } from '@pepper/shared';

const photoModerationService = new PhotoModerationService();
const moderationService = new ModerationService();

interface ModeratePhotoRequest {
  photoUrl: string;
}

interface ModeratePhotoResponse {
  approved: boolean;
  requiresManualReview: boolean;
  reason?: string;
  violationCount?: number;
  canUploadAgainAt?: string;
}

interface AppealPhotoRequest {
  photoUrl: string;
  appealReason: string;
}

interface AppealPhotoResponse {
  appealId: string;
  estimatedReviewTime: string;
}

interface PhotoUploadStatusResponse {
  canUpload: boolean;
  reason?: string;
  unlocksAt?: string;
  violationCount: number;
}

const photoRoutes: FastifyPluginAsync = async (fastify) => {
  // Moderate a single photo
  fastify.post<{ Body: ModeratePhotoRequest; Reply: ModeratePhotoResponse }>(
    '/moderate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoUrl } = request.body;

      const result = await photoModerationService.moderateProfilePhoto(userId, photoUrl);

      return reply.send({
        approved: result.approved,
        requiresManualReview: result.requiresManualReview,
        reason: result.reason,
        violationCount: result.violationCount,
        canUploadAgainAt: result.canUploadAgainAt?.toISOString(),
      });
    },
  );

  // Moderate multiple photos
  fastify.post<{ Body: { photoUrls: string[] }; Reply: ModeratePhotoResponse[] }>(
    '/moderate/batch',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoUrls } = request.body;

      if (!photoUrls || photoUrls.length === 0) {
        return reply.code(400).send({ error: 'No photo URLs provided' });
      }

      if (photoUrls.length > 10) {
        return reply.code(400).send({ error: 'Maximum 10 photos can be moderated at once' });
      }

      const results = await photoModerationService.moderateMultiplePhotos(userId, photoUrls);

      return reply.send(
        results.map((result) => ({
          approved: result.approved,
          requiresManualReview: result.requiresManualReview,
          reason: result.reason,
          violationCount: result.violationCount,
          canUploadAgainAt: result.canUploadAgainAt?.toISOString(),
        })),
      );
    },
  );

  // Appeal a photo moderation decision (AC3)
  fastify.post<{ Body: AppealPhotoRequest; Reply: AppealPhotoResponse }>(
    '/appeal',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoUrl, appealReason } = request.body;

      if (!appealReason || appealReason.length < 10) {
        return reply.code(400).send({ error: 'Please provide a detailed appeal reason' });
      }

      try {
        const result = await moderationService.appealPhotoModeration(
          userId,
          photoUrl,
          appealReason,
        );

        return reply.send({
          appealId: result.appealId,
          estimatedReviewTime: result.estimatedReviewTime.toISOString(),
        });
      } catch (error) {
        if (error instanceof Error) {
          return reply.code(400).send({ error: error.message });
        }
        throw error;
      }
    },
  );

  // Check if user can upload photos
  fastify.get<{ Reply: PhotoUploadStatusResponse }>(
    '/upload-status',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const status = await photoModerationService.canUserUploadPhotos(userId);

      return reply.send({
        canUpload: status.canUpload,
        reason: status.reason,
        unlocksAt: status.unlocksAt?.toISOString(),
        violationCount: status.violationCount,
      });
    },
  );

  // Get photo moderation history
  fastify.get(
    '/moderation-history',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { limit = 10 } = request.query as { limit?: number };

      const history = await photoModerationService.getPhotoModerationHistory(userId, Number(limit));

      return reply.send({ history });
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

    // Review a photo moderation appeal
    adminRoutes.post('/review', async (request, reply) => {
      const { photoUrl, approved, reviewNotes } = request.body as {
        photoUrl: string;
        approved: boolean;
        reviewNotes: string;
      };
      const reviewerId = request.user.id;

      await moderationService.reviewPhotoModeration(photoUrl, approved, reviewNotes, reviewerId);

      return reply.send({ success: true });
    });

    // Get photo moderation statistics
    adminRoutes.get('/stats', async (request, reply) => {
      const stats = await photoModerationService.getPhotoModerationStats();
      return reply.send(stats);
    });
  });
};

export default photoRoutes;
