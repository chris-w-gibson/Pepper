import axios from 'axios';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface AppleReceiptData {
  receipt: string;
  password?: string; // Shared secret for auto-renewable subscriptions
  excludeOldTransactions?: boolean;
}

export interface GooglePurchaseData {
  packageName: string;
  subscriptionId: string;
  purchaseToken: string;
}

export interface ValidationResult {
  isValid: boolean;
  productId?: string;
  transactionId?: string;
  originalTransactionId?: string;
  purchaseDate?: Date;
  expiresDate?: Date;
  isTrialPeriod?: boolean;
  autoRenewStatus?: boolean;
  cancellationDate?: Date;
  error?: string;
}

export class IAPValidationService {
  private readonly APPLE_PRODUCTION_URL = 'https://buy.itunes.apple.com/verifyReceipt';
  private readonly APPLE_SANDBOX_URL = 'https://sandbox.itunes.apple.com/verifyReceipt';
  private readonly GOOGLE_PLAY_API_URL =
    'https://androidpublisher.googleapis.com/androidpublisher/v3';

  private readonly APPLE_SHARED_SECRET = process.env.APPLE_SHARED_SECRET || '';
  private readonly GOOGLE_SERVICE_ACCOUNT_KEY = process.env.GOOGLE_SERVICE_ACCOUNT_KEY || '';
  private readonly GOOGLE_PACKAGE_NAME = process.env.GOOGLE_PACKAGE_NAME || 'com.pepper.dating';

  async validateAppleReceipt(receiptData: AppleReceiptData): Promise<ValidationResult> {
    try {
      // First try production environment
      let response = await this.callAppleAPI(this.APPLE_PRODUCTION_URL, receiptData);

      // If status 21007 (sandbox receipt), retry with sandbox URL
      if (response.data.status === 21007) {
        response = await this.callAppleAPI(this.APPLE_SANDBOX_URL, receiptData);
      }

      const { status, receipt, latest_receipt_info } = response.data;

      // Check status codes
      if (status !== 0) {
        return {
          isValid: false,
          error: this.getAppleErrorMessage(status),
        };
      }

      // Get the latest receipt info for subscriptions
      const latestReceipt = latest_receipt_info?.[0] || receipt?.in_app?.[0];

      if (!latestReceipt) {
        return {
          isValid: false,
          error: 'No valid purchase found in receipt',
        };
      }

      // Parse dates
      const purchaseDate = new Date(parseInt(latestReceipt.purchase_date_ms));
      const expiresDate = latestReceipt.expires_date_ms
        ? new Date(parseInt(latestReceipt.expires_date_ms))
        : undefined;
      const cancellationDate = latestReceipt.cancellation_date_ms
        ? new Date(parseInt(latestReceipt.cancellation_date_ms))
        : undefined;

      // Check if subscription is currently valid
      const now = new Date();
      const isExpired = expiresDate && expiresDate < now;
      const isCancelled = !!cancellationDate;

      return {
        isValid: !isExpired && !isCancelled,
        productId: latestReceipt.product_id,
        transactionId: latestReceipt.transaction_id,
        originalTransactionId: latestReceipt.original_transaction_id,
        purchaseDate,
        expiresDate,
        isTrialPeriod: latestReceipt.is_trial_period === 'true',
        autoRenewStatus: receipt?.pending_renewal_info?.[0]?.auto_renew_status === '1',
        cancellationDate,
      };
    } catch (error) {
      console.error('Apple receipt validation error:', error);
      return {
        isValid: false,
        error: 'Failed to validate Apple receipt',
      };
    }
  }

