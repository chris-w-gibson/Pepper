import type { FastifyPluginAsync } from 'fastify';
import { ProfileService } from '../services/profile.service';
import type { UserId } from '@pepper/shared';
import {
  updateProfileSchema,
  deletePhotoSchema,
  type GetProfileResponse,
  type UpdateProfileRequest,
  type UpdateProfileResponse,
  type DeletePhotoRequest,
  type DeletePhotoResponse,
  type UploadPhotoResponse,
} from '@pepper/api-types';

const profileRoutes: FastifyPluginAsync = async (fastify) => {
  const profileService = new ProfileService();

  // Get current user's profile
  fastify.get<{ Reply: GetProfileResponse }>(
    '/profile',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id;

      try {
        const profile = await profileService.getProfile(userId as UserId);
        return { profile };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.notFound('Profile not found');
      }
    },
  );

  // Get another user's profile
  fastify.get<{ Params: { userId: string }; Reply: GetProfileResponse }>(
    '/profile/:userId',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { userId } = request.params;

      try {
        const profile = await profileService.getProfile(userId as UserId);

        // For other users, don't expose pepper balance
        profile.pepperBalance = 0;

        return { profile };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.notFound('Profile not found');
      }
    },
  );

  // Update profile
  fastify.put<{ Body: UpdateProfileRequest; Reply: UpdateProfileResponse }>(
    '/profile',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: updateProfileSchema,
      },
    },
    async (request, reply) => {
      const userId = request.user!.id;
      const updates = request.body;

      try {
        const profileCompleteness = await profileService.updateProfile(userId, updates);

        return {
          success: true,
          profileCompleteness,
        };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to update profile');
      }
    },
  );

  // Upload photo (placeholder - in production, this would handle file uploads)
  fastify.post<{ Reply: UploadPhotoResponse }>(
    '/profile/photo',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id;

      // In production, this would:
      // 1. Accept multipart/form-data
      // 2. Upload to S3/Cloudinary
      // 3. Return the URL

      // For now, we'll simulate with a placeholder URL
      const mockPhotoUrl = `https://pepper-photos.s3.amazonaws.com/${userId}/${Date.now()}.jpg`;

      try {
        const photoUrls = await profileService.addPhoto(userId, mockPhotoUrl);

        return {
          photoUrl: mockPhotoUrl,
          photoUrls,
        };
      } catch (error) {
        if ((error as Error).message.includes('Maximum')) {
          throw fastify.httpErrors.badRequest((error as Error).message);
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to upload photo');
      }
    },
  );

  // Delete photo
  fastify.delete<{ Body: DeletePhotoRequest; Reply: DeletePhotoResponse }>(
    '/profile/photo',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: deletePhotoSchema,
      },
    },
    async (request, reply) => {
      const userId = request.user!.id;
      const { photoUrl } = request.body;

      try {
        const photoUrls = await profileService.removePhoto(userId, photoUrl);

        return {
          success: true,
          photoUrls,
        };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to delete photo');
      }
    },
  );
};

export default profileRoutes;
