// Authentication
export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 10;
export const MAX_OTP_ATTEMPTS = 3;
export const OTP_COOLDOWN_MINUTES = 30;

// Pepper Economy
export const DAILY_TASKS_COUNT = 3;
export const TASKS_FOR_ONE_PEPPER = 15;
export const PEPPER_COST_SPICE_UP = 1;
export const SPICE_UP_REFUND_HOURS = 72;
export const MAX_SPICE_UPS_PER_DAY = 3;

// Profile
export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 6;
export const MAX_BIO_LENGTH = 300;
export const MAX_INTERESTS = 10;
export const MAX_FOLLOWS = 5000;

// Discovery
export const DEFAULT_DISCOVERY_RADIUS_KM = 50;
export const MIN_DISCOVERY_RADIUS_KM = 10;
export const MAX_DISCOVERY_RADIUS_KM = 200;
export const DISCOVERY_PAGE_SIZE = 20;

// Streaks
export const STREAK_WINDOW_HOURS = 24;
export const STREAK_WARNING_HOURS = 22;
export const STREAK_MILESTONES = [7, 14, 30, 60, 100];

// Reviews
export const MIN_MESSAGES_FOR_REVIEW = 5;
export const REVIEW_EDIT_WINDOW_HOURS = 1;
export const MAX_REVIEW_LENGTH = 300;
export const REVIEW_FLAG_RESOLUTION_HOURS = 72;

// Rate Limiting
export const RATE_LIMIT_WINDOW_MS = 3600000; // 1 hour
export const MAX_REQUESTS_PER_WINDOW = 100;
export const SPAM_COOLDOWN_HOURS = 1;
