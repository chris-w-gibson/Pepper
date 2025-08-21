import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { apiClient } from './api';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export interface PushTokenData {
  token: string;
  deviceId: string;
  platform: 'ios' | 'android';
  appVersion: string;
}

export const pushNotificationService = {
  async registerForPushNotifications(): Promise<string | null> {
    if (!Device.isDevice) {
      console.log('Push notifications only work on physical devices');
      return null;
    }

    try {
      // Check existing permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      // Request permissions if not granted
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        console.log('Failed to get push token for push notification!');
        return null;
      }

      // Get the token
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

      if (!projectId) {
        console.error('Project ID not found');
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId,
      });

      // Configure Android-specific settings
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#FF231F7C',
        });
      }

      return tokenData.data;
    } catch (error) {
      console.error('Error registering for push notifications:', error);
      return null;
    }
  },

  async savePushToken(token: string): Promise<void> {
    try {
      const deviceId = Device.osInternalBuildId || 'unknown';
      const platform = Platform.OS as 'ios' | 'android';
      const appVersion = Constants.expoConfig?.version || '1.0.0';

      const tokenData: PushTokenData = {
        token,
        deviceId,
        platform,
        appVersion,
      };

      await apiClient.request({
        method: 'POST',
        url: '/notifications/register',
        data: tokenData,
      });
    } catch (error) {
      console.error('Error saving push token:', error);
      throw error;
    }
  },

  async unregisterPushToken(): Promise<void> {
    try {
      const deviceId = Device.osInternalBuildId || 'unknown';

      await apiClient.request({
        method: 'DELETE',
        url: '/notifications/unregister',
        data: { deviceId },
      });
    } catch (error) {
      console.error('Error unregistering push token:', error);
      throw error;
    }
  },

  async updateNotificationSettings(settings: {
    messages?: boolean;
    matches?: boolean;
    likes?: boolean;
    pepperDeals?: boolean;
    taskReminders?: boolean;
  }): Promise<void> {
    try {
      await apiClient.request({
        method: 'PUT',
        url: '/notifications/settings',
        data: settings,
      });
    } catch (error) {
      console.error('Error updating notification settings:', error);
      throw error;
    }
  },

  // Schedule local notifications
  async scheduleLocalNotification(
    title: string,
    body: string,
    data?: any,
    trigger?: Notifications.NotificationTriggerInput,
  ): Promise<string> {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data,
        sound: true,
      },
      trigger: trigger || null, // null means immediate
    });

    return id;
  },

  async cancelScheduledNotification(notificationId: string): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  },

  async cancelAllScheduledNotifications(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },

  // Handle notification responses
  addNotificationReceivedListener(
    callback: (notification: Notifications.Notification) => void,
  ): Notifications.Subscription {
    return Notifications.addNotificationReceivedListener(callback);
  },

  addNotificationResponseReceivedListener(
    callback: (response: Notifications.NotificationResponse) => void,
  ): Notifications.Subscription {
    return Notifications.addNotificationResponseReceivedListener(callback);
  },

  // Badge management
  async setBadgeCount(count: number): Promise<void> {
    if (Platform.OS === 'ios') {
      await Notifications.setBadgeCountAsync(count);
    }
  },

  async getBadgeCount(): Promise<number> {
    if (Platform.OS === 'ios') {
      return await Notifications.getBadgeCountAsync();
    }
    return 0;
  },

  // Notification categories for quick actions
  async setNotificationCategories(): Promise<void> {
    await Notifications.setNotificationCategoryAsync('message', [
      {
        identifier: 'reply',
        buttonTitle: 'Reply',
        options: {
          opensAppToForeground: true,
        },
      },
      {
        identifier: 'view',
        buttonTitle: 'View',
        options: {
          opensAppToForeground: true,
        },
      },
    ]);

    await Notifications.setNotificationCategoryAsync('match', [
      {
        identifier: 'message',
        buttonTitle: 'Send Message',
        options: {
          opensAppToForeground: true,
        },
      },
      {
        identifier: 'view_profile',
        buttonTitle: 'View Profile',
        options: {
          opensAppToForeground: true,
        },
      },
    ]);
  },

  // Helper to parse notification data
  parseNotificationData(notification: Notifications.Notification): {
    type?: string;
    userId?: string;
    matchId?: string;
    messageId?: string;
    conversationId?: string;
  } {
    const data = notification.request.content.data;

    return {
      type: data?.type,
      userId: data?.userId,
      matchId: data?.matchId,
      messageId: data?.messageId,
      conversationId: data?.conversationId,
    };
  },
};
