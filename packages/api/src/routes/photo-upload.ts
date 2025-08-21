import { FastifyPluginAsync } from 'fastify';
import { PhotoUploadService } from '../services/photo-upload.service';
import { AnalyticsService } from '../services/analytics.service';
import type { UserId } from '@pepper/shared';

const photoUploadService = new PhotoUploadService();
const analyticsService = new AnalyticsService();

interface PresignedUploadRequest {
  photoSlot: number;
}

interface PresignedUploadResponse {
  uploadUrl: string;
  photoId: string;
  expiresAt: string;
}

interface ProcessPhotoRequest {
  photoId: string;
}

interface ProcessPhotoResponse {
  photoId: string;
  url: string;
  thumbnailUrl: string;
  moderationStatus: string;
}

interface ReorderPhotosRequest {
  photoIds: string[];
}

interface PhotoResponse {
  id: string;
  slot: number;
  url: string;
  thumbnailUrl: string;
  moderationStatus: string;
}

const photoUploadRoutes: FastifyPluginAsync = async (fastify) => {
  // Get presigned upload URL
  fastify.post<{ Body: PresignedUploadRequest; Reply: PresignedUploadResponse }>(
    '/presigned',
    {
      onRequest: [fastify.authenticate],
      preHandler: [
        async (request, reply) => {
          // Check if user has Pepper+ for additional photo slots
          const { photoSlot } = request.body;
          if (photoSlot > 6) {
            const hasPepperPlus = await fastify.db
              .selectFrom('pepper_plus_subscriptions')
              .select('id')
              .where('user_id', '=', request.user.id)
              .where('status', '=', 'active')
              .executeTakeFirst();

            if (!hasPepperPlus) {
              return reply.code(403).send({
                error: 'Pepper+ subscription required for more than 6 photos',
              });
            }
          }
        },
      ],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoSlot } = request.body;

      if (photoSlot < 1 || photoSlot > 9) {
        return reply.code(400).send({ error: 'Invalid photo slot' });
      }

      const presignedData = await photoUploadService.createPresignedUpload(userId, photoSlot);

      // Track analytics
      await analyticsService.trackEvent({
        userId,
        eventName: 'photo_upload_started',
        properties: {
          photoSlot,
          photoId: presignedData.photoId,
        },
      });

      return reply.send({
        ...presignedData,
        expiresAt: presignedData.expiresAt.toISOString(),
      });
    },
  );

  // Process uploaded photo
  fastify.post<{ Body: ProcessPhotoRequest; Reply: ProcessPhotoResponse }>(
    '/process',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoId } = request.body;

      // Verify photo belongs to user
      const photo = await fastify.db
        .selectFrom('user_photos')
        .select('id')
        .where('id', '=', photoId)
        .where('user_id', '=', userId)
        .where('status', '=', 'uploading')
        .executeTakeFirst();

      if (!photo) {
        return reply.code(404).send({ error: 'Photo not found' });
      }

      const result = await photoUploadService.processUploadedPhoto(userId, photoId);

      // Track analytics
      await analyticsService.trackEvent({
        userId,
        eventName: 'photo_processed',
        properties: {
          photoId,
          moderationStatus: result.moderationStatus,
        },
      });

      return reply.send(result);
    },
  );

  // Get user photos
  fastify.get<{ Reply: PhotoResponse[] }>(
    '/',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const photos = await photoUploadService.getUserPhotos(userId);
      return reply.send(photos);
    },
  );

  // Delete photo
  fastify.delete<{ Params: { photoId: string } }>(
    '/:photoId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoId } = request.params;

      await photoUploadService.deletePhoto(userId, photoId);

      // Track analytics
      await analyticsService.trackEvent({
        userId,
        eventName: 'photo_deleted',
        properties: { photoId },
      });

      return reply.send({ success: true });
    },
  );

  // Reorder photos
  fastify.post<{ Body: ReorderPhotosRequest }>(
    '/reorder',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { photoIds } = request.body;

      if (!Array.isArray(photoIds) || photoIds.length === 0) {
        return reply.code(400).send({ error: 'Invalid photo IDs' });
      }

      await photoUploadService.reorderPhotos(userId, photoIds);

      // Track analytics
      await analyticsService.trackEvent({
        userId,
        eventName: 'photos_reordered',
        properties: {
          photoCount: photoIds.length,
          newOrder: photoIds,
        },
      });

      return reply.send({ success: true });
    },
  );

  // Get photo upload stats (admin)
  fastify.get(
    '/stats',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      const stats = await fastify.db
        .selectFrom('user_photos')
        .select([
          fastify.db.fn.count('id').as('totalPhotos'),
          fastify.db.fn
            .count(fastify.db.fn('id').filter((eb) => eb('status', '=', 'active')))
            .as('activePhotos'),
          fastify.db.fn
            .count(fastify.db.fn('id').filter((eb) => eb('moderation_status', '=', 'pending')))
            .as('pendingModeration'),
          fastify.db.fn
            .count(fastify.db.fn('id').filter((eb) => eb('moderation_status', '=', 'rejected')))
            .as('rejectedPhotos'),
        ])
        .executeTakeFirst();

      return reply.send({
        totalPhotos: Number(stats?.totalPhotos || 0),
        activePhotos: Number(stats?.activePhotos || 0),
        pendingModeration: Number(stats?.pendingModeration || 0),
        rejectedPhotos: Number(stats?.rejectedPhotos || 0),
      });
    },
  );
};

export default photoUploadRoutes;
