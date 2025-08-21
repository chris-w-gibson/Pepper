export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api/v1';
export const WS_URL = process.env.EXPO_PUBLIC_WS_URL || 'ws://localhost:3000';

export const DATING_TYPE_COLORS = {
  active: '#FF6B6B',
  sincere: '#4ECDC4',
  fun: '#FFE66D',
  chill: '#95E1D3',
  undeclared: '#B0B0B0',
} as const;

export const DATING_TYPE_LABELS = {
  active: 'Active Dater',
  sincere: 'Sincere',
  fun: 'Fun & Casual',
  chill: 'Chill & Easy',
  undeclared: 'Not Set',
} as const;

export const PEPPER_TASKS_PER_REWARD = 15;
export const SPICE_MESSAGE_COST = 1;
export const SPICE_MESSAGE_EXPIRY_HOURS = 72;

export const MAX_PHOTOS_FREE = 6;
export const MAX_PHOTOS_PEPPER_PLUS = 9;

export const MAX_BIO_LENGTH = 300;
export const MAX_INTERESTS = 10;

export const DISCOVERY_RADIUS_DEFAULT = 50; // km
export const DISCOVERY_RADIUS_MIN = 10;
export const DISCOVERY_RADIUS_MAX = 200;

export const MESSAGE_BATCH_SIZE = 20;
export const DISCOVERY_BATCH_SIZE = 10;

export const PEPPER_PLUS_FEATURES = {
  UNLIMITED_LIKES: 'unlimited_likes',
  ADVANCED_FILTERS: 'advanced_filters',
  SEE_WHO_LIKED: 'see_who_liked',
  PROFILE_BOOST: 'profile_boost',
  UNLIMITED_RADIUS: 'unlimited_radius',
  VIDEO_BIO: 'video_bio',
  EXTRA_PHOTOS: 'extra_photos',
} as const;

export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Network error. Please check your connection.',
  AUTH_REQUIRED: 'Please log in to continue.',
  INVALID_OTP: 'Invalid verification code. Please try again.',
  PROFILE_INCOMPLETE: 'Please complete your profile to continue.',
  INSUFFICIENT_PEPPERS: 'Not enough peppers for this action.',
  RATE_LIMITED: 'Too many attempts. Please try again later.',
} as const;