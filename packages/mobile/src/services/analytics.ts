import { Platform } from 'react-native';
import Constants from 'expo-constants';

export enum AnalyticsEvent {
  // Auth Events
  LOGIN_STARTED = 'Login Started',
  LOGIN_SUCCESS = 'Login Success',
  LOGIN_FAILED = 'Login Failed',
  LOGOUT = 'Logout',
  SIGNUP_STARTED = 'Signup Started',
  SIGNUP_COMPLETED = 'Signup Completed',

  // Discovery Events
  SWIPE_LEFT = 'Swipe Left',
  SWIPE_RIGHT = 'Swipe Right',
  PROFILE_VIEW = 'Profile View',
  DISCOVERY_SESSION_START = 'Discovery Session Start',
  DISCOVERY_SESSION_END = 'Discovery Session End',

  // Matching Events
  MATCH_CREATED = 'Match Created',
  MATCH_VIEWED = 'Match Viewed',
  MATCH_DELETED = 'Match Deleted',

  // Messaging Events
  MESSAGE_SENT = 'Message Sent',
  MESSAGE_RECEIVED = 'Message Received',
  CONVERSATION_OPENED = 'Conversation Opened',
  SPICE_MESSAGE_SENT = 'Spice Message Sent',

  // Profile Events
  PROFILE_UPDATED = 'Profile Updated',
  PHOTO_UPLOADED = 'Photo Uploaded',
  PHOTO_DELETED = 'Photo Deleted',
  INTERESTS_UPDATED = 'Interests Updated',

  // Pepper Economy Events
  TASK_COMPLETED = 'Task Completed',
  PEPPER_EARNED = 'Pepper Earned',
  PEPPER_SPENT = 'Pepper Spent',

  // Subscription Events
  SUBSCRIPTION_SCREEN_VIEWED = 'Subscription Screen Viewed',
  SUBSCRIPTION_STARTED = 'Subscription Started',
  SUBSCRIPTION_CANCELLED = 'Subscription Cancelled',
  SUBSCRIPTION_RENEWED = 'Subscription Renewed',

  // Feature Usage
  LOCATION_ENABLED = 'Location Enabled',
  NOTIFICATIONS_ENABLED = 'Notifications Enabled',
  FILTER_APPLIED = 'Filter Applied',
  SEARCH_PERFORMED = 'Search Performed',

  // User Actions
  USER_FOLLOWED = 'User Followed',
  USER_UNFOLLOWED = 'User Unfollowed',
  USER_BLOCKED = 'User Blocked',
  USER_REPORTED = 'User Reported',
  PROFILE_SHARED = 'Profile Shared',
}

interface AnalyticsProperties {
  [key: string]: any;
}

interface UserProperties {
  userId?: string;
  username?: string;
  email?: string;
  isPepperPlus?: boolean;
  joinDate?: string;
  datingType?: string;
  age?: number;
  gender?: string;
  location?: {
    city?: string;
    country?: string;
  };
}

class AnalyticsService {
  private isInitialized = false;
  private userId: string | null = null;
  private sessionId: string;
  private sessionStartTime: number;

  constructor() {
    this.sessionId = this.generateSessionId();
    this.sessionStartTime = Date.now();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // In production, initialize your analytics SDK here
      // Example: await Analytics.setup('YOUR_API_KEY');

      this.isInitialized = true;
      this.trackEvent(AnalyticsEvent.DISCOVERY_SESSION_START);
    } catch (error) {
      console.error('Failed to initialize analytics:', error);
    }
  }

  identify(userId: string, properties?: UserProperties): void {
    this.userId = userId;

    const enrichedProperties = {
      ...properties,
      platform: Platform.OS,
      appVersion: Constants.expoConfig?.version,
      buildNumber:
        Constants.expoConfig?.ios?.buildNumber || Constants.expoConfig?.android?.versionCode,
      deviceType: Constants.deviceName,
    };

    // In production, send to analytics service
    console.log('Analytics: Identify user', userId, enrichedProperties);
  }

  trackEvent(event: AnalyticsEvent, properties?: AnalyticsProperties): void {
    if (!this.isInitialized) {
      console.warn('Analytics not initialized, skipping event:', event);
      return;
    }

    const enrichedProperties = {
      ...properties,
      sessionId: this.sessionId,
      sessionDuration: Math.floor((Date.now() - this.sessionStartTime) / 1000),
      platform: Platform.OS,
      timestamp: new Date().toISOString(),
    };

    // In production, send to analytics service
    console.log('Analytics: Track event', event, enrichedProperties);
  }

  trackScreen(screenName: string, properties?: AnalyticsProperties): void {
    this.trackEvent(`Screen View: ${screenName}` as AnalyticsEvent, properties);
  }

  trackTiming(category: string, value: number, properties?: AnalyticsProperties): void {
    const timingProperties = {
      ...properties,
      category,
      value,
      unit: 'milliseconds',
    };

    this.trackEvent(`Timing: ${category}` as AnalyticsEvent, timingProperties);
  }

  setUserProperty(key: string, value: any): void {
    // In production, update user properties in analytics service
    console.log('Analytics: Set user property', key, value);
  }

  reset(): void {
    this.userId = null;
    this.sessionId = this.generateSessionId();
    this.sessionStartTime = Date.now();

    // In production, reset analytics user
    console.log('Analytics: User reset');
  }

  private generateSessionId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  // Helper methods for common tracking patterns
  trackSwipe(
    direction: 'left' | 'right',
    targetUserId: string,
    properties?: AnalyticsProperties,
  ): void {
    const event = direction === 'left' ? AnalyticsEvent.SWIPE_LEFT : AnalyticsEvent.SWIPE_RIGHT;
    this.trackEvent(event, {
      targetUserId,
      ...properties,
    });
  }

  trackMessageSent(
    conversationId: string,
    messageType: 'text' | 'spice',
    properties?: AnalyticsProperties,
  ): void {
    const event =
      messageType === 'spice' ? AnalyticsEvent.SPICE_MESSAGE_SENT : AnalyticsEvent.MESSAGE_SENT;
    this.trackEvent(event, {
      conversationId,
      messageType,
      ...properties,
    });
  }

  trackTaskCompleted(taskType: string, reward: number, properties?: AnalyticsProperties): void {
    this.trackEvent(AnalyticsEvent.TASK_COMPLETED, {
      taskType,
      reward,
      ...properties,
    });
  }

  trackSubscriptionEvent(
    action: 'view' | 'start' | 'cancel' | 'renew',
    plan?: string,
    properties?: AnalyticsProperties,
  ): void {
    const eventMap = {
      view: AnalyticsEvent.SUBSCRIPTION_SCREEN_VIEWED,
      start: AnalyticsEvent.SUBSCRIPTION_STARTED,
      cancel: AnalyticsEvent.SUBSCRIPTION_CANCELLED,
      renew: AnalyticsEvent.SUBSCRIPTION_RENEWED,
    };

    this.trackEvent(eventMap[action], {
      plan,
      ...properties,
    });
  }
}

export const analytics = new AnalyticsService();
