import { FastifyPluginAsync } from 'fastify';
import { SubscriptionManagementService } from '../services/subscription-management.service';
import { PurchaseService } from '../services/purchase.service';
import type { UserId } from '@pepper/shared';

const subscriptionManagementService = new SubscriptionManagementService();
const purchaseService = new PurchaseService();

interface CancelSubscriptionRequest {
  reason?: string;
}

interface WinBackOfferResponse {
  hasOffer: boolean;
  offer?: {
    discountPercentage: number;
    discountedPrice: number;
    offerExpiresAt: string;
    message: string;
  };
}

const subscriptionManagementRoutes: FastifyPluginAsync = async (fastify) => {
  // US-029 AC3: Cancel subscription (benefits remain active until period_end)
  fastify.post<{ Body: CancelSubscriptionRequest }>(
    '/cancel',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { reason } = request.body;

      const result = await subscriptionManagementService.handleSubscriptionCancellation(
        userId,
        reason,
      );

      if (!result.success) {
        return reply.code(400).send({ error: result.message });
      }

      return reply.send({
        success: true,
        message: result.message,
        benefitsActiveUntil: result.subscription?.end_date,
      });
    },
  );

  // US-029 AC4: Get win-back offer for lapsed users
  fastify.get<{ Reply: WinBackOfferResponse }>(
    '/win-back-offer',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const offer = await subscriptionManagementService.getWinBackOffer(userId);

      if (!offer) {
        return reply.send({ hasOffer: false });
      }

      return reply.send({
        hasOffer: true,
        offer: {
          ...offer,
          offerExpiresAt: offer.offerExpiresAt.toISOString(),
        },
      });
    },
  );

  // Apply win-back offer
  fastify.post<{ Body: { platform: 'apple' | 'google'; receipt: string } }>(
    '/apply-win-back',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { platform, receipt } = request.body;

      // Verify user is eligible for win-back
      const offer = await subscriptionManagementService.getWinBackOffer(userId);
      if (!offer) {
        return reply.code(400).send({ error: 'No win-back offer available' });
      }

      // Process discounted purchase
      // In real implementation, the receipt would include the discounted price
      const purchaseData = {
        userId,
        productId: 'com.pepper.plus.annual.winback',
        platform,
        receipt,
        price: offer.discountedPrice,
        currency: 'USD',
        transactionId: `winback_${Date.now()}`,
      };

      const result = await purchaseService.validatePurchase(purchaseData);

      if (!result.isValid) {
        return reply.code(400).send({ error: result.error });
      }

      // Track win-back conversion
      await fastify.db
        .insertInto('analytics_events')
        .values({
          user_id: userId,
          event_name: 'win_back_conversion',
          event_properties: {
            discountPercentage: offer.discountPercentage,
            discountedPrice: offer.discountedPrice,
          },
        })
        .execute();

      return reply.send({
        success: true,
        subscription: result.subscriptionDetails,
      });
    },
  );

  // Webhook handler for subscription events from payment processors
  fastify.post<{ Body: any }>('/webhook/:platform', async (request, reply) => {
    const { platform } = request.params as { platform: 'apple' | 'google' };
    const webhookData = request.body;

    try {
      // Verify webhook signature (platform-specific)
      // TODO: Implement signature verification

      // Handle different event types
      switch (webhookData.type || webhookData.notification_type) {
        case 'subscription.renewed':
        case 'DID_RENEW':
          const subscriptionId = webhookData.subscriptionId || webhookData.auto_renew_product_id;
          await subscriptionManagementService.handleSubscriptionRenewal(subscriptionId);
          break;

        case 'subscription.failed':
        case 'DID_FAIL_TO_RENEW':
          await subscriptionManagementService.handleRenewalFailure(
            webhookData.subscriptionId,
            webhookData.error || 'Payment failed',
          );
          break;

        case 'subscription.cancelled':
        case 'CANCEL':
          // Already handled through in-app cancellation
          break;

        case 'subscription.expired':
        case 'EXPIRED':
          await subscriptionManagementService.processExpiredSubscriptions();
          break;
      }

      return reply.send({ received: true });
    } catch (error) {
      console.error(`${platform} webhook error:`, error);
      return reply.code(500).send({ error: 'Webhook processing failed' });
    }
  });

  // Admin: Send win-back campaign
  fastify.post(
    '/admin/send-win-back-campaign',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      await subscriptionManagementService.sendWinBackCampaign();
      return reply.send({ success: true, message: 'Win-back campaign sent' });
    },
  );

  // Admin: Send renewal reminders
  fastify.post(
    '/admin/send-renewal-reminders',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      await subscriptionManagementService.sendRenewalReminders();
      return reply.send({ success: true, message: 'Renewal reminders sent' });
    },
  );

  // Admin: Process expired subscriptions
  fastify.post(
    '/admin/process-expired',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (request, reply) => {
      await subscriptionManagementService.processExpiredSubscriptions();
      return reply.send({ success: true, message: 'Expired subscriptions processed' });
    },
  );
};

export default subscriptionManagementRoutes;
