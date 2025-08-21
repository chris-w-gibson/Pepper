import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Purchases from 'react-native-purchases';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/services/api';
import { PEPPER_PLUS_FEATURES } from '@/constants';

interface SubscriptionPlan {
  id: string;
  productId: string;
  name: string;
  price: string;
  duration: string;
  savings?: string;
  popular?: boolean;
}

const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'monthly',
    productId: 'pepper_plus_monthly',
    name: 'Monthly',
    price: '$9.99',
    duration: '1 month',
  },
  {
    id: 'quarterly',
    productId: 'pepper_plus_quarterly',
    name: '3 Months',
    price: '$24.99',
    duration: '3 months',
    savings: 'Save 17%',
    popular: true,
  },
  {
    id: 'yearly',
    productId: 'pepper_plus_yearly',
    name: 'Annual',
    price: '$79.99',
    duration: '12 months',
    savings: 'Save 33%',
  },
];

export function PepperPlusScreen() {
  const { theme } = useTheme();
  const { user, updateUser } = useAuth();
  const navigation = useNavigation();
  const queryClient = useQueryClient();

  const [selectedPlan, setSelectedPlan] = useState<string>('quarterly');
  const [isPurchasing, setIsPurchasing] = useState(false);

  // Check current subscription status
  const { data: subscriptionStatus, isLoading } = useQuery({
    queryKey: ['subscription-status'],
    queryFn: async () => {
      const response = await apiClient.request({
        method: 'GET',
        url: '/subscription/status',
      });
      return response.data;
    },
  });

  // Handle subscription purchase
  const purchaseMutation = useMutation({
    mutationFn: async (productId: string) => {
      try {
        // Get offerings from RevenueCat
        const offerings = await Purchases.getOfferings();
        const product = offerings.current?.availablePackages.find(
          (pkg) => pkg.product.identifier === productId,
        );

        if (!product) {
          throw new Error('Product not found');
        }

        // Make purchase
        const purchaseResult = await Purchases.purchasePackage(product);

        // Verify purchase on backend
        const response = await apiClient.request({
          method: 'POST',
          url: '/subscription/verify',
          data: {
            receipt: purchaseResult.customerInfo.originalPurchaseDate,
            productId,
            platform: Platform.OS,
          },
        });

        return response.data;
      } catch (error: any) {
        if (!error.userCancelled) {
          throw error;
        }
        return null;
      }
    },
    onSuccess: (data) => {
      if (data) {
        // Update user subscription status
        updateUser({ ...user!, isPepperPlus: true });
        queryClient.invalidateQueries({ queryKey: ['subscription-status'] });

        Alert.alert(
          'Welcome to Pepper+!',
          'Your subscription is now active. Enjoy all the premium features!',
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );
      }
    },
    onError: (error: any) => {
      Alert.alert('Purchase Failed', error.message || 'Something went wrong. Please try again.');
    },
  });

  const handlePurchase = async () => {
    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlan);
    if (!plan) return;

    setIsPurchasing(true);
    await purchaseMutation.mutateAsync(plan.productId);
    setIsPurchasing(false);
  };

  const handleRestore = async () => {
    try {
      setIsPurchasing(true);
      const customerInfo = await Purchases.restorePurchases();

      if (customerInfo.activeSubscriptions.length > 0) {
        // Verify with backend
        await apiClient.request({
          method: 'POST',
          url: '/subscription/restore',
          data: {
            customerInfo: customerInfo.originalPurchaseDate,
          },
        });

        updateUser({ ...user!, isPepperPlus: true });
        Alert.alert('Success', 'Your subscription has been restored!');
        navigation.goBack();
      } else {
        Alert.alert('No Subscription Found', 'No active subscription found to restore.');
      }
    } catch (error) {
      Alert.alert('Restore Failed', 'Failed to restore purchases. Please try again.');
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleManageSubscription = () => {
    if (Platform.OS === 'ios') {
      Purchases.showManageSubscriptions();
    } else {
      // Android - open Play Store subscriptions
      Alert.alert(
        'Manage Subscription',
        'You can manage your subscription in the Google Play Store app.',
      );
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const isSubscribed = user?.isPepperPlus || subscriptionStatus?.isActive;

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Header */}
      <LinearGradient
        colors={['#FF6B6B', '#FF8E53']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <TouchableOpacity style={styles.closeButton} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerContent}>
          <View style={styles.logoContainer}>
            <Ionicons name="flame" size={50} color="#FFFFFF" />
            <Text style={styles.plusBadge}>+</Text>
          </View>
          <Text style={styles.headerTitle}>Pepper+</Text>
          <Text style={styles.headerSubtitle}>
            Unlock the full potential of your dating experience
          </Text>
        </View>
      </LinearGradient>

      {/* Features List */}
      <View style={styles.featuresSection}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Premium Features</Text>

        {PEPPER_PLUS_FEATURES.map((feature, index) => (
          <View key={index} style={styles.featureItem}>
            <View style={[styles.featureIcon, { backgroundColor: theme.colors.primary + '20' }]}>
              <Ionicons name={feature.icon as any} size={24} color={theme.colors.primary} />
            </View>
            <View style={styles.featureContent}>
              <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
                {feature.title}
              </Text>
              <Text style={[styles.featureDescription, { color: theme.colors.textSecondary }]}>
                {feature.description}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {isSubscribed ? (
        // Already subscribed
        <View style={styles.subscribedSection}>
          <View style={[styles.subscribedCard, { backgroundColor: theme.colors.surface }]}>
            <Ionicons name="checkmark-circle" size={48} color={theme.colors.primary} />
            <Text style={[styles.subscribedTitle, { color: theme.colors.text }]}>
              You're a Pepper+ Member!
            </Text>
            <Text style={[styles.subscribedText, { color: theme.colors.textSecondary }]}>
              Enjoy all premium features
            </Text>

            {subscriptionStatus?.expiresAt && (
              <Text style={[styles.expiryText, { color: theme.colors.textSecondary }]}>
                Renews on {new Date(subscriptionStatus.expiresAt).toLocaleDateString()}
              </Text>
            )}

            <TouchableOpacity
              style={[styles.manageButton, { borderColor: theme.colors.border }]}
              onPress={handleManageSubscription}
            >
              <Text style={[styles.manageButtonText, { color: theme.colors.primary }]}>
                Manage Subscription
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <>
          {/* Subscription Plans */}
          <View style={styles.plansSection}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Choose Your Plan
            </Text>

            {SUBSCRIPTION_PLANS.map((plan) => (
              <TouchableOpacity
                key={plan.id}
                style={[
                  styles.planCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor:
                      selectedPlan === plan.id ? theme.colors.primary : theme.colors.border,
                    borderWidth: selectedPlan === plan.id ? 2 : 1,
                  },
                ]}
                onPress={() => setSelectedPlan(plan.id)}
              >
                {plan.popular && (
                  <View style={[styles.popularBadge, { backgroundColor: theme.colors.primary }]}>
                    <Text style={styles.popularText}>MOST POPULAR</Text>
                  </View>
                )}

                <View style={styles.planHeader}>
                  <View>
                    <Text style={[styles.planName, { color: theme.colors.text }]}>{plan.name}</Text>
                    <Text style={[styles.planDuration, { color: theme.colors.textSecondary }]}>
                      {plan.duration}
                    </Text>
                  </View>

                  <View style={styles.planPriceContainer}>
                    <Text style={[styles.planPrice, { color: theme.colors.text }]}>
                      {plan.price}
                    </Text>
                    {plan.savings && (
                      <Text style={[styles.planSavings, { color: theme.colors.success }]}>
                        {plan.savings}
                      </Text>
                    )}
                  </View>
                </View>

                <View
                  style={[
                    styles.radioButton,
                    {
                      borderColor:
                        selectedPlan === plan.id ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                >
                  {selectedPlan === plan.id && (
                    <View
                      style={[styles.radioButtonInner, { backgroundColor: theme.colors.primary }]}
                    />
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* Purchase Button */}
          <View style={styles.purchaseSection}>
            <TouchableOpacity
              style={[styles.purchaseButton, { backgroundColor: theme.colors.primary }]}
              onPress={handlePurchase}
              disabled={isPurchasing}
            >
              {isPurchasing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.purchaseButtonText}>Start Free Trial</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.restoreButton}
              onPress={handleRestore}
              disabled={isPurchasing}
            >
              <Text style={[styles.restoreButtonText, { color: theme.colors.primary }]}>
                Restore Purchase
              </Text>
            </TouchableOpacity>

            <Text style={[styles.termsText, { color: theme.colors.textSecondary }]}>
              By subscribing, you agree to our Terms of Service and Privacy Policy.
              {'\n'}Cancel anytime in your device settings.
            </Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 40,
    paddingHorizontal: 20,
  },
  closeButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 30,
    right: 20,
    zIndex: 1,
  },
  headerContent: {
    alignItems: 'center',
  },
  logoContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  plusBadge: {
    position: 'absolute',
    top: -10,
    right: -20,
    fontSize: 36,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 36,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
  },
  featuresSection: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 20,
  },
  featureItem: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  featureIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  featureContent: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  featureDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
  subscribedSection: {
    padding: 20,
  },
  subscribedCard: {
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
  },
  subscribedTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  subscribedText: {
    fontSize: 16,
    marginBottom: 16,
  },
  expiryText: {
    fontSize: 14,
    marginBottom: 24,
  },
  manageButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 2,
  },
  manageButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  plansSection: {
    padding: 20,
  },
  planCard: {
    position: 'relative',
    padding: 20,
    borderRadius: 16,
    marginBottom: 12,
  },
  popularBadge: {
    position: 'absolute',
    top: -10,
    right: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  popularText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planName: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  planDuration: {
    fontSize: 14,
  },
  planPriceContainer: {
    alignItems: 'flex-end',
  },
  planPrice: {
    fontSize: 24,
    fontWeight: '700',
  },
  planSavings: {
    fontSize: 12,
    fontWeight: '600',
  },
  radioButton: {
    position: 'absolute',
    top: 20,
    left: 20,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  purchaseSection: {
    padding: 20,
    paddingBottom: 40,
  },
  purchaseButton: {
    padding: 16,
    borderRadius: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  purchaseButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  restoreButton: {
    padding: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  restoreButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  termsText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
