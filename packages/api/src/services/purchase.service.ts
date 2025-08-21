import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import jwt from 'jsonwebtoken';
import { IAPValidationService } from './iap-validation.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface PurchaseData {
  userId: UserId;
  productId: string;
  platform: 'apple' | 'google';
  receipt: string;
  price: number;
  currency: string;
  transactionId: string;
}

export interface SubscriptionDetails {
  userId: UserId;
  planType: 'monthly' | 'annual';
  status: 'active' | 'cancelled' | 'expired' | 'trial';
  startDate: Date;
  endDate: Date;
  nextRenewalDate?: Date;
  price: number;
  currency: string;
  isTrialUsed: boolean;
  platform: 'apple' | 'google';
  transactionId: string;
  newToken?: string;
}

export interface PurchaseValidationResult {
  isValid: boolean;
  subscriptionDetails?: SubscriptionDetails;
  error?: string;
}

export class PurchaseService {
  private readonly JWT_SECRET = process.env.JWT_SECRET || 'pepper-secret';
  private readonly TRIAL_DURATION_DAYS = 7;
  private readonly MONTHLY_PRICE_USD = 9.99;
  private readonly ANNUAL_PRICE_USD = 89.99;
  private iapValidationService: IAPValidationService;

  constructor() {
    this.iapValidationService = new IAPValidationService();
  }

  async validatePurchase(
    data: PurchaseData,
    trx: KyselyDatabase = db,
  ): Promise<PurchaseValidationResult> {
    try {
      // AC2: Backend verifies receipt
      const validationResult = await this.validateReceipt(
        data.platform,
        data.receipt,
        data.transactionId,
        data.productId,
      );

      if (!validationResult.isValid) {
        return {
          isValid: false,
          error: validationResult.error || 'Invalid receipt',
        };
      }

      // Store receipt record for audit trail
      if (validationResult.validationResult) {
        await this.iapValidationService.storeReceiptRecord(
          data.userId,
          data.platform,
          validationResult.validationResult,
          trx,
        );
      }

      // Check for existing subscription
      const existingSubscription = await this.getActiveSubscription(data.userId, trx);
      if (existingSubscription) {
        return {
          isValid: false,
          error: 'User already has an active subscription',
        };
      }

      // Determine plan type based on product ID
      const planType = this.getPlanTypeFromProductId(data.productId);
      const isTrialEligible = await this.checkTrialEligibility(data.userId, trx);
      const isTrial = isTrialEligible && planType === 'monthly'; // Trials only for monthly plans

      // Create subscription record
      const subscription = await this.createSubscription(
        data,
        planType,
        isTrial,
        validationResult.expiresAt!,
        trx,
      );

      return {
        isValid: true,
        subscriptionDetails: subscription,
      };
    } catch (error) {
      console.error('Purchase validation error:', error);
      return {
        isValid: false,
        error: 'Failed to validate purchase',
      };
    }
  }

  private async validateReceipt(
    platform: 'apple' | 'google',
    receipt: string,
    transactionId?: string,
    productId?: string,
  ): Promise<{ isValid: boolean; error?: string; expiresAt?: Date; validationResult?: any }> {
    let validationResult;

    if (platform === 'apple') {
      validationResult = await this.iapValidationService.validateAppleReceipt({
        receipt,
      });
    } else {
      // For Google, we need to parse the receipt to get purchase token
      const purchaseData = JSON.parse(receipt);
      validationResult = await this.iapValidationService.validateGooglePurchase({
        packageName: process.env.GOOGLE_PACKAGE_NAME || 'com.pepper.dating',
        subscriptionId: productId || purchaseData.productId,
        purchaseToken: purchaseData.purchaseToken || receipt,
      });
    }

    if (!validationResult.isValid) {
      return {
        isValid: false,
        error: validationResult.error || 'Receipt validation failed',
      };
    }

    // Verify transaction ID matches
    if (transactionId && validationResult.transactionId !== transactionId) {
      return {
        isValid: false,
        error: 'Transaction ID mismatch',
      };
    }

    return {
      isValid: true,
      expiresAt: validationResult.expiresDate,
      validationResult,
    };
  }

