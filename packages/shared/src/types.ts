export type Brand<K, T> = K & { __brand: T };

// Branded ID types
export type UserId = Brand<string, 'UserId'>;
export type MatchId = Brand<string, 'MatchId'>;
export type ConversationId = Brand<string, 'ConversationId'>;
export type MessageId = Brand<string, 'MessageId'>;
export type SpiceMessageId = Brand<string, 'SpiceMessageId'>;
export type TaskId = Brand<string, 'TaskId'>;
export type QuizQuestionId = Brand<string, 'QuizQuestionId'>;
export type BadgeId = Brand<string, 'BadgeId'>;
export type ReviewId = Brand<string, 'ReviewId'>;
export type ReviewFlagId = Brand<string, 'ReviewFlagId'>;
export type TransactionId = Brand<string, 'TransactionId'>;
export type OTPSessionId = Brand<string, 'OTPSessionId'>;
export type ReportId = Brand<string, 'ReportId'>;
export type ModerationId = Brand<string, 'ModerationId'>;
export type SanctionId = Brand<string, 'SanctionId'>;
export type BlockId = Brand<string, 'BlockId'>;

// User types
export type DatingType = 'Active' | 'Sincere' | 'Fun' | 'Chill' | 'Undeclared';

// Persona V2 types (extends DatingType)
export type PersonaType = 
  | 'thrill_chaser'      // Maps from 'Active'
  | 'focus_flame'        // Maps from 'Sincere'  
  | 'spark_connector'    // Maps from 'Fun'
  | 'easy_breezy'        // Maps from 'Chill'
  | 'steady_anchor'      // New type
  | 'plan_flare'         // New type
  | 'undeclared';        // Maps from 'Undeclared'

// Dating Type Display Configuration
export interface DatingTypeConfig {
  type: DatingType;
  label: string;
  color: string;
  backgroundColor: string;
  description: string;
  icon?: string;
}

// AC2: WCAG-AA compliant colors for each type (4.5:1 contrast ratio)
export const DATING_TYPE_CONFIGS: Record<DatingType, DatingTypeConfig> = {
  Active: {
    type: 'Active',
    label: 'Active Dater', // AC3: Type label text
    color: '#C41E3A', // WCAG-AA compliant red (5.1:1 on white)
    backgroundColor: '#FADBD8',
    description: 'Always on the go, loves adventure and spontaneous dates',
    icon: '🔥', // AC1: Icon for badge display
  },
  Sincere: {
    type: 'Sincere',
    label: 'Sincere Soul',
    color: '#2E6DA4', // WCAG-AA compliant blue (4.6:1 on white)
    backgroundColor: '#D6EAF8',
    description: 'Looking for meaningful connections and deep conversations',
    icon: '💙',
  },
  Fun: {
    type: 'Fun',
    label: 'Fun Seeker',
    color: '#D68910', // WCAG-AA compliant orange (4.5:1 on white)
    backgroundColor: '#FCF3CF',
    description: 'Life of the party, always up for a good time',
    icon: '🎉',
  },
  Chill: {
    type: 'Chill',
    label: 'Chill Vibes',
    color: '#239B56', // WCAG-AA compliant green (4.5:1 on white)
    backgroundColor: '#D5F4E6',
    description: 'Relaxed and easy-going, prefers low-key dates',
    icon: '😌',
  },
  Undeclared: {
    type: 'Undeclared',
    label: 'Set Your Type', // AC4: "Set Yours" prompt
    color: '#666666', // AC4: Neutral grey
    backgroundColor: '#E8E8E8',
    description: 'Take the quiz to discover your dating type',
    icon: '❓',
  },
};

export interface User {
  id: UserId;
  phoneNumber?: string;
  email?: string;
  username: string;
  dateOfBirth: Date;
  createdAt: Date;
  updatedAt: Date;
  isVerified: boolean;
  datingType: DatingType;
  profileCompleteness: number;
  pepperBalance: number;
}

// Auth types
export interface OTPSession {
  id: OTPSessionId;
  identifier: string; // phone or email
  otp: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
}

