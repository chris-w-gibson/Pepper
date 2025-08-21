import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import { IAPValidationService } from './iap-validation.service';
import { PushNotificationService } from './push-notification.service';
import { EmailService } from './email.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface SubscriptionManagementResult {
  success: boolean;
  message?: string;
  subscription?: any;
}

export interface WinBackOffer {
  eligible: boolean;
  discountPercentage: number;
  discountedPrice: number;
  offerExpiresAt: Date;
  message: string;
}

export class SubscriptionManagementService {
  private iapValidationService: IAPValidationService;
  private pushNotificationService: PushNotificationService;
  private emailService: EmailService;

  constructor() {
    this.iapValidationService = new IAPValidationService();
    this.pushNotificationService = new PushNotificationService();
    this.emailService = new EmailService();
  }

  // US-029 AC1: Handle subscription renewal
  async handleSubscriptionRenewal(
    subscriptionId: string,
    trx: KyselyDatabase = db,
  ): Promise<SubscriptionManagementResult> {
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .selectAll()
      .where('id', '=', subscriptionId)
      .executeTakeFirst();

    if (!subscription) {
      return { success: false, message: 'Subscription not found' };
    }

    // Calculate new period dates
    const currentEnd = new Date(subscription.end_date);
    const newStart = new Date(currentEnd);
    const newEnd = new Date(currentEnd);

    if (subscription.plan_type === 'monthly') {
      newEnd.setMonth(newEnd.getMonth() + 1);
    } else {
      newEnd.setFullYear(newEnd.getFullYear() + 1);
    }

    // Update subscription
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        start_date: newStart,
        end_date: newEnd,
        current_period_end: newEnd,
        renewal_failed: false,
        updated_at: new Date(),
      })
      .where('id', '=', subscriptionId)
      .execute();

    // Send renewal confirmation
    await this.sendRenewalNotification(subscription.user_id as UserId, {
      planType: subscription.plan_type,
      nextRenewalDate: newEnd,
      price: subscription.price,
      currency: subscription.currency,
    });

    return { success: true, subscription: { ...subscription, end_date: newEnd } };
  }

  // US-029 AC3: Handle cancellation - benefits remain until period_end
  async handleSubscriptionCancellation(
    userId: UserId,
    reason?: string,
    trx: KyselyDatabase = db,
  ): Promise<SubscriptionManagementResult> {
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .selectAll()
      .where('user_id', '=', userId)
      .where('status', 'in', ['active', 'trial'])
      .executeTakeFirst();

    if (!subscription) {
      return { success: false, message: 'No active subscription found' };
    }

    // Mark as cancelled but keep active until end date
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        status: 'cancelled',
        cancelled_at: new Date(),
        updated_at: new Date(),
      })
      .where('id', '=', subscription.id)
      .execute();

    // Log cancellation reason for analytics
    if (reason) {
      await trx
        .insertInto('analytics_events')
        .values({
          user_id: userId,
          event_name: 'subscription_cancelled',
          event_properties: {
            reason,
            planType: subscription.plan_type,
            daysRemaining: Math.ceil(
              (new Date(subscription.end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
            ),
          },
        })
        .execute();
    }

    // Send cancellation confirmation
    await this.sendCancellationNotification(userId, {
      benefitsActiveUntil: subscription.end_date,
      planType: subscription.plan_type,
    });

    return {
      success: true,
      message: `Your subscription has been cancelled. You'll continue to have access to Pepper+ features until ${new Date(
        subscription.end_date,
      ).toLocaleDateString()}.`,
      subscription,
    };
  }

  // US-029 AC4: Win-back campaigns for lapsed users
  async getWinBackOffer(userId: UserId, trx: KyselyDatabase = db): Promise<WinBackOffer | null> {
    // Check if user had a previous subscription
    const previousSubscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['id', 'cancelled_at', 'end_date', 'plan_type'])
      .where('user_id', '=', userId)
      .where('status', 'in', ['cancelled', 'expired'])
      .orderBy('end_date', 'desc')
      .executeTakeFirst();

    if (!previousSubscription) {
      return null;
    }

    // Check if eligible for win-back (cancelled/expired within last 90 days)
    const daysSinceLapse = Math.floor(
      (Date.now() - new Date(previousSubscription.end_date).getTime()) / (1000 * 60 * 60 * 24),
    );

    if (daysSinceLapse > 90) {
      return null;
    }

    // Calculate discount based on time since lapse
    let discountPercentage = 0;
    if (daysSinceLapse <= 7) {
      discountPercentage = 30; // 30% off for immediate win-back
    } else if (daysSinceLapse <= 30) {
      discountPercentage = 20; // 20% off within a month
    } else {
      discountPercentage = 10; // 10% off after a month
    }

    const annualPrice = 89.99;
    const discountedPrice = annualPrice * (1 - discountPercentage / 100);
    const offerExpiresAt = new Date();
    offerExpiresAt.setDate(offerExpiresAt.getDate() + 7); // Offer valid for 7 days

    return {
      eligible: true,
      discountPercentage,
      discountedPrice,
      offerExpiresAt,
      message: `Welcome back! Get ${discountPercentage}% off Pepper+ Annual plan`,
    };
  }

  // Send win-back campaign emails/push notifications
  async sendWinBackCampaign(trx: KyselyDatabase = db): Promise<void> {
    // Find users who cancelled/expired in the last 90 days
    const lapsedUsers = await trx
      .selectFrom('pepper_plus_subscriptions as s')
      .innerJoin('users as u', 's.user_id', 'u.id')
      .select(['u.id', 'u.email', 's.end_date', 's.plan_type'])
      .where('s.status', 'in', ['cancelled', 'expired'])
      .where('s.end_date', '>=', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000))
      .where('s.end_date', '<=', new Date())
      .groupBy(['u.id', 'u.email', 's.end_date', 's.plan_type'])
      .execute();

    for (const user of lapsedUsers) {
      const offer = await this.getWinBackOffer(user.id as UserId, trx);
      if (!offer) continue;

      // Send push notification
      await this.pushNotificationService.sendPushNotification({
        userId: user.id as UserId,
        title: 'We miss you! 🌶️',
        body: offer.message,
        data: {
          type: 'win_back_offer',
          discountPercentage: offer.discountPercentage,
          deepLink: 'pepper://subscription/win-back',
        },
      });

      // Send email if available
      if (user.email) {
        await this.emailService.sendWinBackEmail(user.email, {
          discountPercentage: offer.discountPercentage,
          discountedPrice: offer.discountedPrice,
          offerExpiresAt: offer.offerExpiresAt,
        });
      }
    }
  }

  // Check for expiring subscriptions and send renewal reminders
  async sendRenewalReminders(trx: KyselyDatabase = db): Promise<void> {
    // Find subscriptions expiring in the next 7 days
    const expiringSubscriptions = await trx
      .selectFrom('pepper_plus_subscriptions as s')
      .innerJoin('users as u', 's.user_id', 'u.id')
      .select(['s.id', 's.user_id', 's.end_date', 's.plan_type', 'u.email'])
      .where('s.status', '=', 'active')
      .where('s.end_date', '>=', new Date())
      .where('s.end_date', '<=', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
      .execute();

    for (const subscription of expiringSubscriptions) {
      const daysUntilExpiry = Math.ceil(
        (new Date(subscription.end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
      );

      // Send reminder at 7, 3, and 1 day before expiry
      if ([7, 3, 1].includes(daysUntilExpiry)) {
        await this.pushNotificationService.sendPushNotification({
          userId: subscription.user_id as UserId,
          title: 'Pepper+ Renewal Reminder',
          body: `Your Pepper+ subscription expires in ${daysUntilExpiry} day${
            daysUntilExpiry > 1 ? 's' : ''
          }`,
          data: {
            type: 'subscription_reminder',
            daysUntilExpiry,
            deepLink: 'pepper://subscription/manage',
          },
        });
      }
    }
  }

  // Handle failed renewal attempts
  async handleRenewalFailure(
    subscriptionId: string,
    error: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['user_id', 'plan_type'])
      .where('id', '=', subscriptionId)
      .executeTakeFirst();

    if (!subscription) return;

    // Mark renewal as failed
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        renewal_failed: true,
        updated_at: new Date(),
      })
      .where('id', '=', subscriptionId)
      .execute();

    // Send notification about payment issue
    await this.pushNotificationService.sendPushNotification({
      userId: subscription.user_id as UserId,
      title: 'Payment Issue',
      body: "We couldn't process your Pepper+ renewal. Please update your payment method.",
      data: {
        type: 'payment_failed',
        deepLink: 'pepper://subscription/payment',
      },
    });

    // Log for analytics
    await trx
      .insertInto('analytics_events')
      .values({
        user_id: subscription.user_id,
        event_name: 'subscription_renewal_failed',
        event_properties: {
          error,
          planType: subscription.plan_type,
        },
      })
      .execute();
  }

  private async sendRenewalNotification(userId: UserId, details: any): Promise<void> {
    await this.pushNotificationService.sendPushNotification({
      userId,
      title: 'Subscription Renewed! 🎉',
      body: `Your Pepper+ ${details.planType} plan has been renewed`,
      data: {
        type: 'subscription_renewed',
        ...details,
      },
    });
  }

  private async sendCancellationNotification(userId: UserId, details: any): Promise<void> {
    await this.pushNotificationService.sendPushNotification({
      userId,
      title: 'Subscription Cancelled',
      body: `You'll keep Pepper+ benefits until ${new Date(
        details.benefitsActiveUntil,
      ).toLocaleDateString()}`,
      data: {
        type: 'subscription_cancelled',
        ...details,
      },
    });
  }

  // Check and process expired subscriptions
  async processExpiredSubscriptions(trx: KyselyDatabase = db): Promise<void> {
    const expiredSubscriptions = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['id', 'user_id'])
      .where('status', 'in', ['active', 'trial'])
      .where('end_date', '<', new Date())
      .execute();

    for (const subscription of expiredSubscriptions) {
      await trx
        .updateTable('pepper_plus_subscriptions')
        .set({
          status: 'expired',
          expired_at: new Date(),
          updated_at: new Date(),
        })
        .where('id', '=', subscription.id)
        .execute();

      // Remove pepper_plus claim from user
      await trx
        .updateTable('users')
        .set({
          is_pepper_plus: false,
          updated_at: new Date(),
        })
        .where('id', '=', subscription.user_id)
        .execute();
    }
  }
}
