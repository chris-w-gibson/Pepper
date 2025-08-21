import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { analytics, AnalyticsEvent } from '@/services/analytics';
import { useAuth } from '@/contexts/AuthContext';

export function useAnalytics() {
  const { user } = useAuth();
  const navigation = useNavigation();

  useEffect(() => {
    // Initialize analytics
    analytics.initialize();
  }, []);

  useEffect(() => {
    // Identify user when authenticated
    if (user) {
      analytics.identify(user.id, {
        userId: user.id,
        username: user.username,
        email: user.email,
        isPepperPlus: user.isPepperPlus,
        datingType: user.datingType,
      });
    } else {
      analytics.reset();
    }
  }, [user]);

  useEffect(() => {
    // Track screen views
    const unsubscribe = navigation.addListener('state', (_e) => {
      const currentRoute = navigation.getCurrentRoute();
      if (currentRoute) {
        analytics.trackScreen(currentRoute.name);
      }
    });

    return unsubscribe;
  }, [navigation]);

  return analytics;
}

// Composable analytics functions for specific features
export function useSwipeAnalytics() {
  const analytics = useAnalytics();

  return {
    trackSwipe: (direction: 'left' | 'right', targetUserId: string) => {
      analytics.trackSwipe(direction, targetUserId);
    },
    trackProfileView: (userId: string, source: string) => {
      analytics.trackEvent(AnalyticsEvent.PROFILE_VIEW, {
        userId,
        source,
      });
    },
  };
}

export function useMessageAnalytics() {
  const analytics = useAnalytics();

  return {
    trackMessageSent: (conversationId: string, isSpice: boolean = false) => {
      analytics.trackMessageSent(conversationId, isSpice ? 'spice' : 'text');
    },
    trackConversationOpened: (conversationId: string, source: string) => {
      analytics.trackEvent(AnalyticsEvent.CONVERSATION_OPENED, {
        conversationId,
        source,
      });
    },
  };
}

export function usePepperAnalytics() {
  const analytics = useAnalytics();

  return {
    trackTaskCompleted: (taskType: string, reward: number) => {
      analytics.trackTaskCompleted(taskType, reward);
    },
    trackPepperSpent: (amount: number, purpose: string) => {
      analytics.trackEvent(AnalyticsEvent.PEPPER_SPENT, {
        amount,
        purpose,
      });
    },
  };
}