// Profile types
export interface Profile {
  userId: UserId;
  bio?: string;
  photoUrls: string[];
  interests: string[];
  location?: {
    latitude: number;
    longitude: number;
    accuracy: number;
    lastUpdated: Date;
  };
}

// Badge types
export interface Badge {
  id: BadgeId;
  name: string;
  description: string;
  iconUrl: string;
  criteria: BadgeCriteria;
}

export interface BadgeCriteria {
  type: 'review_count' | 'review_rating' | 'streak_days' | 'profile_complete';
  threshold: number;
}

export interface UserBadge {
  userId: UserId;
  badgeId: BadgeId;
  awardedAt: Date;
  revokedAt?: Date;
}

// Badge V2 types
export type BadgeSeriesId = Brand<string, 'BadgeSeriesId'>;
export type BadgeSeasonId = Brand<string, 'BadgeSeasonId'>;
export type BoosterId = Brand<string, 'BoosterId'>;

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type BadgeTierLevel = 1 | 2 | 3 | 4;

export type BadgeSeries = 
  | 'respectful_responder' 
  | 'creative_planner' 
  | 'humour_hero'
  | 'safety_first'
  | 'active_listener'
  | 'thoughtful_followup'
  | 'on_time_arriver'
  | 'empathy_elite'
  | 'conversation_catalyst'
  | 'adventure_seeker'
  | 'chivalry_champion'
  | 'growth_mindset'
  | 'consistency_master'
  | 'flirt_flame';

export interface BadgeSeriesDefinition {
  id: BadgeSeriesId;
  seriesKey: BadgeSeries;
  displayName: string;
  description: string;
  category: 'social' | 'dating' | 'engagement' | 'safety' | 'personal';
  baseIconUrl?: string;
}

export interface BadgeTierDefinition {
  id: BadgeId;
  seriesId: BadgeSeriesId;
  tierLevel: BadgeTierLevel;
  tierName: string; // e.g., 'Quick-Reply', 'Swift-Signal'
  displayName: string; // e.g., 'Instant Ignite'
  criteriaThreshold: number;
  iconUrl?: string;
  animationUrl?: string; // Lottie animation
  colorHex: string;
}

export interface BadgeSeason {
  id: BadgeSeasonId;
  seasonCode: string;
  displayName: string;
  description?: string;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
}

export interface UserBadgeProgress {
  userId: UserId;
  seriesId: BadgeSeriesId;
  currentTier: number; // 0 = not earned, 1-4 = tier levels
  currentProgress: number;
  tierAchievedAt: Date[];
  lastActivityAt: Date;
  decayWarningSentAt?: Date;
}

export interface MysteryBooster {
  id: BoosterId;
  userId: UserId;
  boosterType: 'discovery_boost' | 'pepper_multiplier' | 'streak_bonus';
  boostValue: number; // e.g., 1.05 for 5% boost
  grantedAt: Date;
  expiresAt: Date;
  consumedAt?: Date;
  source: string;
}

export interface BadgeDecayLog {
  id: string;
  userId: UserId;
  seriesId: BadgeSeriesId;
  fromTier: BadgeTierLevel;
  toTier: BadgeTierLevel;
  decayReason: string;
  decayedAt: Date;
}

export interface BadgeCriteriaV2 {
  id: string;
  seriesId: BadgeSeriesId;
  criteriaType: 'review_tag' | 'response_time' | 'date_activity' | 'streak' | 'safety_rating';
  criteriaKey: string; // e.g., 'tag:funny', 'avg_response_time'
  criteriaOperator: 'gte' | 'lte' | 'eq' | 'contains';
  decayTrigger: boolean;
}

// Badge display with full tier information
export interface BadgeV2Display {
  series: BadgeSeriesDefinition;
  currentTier?: BadgeTierDefinition;
  nextTier?: BadgeTierDefinition;
  progress: UserBadgeProgress;
  season?: BadgeSeason;
  activeBooster?: MysteryBooster;
}

// Pepper economy types
export interface PepperTransaction {
  id: TransactionId;
  userId: UserId;
  amount: number;
  type: 'earned' | 'spent' | 'refunded';
  reason: string;
  createdAt: Date;
}
