import Purchases, {
  PurchasesOfferings,
  CustomerInfo,
  PurchasesPackage,
  LogLevel,
} from 'react-native-purchases';
import { Platform } from 'react-native';
import { apiClient } from './api';

const REVENUE_CAT_API_KEY_IOS = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '';
const REVENUE_CAT_API_KEY_ANDROID = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '';

export interface SubscriptionProduct {
  identifier: string;
  priceString: string;
  title: string;
  description: string;
  price: number;
  currencyCode: string;
}

export interface SubscriptionStatus {
  isActive: boolean;
  willRenew: boolean;
  expiresAt?: string;
  productId?: string;
  isTrial?: boolean;
  isLifetime?: boolean;
}

class PurchaseService {
  private isConfigured = false;

  async configure(userId?: string): Promise<void> {
    if (this.isConfigured) return;

    try {
      Purchases.setLogLevel(LogLevel.DEBUG);

      if (Platform.OS === 'ios') {
        await Purchases.configure({ apiKey: REVENUE_CAT_API_KEY_IOS });
      } else {
        await Purchases.configure({ apiKey: REVENUE_CAT_API_KEY_ANDROID });
      }

      if (userId) {
        await Purchases.logIn(userId);
      }

      this.isConfigured = true;
    } catch (error) {
      console.error('Error configuring purchases:', error);
      throw error;
    }
  }

  async getOfferings(): Promise<PurchasesOfferings | null> {
    try {
      const offerings = await Purchases.getOfferings();
      return offerings;
    } catch (error) {
      console.error('Error getting offerings:', error);
      return null;
    }
  }

  async getProducts(): Promise<SubscriptionProduct[]> {
    try {
      const offerings = await this.getOfferings();
      if (!offerings?.current?.availablePackages) {
        return [];
      }

      return offerings.current.availablePackages.map((pkg) => ({
        identifier: pkg.product.identifier,
        priceString: pkg.product.priceString,
        title: pkg.product.title,
        description: pkg.product.description,
        price: pkg.product.price,
        currencyCode: pkg.product.currencyCode,
      }));
    } catch (error) {
      console.error('Error getting products:', error);
      return [];
    }
  }

  async purchasePackage(packageToPurchase: PurchasesPackage): Promise<CustomerInfo> {
    try {
      const { customerInfo } = await Purchases.purchasePackage(packageToPurchase);

      // Verify purchase on backend
      await this.verifyPurchase(customerInfo);

      return customerInfo;
    } catch (error: any) {
      if (error.code === 'USER_CANCELLED') {
        throw { userCancelled: true };
      }
      throw error;
    }
  }

  async purchaseProduct(productId: string): Promise<CustomerInfo> {
    try {
      const offerings = await this.getOfferings();
      const pkg = offerings?.current?.availablePackages.find(
        (p) => p.product.identifier === productId,
      );

      if (!pkg) {
        throw new Error('Product not found');
      }

      return await this.purchasePackage(pkg);
    } catch (error) {
      console.error('Error purchasing product:', error);
      throw error;
    }
  }

  async restorePurchases(): Promise<CustomerInfo> {
    try {
      const customerInfo = await Purchases.restorePurchases();

      // Verify with backend
      await this.verifyPurchase(customerInfo);

      return customerInfo;
    } catch (error) {
      console.error('Error restoring purchases:', error);
      throw error;
    }
  }

  async getCustomerInfo(): Promise<CustomerInfo> {
    try {
      const customerInfo = await Purchases.getCustomerInfo();
      return customerInfo;
    } catch (error) {
      console.error('Error getting customer info:', error);
      throw error;
    }
  }

  async getSubscriptionStatus(): Promise<SubscriptionStatus> {
    try {
      const customerInfo = await this.getCustomerInfo();

      const entitlements = customerInfo.entitlements.active;

      const isPepperPlus = 'pepper_plus' in entitlements;
      const pepperPlusEntitlement = entitlements['pepper_plus'];

      return {
        isActive: isPepperPlus,
        willRenew: pepperPlusEntitlement?.willRenew ?? false,
        expiresAt: pepperPlusEntitlement?.expirationDate ?? undefined,
        productId: pepperPlusEntitlement?.productIdentifier,
        isTrial: pepperPlusEntitlement?.periodType === 'trial',
        isLifetime:
          pepperPlusEntitlement?.periodType === 'normal' && !pepperPlusEntitlement?.expirationDate,
      };
    } catch (error) {
      console.error('Error getting subscription status:', error);
      return {
        isActive: false,
        willRenew: false,
      };
    }
  }

  async checkTrialEligibility(productId: string): Promise<boolean> {
    try {
      const offerings = await this.getOfferings();
      const pkg = offerings?.current?.availablePackages.find(
        (p) => p.product.identifier === productId,
      );

      if (!pkg) return false;

      // Check if user has used trial before
      const customerInfo = await this.getCustomerInfo();
      const hasUsedTrial = customerInfo.nonSubscriptionTransactions.some(
        (t) => t.productId === productId,
      );

      return !hasUsedTrial && pkg.product.introPrice !== null;
    } catch (error) {
      console.error('Error checking trial eligibility:', error);
      return false;
    }
  }

  private async verifyPurchase(customerInfo: CustomerInfo): Promise<void> {
    try {
      await apiClient.request({
        method: 'POST',
        url: '/subscription/verify',
        data: {
          customerInfo: {
            originalAppUserId: customerInfo.originalAppUserId,
            activeSubscriptions: customerInfo.activeSubscriptions,
            entitlements: Object.keys(customerInfo.entitlements.active),
            managementURL: customerInfo.managementURL,
          },
          platform: Platform.OS,
        },
      });
    } catch (error) {
      console.error('Error verifying purchase:', error);
      // Don't throw - purchase is still valid even if backend verification fails
    }
  }

  async showManageSubscriptions(): Promise<void> {
    if (Platform.OS === 'ios') {
      const customerInfo = await this.getCustomerInfo();
      if (customerInfo.managementURL) {
        // Open management URL
        console.log('Management URL:', customerInfo.managementURL);
      }
    } else {
      // Android handles this differently
      console.log('Open Play Store subscriptions');
    }
  }

  async logOut(): Promise<void> {
    try {
      await Purchases.logOut();
    } catch (error) {
      console.error('Error logging out of purchases:', error);
    }
  }
}

export const purchaseService = new PurchaseService();