  async validateGooglePurchase(purchaseData: GooglePurchaseData): Promise<ValidationResult> {
    try {
      // Get access token for Google Play API
      const accessToken = await this.getGoogleAccessToken();

      // Validate subscription
      const response = await axios.get(
        `${this.GOOGLE_PLAY_API_URL}/applications/${purchaseData.packageName}/purchases/subscriptions/${purchaseData.subscriptionId}/tokens/${purchaseData.purchaseToken}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      const purchase = response.data;

      // Parse dates
      const purchaseDate = new Date(parseInt(purchase.startTimeMillis));
      const expiresDate = new Date(parseInt(purchase.expiryTimeMillis));
      const cancellationDate = purchase.userCancellationTimeMillis
        ? new Date(parseInt(purchase.userCancellationTimeMillis))
        : undefined;

      // Check subscription status
      const now = new Date();
      const isExpired = expiresDate < now;
      const isCancelled = !!cancellationDate;

      return {
        isValid: !isExpired && !isCancelled && purchase.paymentState === 1, // 1 = Payment received
        productId: purchaseData.subscriptionId,
        transactionId: purchase.orderId,
        originalTransactionId: purchase.linkedPurchaseToken || purchase.orderId,
        purchaseDate,
        expiresDate,
        isTrialPeriod: purchase.paymentState === 2, // 2 = Free trial
        autoRenewStatus: purchase.autoRenewing,
        cancellationDate,
      };
    } catch (error) {
      console.error('Google purchase validation error:', error);
      return {
        isValid: false,
        error: 'Failed to validate Google purchase',
      };
    }
  }

  private async callAppleAPI(url: string, receiptData: AppleReceiptData) {
    const payload = {
      'receipt-data': receiptData.receipt,
      password: receiptData.password || this.APPLE_SHARED_SECRET,
      'exclude-old-transactions': receiptData.excludeOldTransactions ?? true,
    };

    return axios.post(url, payload);
  }

  private getAppleErrorMessage(status: number): string {
    const errorMessages: Record<number, string> = {
      21000: 'The App Store could not read the JSON object',
      21002: 'The receipt data is malformed',
      21003: 'The receipt could not be authenticated',
      21004: 'The shared secret does not match',
      21005: 'The receipt server is not currently available',
      21006: 'This receipt is valid but the subscription has expired',
      21007: 'This receipt is from the test environment',
      21008: 'This receipt is from the production environment',
      21010: 'This receipt could not be authorized',
    };

    return errorMessages[status] || `Unknown error (status: ${status})`;
  }

  private async getGoogleAccessToken(): Promise<string> {
    try {
      // Parse service account key
      const serviceAccount = JSON.parse(this.GOOGLE_SERVICE_ACCOUNT_KEY);

      // Create JWT for authentication
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        iss: serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600, // 1 hour
        iat: now,
      };

      // Sign JWT with private key
      const token = jwt.sign(payload, serviceAccount.private_key, {
        algorithm: 'RS256',
      });

      // Exchange JWT for access token
      const response = await axios.post('https://oauth2.googleapis.com/token', {
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: token,
      });

      return response.data.access_token;
    } catch (error) {
      console.error('Failed to get Google access token:', error);
      throw new Error('Google authentication failed');
    }
  }

  async storeReceiptRecord(
    userId: string,
    platform: 'apple' | 'google',
    validationResult: ValidationResult,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .insertInto('purchase_receipts')
      .values({
        user_id: userId,
        platform,
        transaction_id: validationResult.transactionId!,
        original_transaction_id: validationResult.originalTransactionId!,
        product_id: validationResult.productId!,
        purchase_date: validationResult.purchaseDate!,
        expires_date: validationResult.expiresDate,
        is_trial: validationResult.isTrialPeriod || false,
        auto_renew_status: validationResult.autoRenewStatus || false,
        validation_status: validationResult.isValid ? 'valid' : 'invalid',
        validated_at: new Date(),
      })
      .execute();
  }

  async handleSubscriptionNotification(
    platform: 'apple' | 'google',
    notificationData: any,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    if (platform === 'apple') {
      await this.handleAppleNotification(notificationData, trx);
    } else {
      await this.handleGoogleNotification(notificationData, trx);
    }
  }

  private async handleAppleNotification(
    notification: any,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    const { notification_type, auto_renew_status_change_date_ms, latest_receipt_info } =
      notification;

    // Find user by original transaction ID
    const originalTransactionId = latest_receipt_info?.original_transaction_id;
    if (!originalTransactionId) return;

    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['id', 'user_id'])
      .where('original_transaction_id', '=', originalTransactionId)
      .executeTakeFirst();

    if (!subscription) return;

    switch (notification_type) {
      case 'CANCEL':
        // User cancelled subscription
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            status: 'cancelled',
            cancelled_at: new Date(),
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;

      case 'DID_RENEW':
        // Subscription renewed successfully
        const newExpiresDate = new Date(parseInt(latest_receipt_info.expires_date_ms));
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            current_period_end: newExpiresDate,
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;

      case 'DID_FAIL_TO_RENEW':
        // Renewal failed (e.g., payment issue)
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            renewal_failed: true,
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;

      case 'EXPIRED':
        // Subscription expired
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            status: 'expired',
            expired_at: new Date(),
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;
    }
  }

  private async handleGoogleNotification(
    notification: any,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    const { subscriptionNotification } = notification;
    if (!subscriptionNotification) return;

    const { purchaseToken, notificationType } = subscriptionNotification;

    // Find subscription by purchase token
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['id', 'user_id'])
      .where('purchase_token', '=', purchaseToken)
      .executeTakeFirst();

    if (!subscription) return;

    switch (notificationType) {
      case 1: // SUBSCRIPTION_RECOVERED
      case 2: // SUBSCRIPTION_RENEWED
        // Reactivate subscription
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            status: 'active',
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;

      case 3: // SUBSCRIPTION_CANCELED
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            status: 'cancelled',
            cancelled_at: new Date(),
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;

      case 13: // SUBSCRIPTION_EXPIRED
        await trx
          .updateTable('pepper_plus_subscriptions')
          .set({
            status: 'expired',
            expired_at: new Date(),
            updated_at: new Date(),
          })
          .where('id', '=', subscription.id)
          .execute();
        break;
    }
  }
}
