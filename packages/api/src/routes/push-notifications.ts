import type { FastifyPluginAsync } from 'fastify';
import { PushNotificationService } from '../services/push-notification.service';
import { NotificationService } from '../services/notification.service';
import type { UserId } from '@pepper/shared';

const pushService = new PushNotificationService();
const notificationService = new NotificationService();

interface RegisterPushTokenRequest {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android';
}

interface UpdateNotificationPreferencesRequest {
  push?: boolean;
  email?: boolean;
  sms?: boolean;
  streak_notifications?: boolean;
  match_notifications?: boolean;
  message_notifications?: boolean;
  pepper_notifications?: boolean;
  achievement_notifications?: boolean;
  review_notifications?: boolean;
}

const pushNotificationRoutes: FastifyPluginAsync = async (fastify) => {
  // Register push token
  fastify.post<{ Body: RegisterPushTokenRequest }>(
    '/push-token',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const { token, deviceId, platform } = request.body;

      try {
        await pushService.registerPushToken(userId, token, deviceId, platform);

        return reply.send({
          success: true,
          message: 'Push token registered successfully',
        });
      } catch (error) {
        if ((error as Error).message.includes('Invalid Expo push token')) {
          return reply.code(400).send({
            error: 'Invalid push token format',
          });
        }

        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to register push token');
      }
    },
  );

  // Unregister push token
  fastify.delete<{ Params: { deviceId: string } }>(
    '/push-token/:deviceId',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const { deviceId } = request.params;

      await pushService.unregisterPushToken(userId, deviceId);

      return reply.send({
        success: true,
        message: 'Push token unregistered successfully',
      });
    },
  );

  // Get notification preferences
  fastify.get(
    '/preferences',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const user = await fastify.db
        .selectFrom('users')
        .select('notification_preferences')
        .where('id', '=', userId)
        .executeTakeFirst();

      const defaultPreferences = {
        push: true,
        email: true,
        sms: false,
        streak_notifications: true,
        match_notifications: true,
        message_notifications: true,
        pepper_notifications: true,
        achievement_notifications: true,
        review_notifications: true,
      };

      return reply.send({
        preferences: user?.notification_preferences || defaultPreferences,
      });
    },
  );

  // Update notification preferences
  fastify.put<{ Body: UpdateNotificationPreferencesRequest }>(
    '/preferences',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const updates = request.body;

      // Get current preferences
      const user = await fastify.db
        .selectFrom('users')
        .select('notification_preferences')
        .where('id', '=', userId)
        .executeTakeFirst();

      const currentPreferences = user?.notification_preferences || {};
      const updatedPreferences = {
        ...currentPreferences,
        ...updates,
      };

      await notificationService.updateNotificationPreferences(userId, updatedPreferences);

      return reply.send({
        success: true,
        preferences: updatedPreferences,
      });
    },
  );

  // Test push notification (dev only)
  if (process.env.NODE_ENV !== 'production') {
    fastify.post(
      '/test',
      {
        onRequest: [fastify.authenticate],
      },
      async (request, reply) => {
        const userId = request.user.id as UserId;

        await pushService.sendPushNotification({
          userId,
          title: 'Test Notification',
          body: 'This is a test push notification from Pepper! 🌶️',
          data: {
            type: 'test',
            timestamp: new Date().toISOString(),
          },
        });

        return reply.send({
          success: true,
          message: 'Test notification sent',
        });
      },
    );
  }

  // Update badge count
  fastify.post<{ Body: { count: number } }>(
    '/badge',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id as UserId;
      const { count } = request.body;

      await pushService.updateBadgeCount(userId, count);

      return reply.send({
        success: true,
      });
    },
  );
};

export default pushNotificationRoutes;