  private getPlanTypeFromProductId(productId: string): 'monthly' | 'annual' {
    // Product IDs should follow pattern: com.pepper.plus.monthly or com.pepper.plus.annual
    return productId.includes('annual') ? 'annual' : 'monthly';
  }

  async checkTrialEligibility(userId: UserId, trx: KyselyDatabase = db): Promise<boolean> {
    // AC4: One 7-day trial per account enforced server-side
    const trialUsed = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select('id')
      .where('user_id', '=', userId)
      .where('is_trial', '=', true)
      .executeTakeFirst();

    return !trialUsed;
  }

  private async createSubscription(
    data: PurchaseData,
    planType: 'monthly' | 'annual',
    isTrial: boolean,
    expiresAt: Date,
    trx: KyselyDatabase = db,
  ): Promise<SubscriptionDetails> {
    const startDate = new Date();
    const endDate = isTrial
      ? new Date(Date.now() + this.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000)
      : expiresAt;

    // Create subscription record
    const subscription = await trx
      .insertInto('pepper_plus_subscriptions')
      .values({
        user_id: data.userId,
        plan_type: planType,
        status: isTrial ? 'trial' : 'active',
        start_date: startDate,
        end_date: endDate,
        price: isTrial ? 0 : data.price,
        currency: data.currency,
        is_trial: isTrial,
        platform: data.platform,
        purchase_token: data.receipt,
        transaction_id: data.transactionId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Update user's pepper_plus status
    await trx
      .updateTable('users')
      .set({
        is_pepper_plus: true,
        pepper_plus_expires_at: endDate,
      })
      .where('id', '=', data.userId)
      .execute();

    // AC2: Issue JWT with pepper_plus: true
    const newToken = await this.generateUpdatedJWT(data.userId, true, trx);

    return {
      userId: subscription.user_id as UserId,
      planType: subscription.plan_type as 'monthly' | 'annual',
      status: subscription.status as 'active' | 'cancelled' | 'expired' | 'trial',
      startDate: subscription.start_date,
      endDate: subscription.end_date,
      nextRenewalDate: subscription.status === 'active' ? subscription.end_date : undefined,
      price: subscription.price,
      currency: subscription.currency,
      isTrialUsed: subscription.is_trial,
      platform: subscription.platform as 'apple' | 'google',
      transactionId: subscription.transaction_id,
      newToken,
    };
  }

  async generateUpdatedJWT(
    userId: UserId,
    isPepperPlus: boolean,
    trx: KyselyDatabase = db,
  ): Promise<string> {
    const user = await trx
      .selectFrom('users')
      .select(['id', 'username', 'is_verified'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    const payload = {
      id: user.id,
      username: user.username,
      isVerified: user.is_verified,
      pepper_plus: isPepperPlus, // AC2: JWT with pepper_plus claim
    };

    return jwt.sign(payload, this.JWT_SECRET, { expiresIn: '30d' });
  }

  async getActiveSubscription(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<SubscriptionDetails | null> {
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .selectAll()
      .where('user_id', '=', userId)
      .where('status', 'in', ['active', 'trial'])
      .where('end_date', '>', new Date())
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    if (!subscription) {
      return null;
    }

    return {
      userId: subscription.user_id as UserId,
      planType: subscription.plan_type as 'monthly' | 'annual',
      status: subscription.status as 'active' | 'cancelled' | 'expired' | 'trial',
      startDate: subscription.start_date,
      endDate: subscription.end_date,
      nextRenewalDate: subscription.status === 'active' ? subscription.end_date : undefined,
      price: subscription.price,
      currency: subscription.currency,
      isTrialUsed: subscription.is_trial,
      platform: subscription.platform as 'apple' | 'google',
      transactionId: subscription.transaction_id,
    };
  }

  async handleSubscriptionWebhook(
    platform: 'apple' | 'google',
    webhookData: any,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Handle subscription lifecycle events from Apple/Google
    const { userId, eventType, subscriptionId, expiresAt } = this.parseWebhookData(
      platform,
      webhookData,
    );

    switch (eventType) {
      case 'renewed':
        await this.renewSubscription(userId, subscriptionId, expiresAt!, trx);
        break;

      case 'cancelled':
        await this.cancelSubscription(userId, subscriptionId, trx);
        break;

      case 'expired':
        await this.expireSubscription(userId, subscriptionId, trx);
        break;

      case 'refunded':
        await this.refundSubscription(userId, subscriptionId, trx);
        break;
    }
  }

  private parseWebhookData(
    platform: 'apple' | 'google',
    data: any,
  ): {
    userId: UserId;
    eventType: string;
    subscriptionId: string;
    expiresAt?: Date;
  } {
    // TODO: Implement actual webhook parsing based on platform
    // This is a placeholder implementation
    // Platform-specific parsing will be added when implementing actual webhooks
    void platform;
    return {
      userId: data.userId,
      eventType: data.eventType,
      subscriptionId: data.subscriptionId,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
    };
  }

  private async renewSubscription(
    userId: UserId,
    subscriptionId: string,
    newExpiresAt: Date,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        end_date: newExpiresAt,
        status: 'active',
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('transaction_id', '=', subscriptionId)
      .execute();

    await trx
      .updateTable('users')
      .set({
        pepper_plus_expires_at: newExpiresAt,
      })
      .where('id', '=', userId)
      .execute();
  }

  private async cancelSubscription(
    userId: UserId,
    subscriptionId: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // AC3: If cancelled, benefits remain active until period_end
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        status: 'cancelled',
        cancelled_at: new Date(),
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('transaction_id', '=', subscriptionId)
      .execute();
  }

  private async expireSubscription(
    userId: UserId,
    subscriptionId: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        status: 'expired',
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('transaction_id', '=', subscriptionId)
      .execute();

    // AC4: Downgrade revokes access
    await trx
      .updateTable('users')
      .set({
        is_pepper_plus: false,
        pepper_plus_expires_at: null,
      })
      .where('id', '=', userId)
      .execute();

    // AC4: Trigger win-back push offering 20% off annual within 7 days
    await this.scheduleWinBackCampaign(userId, trx);
  }

  private async refundSubscription(
    userId: UserId,
    subscriptionId: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('pepper_plus_subscriptions')
      .set({
        status: 'refunded',
        refunded_at: new Date(),
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .where('transaction_id', '=', subscriptionId)
      .execute();

    // Immediately revoke access on refund
    await trx
      .updateTable('users')
      .set({
        is_pepper_plus: false,
        pepper_plus_expires_at: null,
      })
      .where('id', '=', userId)
      .execute();
  }

  private async scheduleWinBackCampaign(userId: UserId, _trx: KyselyDatabase = db): Promise<void> {
    // TODO: Integrate with push notification service
    // For now, just log the campaign
    console.log(`Scheduling win-back campaign for user ${userId} with 20% off annual plan`);
  }

  async getPricingConfig(): Promise<{
    monthly: { price: number; currency: string; productId: string };
    annual: { price: number; currency: string; productId: string; savings: number };
    trial: { duration: number; eligible: boolean };
  }> {
    // AC1: Prices from remote config
    // TODO: Fetch from remote config service
    const monthlyPrice = this.MONTHLY_PRICE_USD;
    const annualPrice = this.ANNUAL_PRICE_USD;
    const annualSavings = monthlyPrice * 12 - annualPrice;

    return {
      monthly: {
        price: monthlyPrice,
        currency: 'USD',
        productId: 'com.pepper.plus.monthly',
      },
      annual: {
        price: annualPrice,
        currency: 'USD',
        productId: 'com.pepper.plus.annual',
        savings: annualSavings,
      },
      trial: {
        duration: this.TRIAL_DURATION_DAYS,
        eligible: true, // Check actual eligibility when user requests
      },
    };
  }
}
