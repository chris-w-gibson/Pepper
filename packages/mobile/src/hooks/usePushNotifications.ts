import { useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { pushNotificationService } from '@/services/pushNotifications';
import { useAuth } from '@/contexts/AuthContext';

export function usePushNotifications() {
  const { user, isAuthenticated } = useAuth();
  const navigation = useNavigation();
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);
  const notificationListener = useRef<Notifications.Subscription>();
  const responseListener = useRef<Notifications.Subscription>();

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    // Register for push notifications
    registerForPushNotificationsAsync();

    // Set up notification categories
    pushNotificationService.setNotificationCategories();

    // Listen for notifications when app is in foreground
    notificationListener.current = pushNotificationService.addNotificationReceivedListener(
      (notification) => {
        setNotification(notification);
        handleNotificationReceived(notification);
      },
    );

    // Listen for notification interactions
    responseListener.current = pushNotificationService.addNotificationResponseReceivedListener(
      (response) => {
        handleNotificationResponse(response);
      },
    );

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [isAuthenticated, user]);

  async function registerForPushNotificationsAsync() {
    try {
      const token = await pushNotificationService.registerForPushNotifications();

      if (token) {
        setExpoPushToken(token);
        // Save token to backend
        await pushNotificationService.savePushToken(token);
      }
    } catch (error) {
      console.error('Error registering for push notifications:', error);
    }
  }

  function handleNotificationReceived(notification: Notifications.Notification) {
    const data = pushNotificationService.parseNotificationData(notification);

    // Update badge count if needed
    if (data.type === 'message') {
      // Could increment unread message count here
    }
  }

  function handleNotificationResponse(response: Notifications.NotificationResponse) {
    const { actionIdentifier } = response;
    const data = pushNotificationService.parseNotificationData(response.notification);

    // Handle different notification types
    switch (data.type) {
      case 'message':
        if (data.conversationId) {
          navigation.navigate('Chat' as any, {
            conversationId: data.conversationId,
            userId: data.userId,
          });
        }
        break;

      case 'match':
        if (data.matchId) {
          navigation.navigate('Matches' as any, {
            highlightMatchId: data.matchId,
          });
        }
        break;

      case 'like':
        navigation.navigate('Discovery' as any);
        break;

      case 'pepper_deal':
        navigation.navigate('Pepper' as any);
        break;

      default:
        // Navigate to main screen
        navigation.navigate('MainTabs' as any);
    }

    // Handle quick actions
    if (actionIdentifier === 'reply' && data.conversationId) {
      // Could open a reply modal here
      navigation.navigate('Chat' as any, {
        conversationId: data.conversationId,
        userId: data.userId,
        openKeyboard: true,
      });
    } else if (actionIdentifier === 'view_profile' && data.userId) {
      navigation.navigate('UserProfile' as any, {
        userId: data.userId,
      });
    }
  }

  async function requestPermission(): Promise<boolean> {
    const token = await pushNotificationService.registerForPushNotifications();
    if (token) {
      setExpoPushToken(token);
      await pushNotificationService.savePushToken(token);
      return true;
    }
    return false;
  }

  async function updateNotificationSettings(
    settings: Parameters<typeof pushNotificationService.updateNotificationSettings>[0],
  ) {
    await pushNotificationService.updateNotificationSettings(settings);
  }

  return {
    expoPushToken,
    notification,
    requestPermission,
    updateNotificationSettings,
  };
}
