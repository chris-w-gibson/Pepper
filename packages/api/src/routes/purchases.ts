import { FastifyPluginAsync } from 'fastify';
import { PurchaseService } from '../services/purchase.service';
import type { UserId } from '@pepper/shared';

const purchaseService = new PurchaseService();

interface ValidatePurchaseRequest {
  productId: string;
  platform: 'apple' | 'google';
  receipt: string;
  price: number;
  currency: string;
  transactionId: string;
}

interface ValidatePurchaseResponse {
  success: boolean;
  subscription?: {
    planType: 'monthly' | 'annual';
    status: 'active' | 'trial';
    expiresAt: string;
    isTrialUsed: boolean;
  };
  error?: string;
  newToken?: string;
}

interface GetSubscriptionResponse {
  hasActiveSubscription: boolean;
  subscription?: {
    planType: 'monthly' | 'annual';
    status: 'active' | 'cancelled' | 'expired' | 'trial';
    startDate: string;
    endDate: string;
    nextRenewalDate?: string;
    price: number;
    currency: string;
  };
}

interface GetPricingResponse {
  monthly: {
    price: number;
    currency: string;
    productId: string;
  };
  annual: {
    price: number;
    currency: string;
    productId: string;
    savings: number;
  };
  trial: {
    duration: number;
    eligible: boolean;
  };
}

