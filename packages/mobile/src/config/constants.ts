// API Configuration
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';
export const WS_URL = process.env.EXPO_PUBLIC_WS_URL || 'ws://localhost:3000/ws';

// App Configuration
export const APP_NAME = 'Pepper';
export const BUNDLE_ID = 'com.pepper.app';

// Storage Keys
export const STORAGE_KEYS = {
  AUTH_TOKEN: 'authToken',
  REFRESH_TOKEN: 'refreshToken',
  USER_DATA: 'userData',
  ONBOARDING_COMPLETE: 'onboardingComplete',
  PUSH_TOKEN: 'pushToken',
} as const;

// Navigation
export const NAVIGATION = {
  INITIAL_ROUTE_NAME: 'Welcome',
} as const;

// Dating Types
export const DATING_TYPES = {
  Active: {
    label: 'Active',
    emoji: '🔥',
    color: '#FF6B6B',
    description: 'Looking for something passionate and exciting',
  },
  Sincere: {
    label: 'Sincere',
    emoji: '💝',
    color: '#4ECDC4',
    description: 'Seeking genuine, meaningful connections',
  },
  Fun: {
    label: 'Fun',
    emoji: '🎉',
    color: '#FFE66D',
    description: 'Here for good times and laughter',
  },
  Chill: {
    label: 'Chill',
    emoji: '😎',
    color: '#95E1D3',
    description: 'Taking it easy, no pressure',
  },
} as const;

// Task Types
export const TASK_TYPES = {
  login: 'Daily Check-in',
  post: 'Share Something New',
  share_profile: 'Spread the Spice',
  update_profile: 'Keep it Fresh',
  send_message: 'Start a Conversation',
  add_photo: 'Picture Perfect',
} as const;

// Limits
export const LIMITS = {
  MAX_PHOTOS: 6,
  MAX_INTERESTS: 10,
  MAX_BIO_LENGTH: 500,
  MIN_BIO_LENGTH: 20,
  MAX_FOLLOWS: 150,
  MAX_SPICE_UPS_PER_DAY: 3,
  PEPPER_COST_SPICE_UP: 3,
  SPICE_UP_REFUND_HOURS: 24,
  DISCOVERY_PAGE_SIZE: 10,
  MESSAGES_PAGE_SIZE: 50,
} as const;

// Animations
export const ANIMATIONS = {
  DURATION: {
    FAST: 200,
    NORMAL: 300,
    SLOW: 500,
  },
  EASING: {
    IN: 'ease-in',
    OUT: 'ease-out',
    IN_OUT: 'ease-in-out',
  },
} as const;