const purchaseRoutes: FastifyPluginAsync = async (fastify) => {
  // Get pricing configuration (AC1: Prices from remote config)
  fastify.get<{ Reply: GetPricingResponse }>('/pricing', async (request, reply) => {
    const pricing = await purchaseService.getPricingConfig();

    // Check trial eligibility if user is authenticated
    let trialEligible = true;
    if (request.headers.authorization) {
      try {
        await fastify.authenticate(request);
        trialEligible = await purchaseService.checkTrialEligibility(request.user.id);
      } catch {
        // Not authenticated, show default pricing
      }
    }

    return reply.send({
      ...pricing,
      trial: {
        ...pricing.trial,
        eligible: trialEligible,
      },
    });
  });

  // Validate and process purchase (AC2: Backend verifies and issues JWT)
  fastify.post<{ Body: ValidatePurchaseRequest; Reply: ValidatePurchaseResponse }>(
    '/validate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const purchaseData = {
        userId,
        ...request.body,
      };

      const result = await purchaseService.validatePurchase(purchaseData);

      if (!result.isValid) {
        // AC3: Errors display clear retry guidance
        let errorMessage = result.error || 'Purchase validation failed';
        if (result.error?.includes('region blocked')) {
          errorMessage = 'Pepper+ is not available in your region. Please check back later.';
        } else if (result.error?.includes('payment declined')) {
          errorMessage = 'Payment was declined. Please check your payment method and try again.';
        }

        return reply.code(400).send({
          success: false,
          error: errorMessage,
        });
      }

      // Generate new JWT with pepper_plus claim
      const newToken = await purchaseService.generateUpdatedJWT(userId, true);

      return reply.send({
        success: true,
        subscription: result.subscriptionDetails
          ? {
              planType: result.subscriptionDetails.planType,
              status: result.subscriptionDetails.status as 'active' | 'trial',
              expiresAt: result.subscriptionDetails.endDate.toISOString(),
              isTrialUsed: result.subscriptionDetails.isTrialUsed,
            }
          : undefined,
        newToken, // AC2: Return signed JWT with pepper_plus: true
      });
    },
  );

  // Get current subscription status (AC2: App shows renewal date, price, plan)
  fastify.get<{ Reply: GetSubscriptionResponse }>(
    '/subscription',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const subscription = await purchaseService.getActiveSubscription(userId);

      if (!subscription) {
        return reply.send({
          hasActiveSubscription: false,
        });
      }

      return reply.send({
        hasActiveSubscription: true,
        subscription: {
          planType: subscription.planType,
          status: subscription.status,
          startDate: subscription.startDate.toISOString(),
          endDate: subscription.endDate.toISOString(),
          nextRenewalDate: subscription.nextRenewalDate?.toISOString(),
          price: subscription.price,
          currency: subscription.currency,
        },
      });
    },
  );

  // Check trial eligibility (AC4: Trial eligibility enforced server-side)
  fastify.get(
    '/trial-eligibility',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const isEligible = await purchaseService.checkTrialEligibility(userId);

      return reply.send({
        eligible: isEligible,
        duration: 7, // 7-day trial
      });
    },
  );

  // US-029 AC1: "Manage Plan" deep-links to native store subscription settings
  fastify.get(
    '/manage-subscription-url',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const subscription = await purchaseService.getActiveSubscription(userId);

      if (!subscription) {
        return reply.code(404).send({ error: 'No active subscription found' });
      }

      const platform = subscription.platform;
      let manageUrl = '';

      if (platform === 'apple') {
        // Deep link to iOS subscription management
        manageUrl = 'https://apps.apple.com/account/subscriptions';
      } else if (platform === 'google') {
        // Deep link to Google Play subscription management
        manageUrl = 'https://play.google.com/store/account/subscriptions';
      }

      return reply.send({
        platform,
        manageUrl,
        deepLinkUrl: `pepper://manage-subscription?platform=${platform}`,
      });
    },
  );

  // US-029 AC2: App shows next renewal date, price, and plan tier
  fastify.get(
    '/subscription-details',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const subscription = await purchaseService.getActiveSubscription(userId);

      if (!subscription) {
        return reply.send({
          hasSubscription: false,
          winBackOffer: {
            eligible: true,
            discountPercentage: 20,
            discountedPrice: 71.99, // 20% off annual
            message: 'Come back to Pepper+! Get 20% off annual plan',
          },
        });
      }

      // AC3: If cancelled, benefits remain active until period_end
      const isCancelled = subscription.status === 'cancelled';
      const benefitsActiveUntil = subscription.endDate;

      return reply.send({
        hasSubscription: true,
        planType: subscription.planType,
        planTier: subscription.planType === 'annual' ? 'Pepper+ Annual' : 'Pepper+ Monthly',
        status: subscription.status,
        price: subscription.price,
        currency: subscription.currency,
        nextRenewalDate: !isCancelled ? subscription.nextRenewalDate?.toISOString() : undefined,
        benefitsActiveUntil: benefitsActiveUntil.toISOString(),
        isCancelled,
        canResubscribe: isCancelled,
        platform: subscription.platform,
      });
    },
  );

  // Cancel subscription (for testing - actual cancellation happens through store)
  fastify.post(
    '/cancel',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const subscription = await purchaseService.getActiveSubscription(userId);

      if (!subscription) {
        return reply.code(404).send({ error: 'No active subscription found' });
      }

      // Mark as cancelled but keep benefits until end date
      await purchaseService.handleSubscriptionWebhook(subscription.platform, {
        userId,
        eventType: 'cancelled',
        subscriptionId: subscription.transactionId,
      });

      return reply.send({
        cancelled: true,
        benefitsActiveUntil: subscription.endDate.toISOString(),
      });
    },
  );

  // Webhook endpoints for subscription lifecycle events
  fastify.post('/webhook/apple', async (request, reply) => {
    // Verify webhook signature
    // TODO: Implement Apple webhook signature verification

    try {
      await purchaseService.handleSubscriptionWebhook('apple', request.body);
      return reply.send({ success: true });
    } catch (error) {
      console.error('Apple webhook error:', error);
      return reply.code(500).send({ error: 'Webhook processing failed' });
    }
  });

  fastify.post('/webhook/google', async (request, reply) => {
    // Verify webhook signature
    // TODO: Implement Google webhook signature verification

    try {
      await purchaseService.handleSubscriptionWebhook('google', request.body);
      return reply.send({ success: true });
    } catch (error) {
      console.error('Google webhook error:', error);
      return reply.code(500).send({ error: 'Webhook processing failed' });
    }
  });
};

export default purchaseRoutes;
