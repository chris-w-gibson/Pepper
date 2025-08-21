export type UserId = string & { readonly brand: unique symbol };
export type MatchId = string & { readonly brand: unique symbol };
export type ConversationId = string & { readonly brand: unique symbol };
export type MessageId = string & { readonly brand: unique symbol };
export type TaskId = string & { readonly brand: unique symbol };
export type BadgeId = string & { readonly brand: unique symbol };
export type ReviewId = string & { readonly brand: unique symbol };

export interface User {
  id: UserId;
  username: string;
  email?: string;
  phone?: string;
  dateOfBirth: string;
  datingType?: DatingType;
  pepperBalance: number;
  isVerified: boolean;
  isPepperPlus: boolean;
  pepperPlusExpiresAt?: string;
  profileCompleteness: number;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface Profile {
  id: string;
  userId: UserId;
  bio?: string;
  interests?: string[];
  photoUrls?: string[];
  socialLinks?: Record<string, string>;
  location?: {
    lat: number;
    lng: number;
    accuracy?: number;
  };
}

export enum DatingType {
  ACTIVE = 'active',
  SINCERE = 'sincere',
  FUN = 'fun',
  CHILL = 'chill',
  UNDECLARED = 'undeclared',
}

export interface Match {
  id: MatchId;
  user: User; // The other user in the match
  profile: Profile; // The other user's profile
  conversationId: ConversationId;
  matchedAt: string;
  streakCount: number;
  lastMessageAt?: string;
  unreadCount: number;
}

export interface Message {
  id: MessageId;
  conversationId: ConversationId;
  senderId: UserId;
  content: string;
  replyToId?: MessageId;
  isSpiceMessage: boolean;
  readAt?: string;
  reactions?: Record<string, string[]>;
  createdAt: string;
  type?: 'text' | 'voice' | 'image';
  voiceMessage?: {
    uri: string;
    duration: number;
  };
  imageMessage?: {
    uri: string;
    width: number;
    height: number;
  };
}

export interface DailyTask {
  id: TaskId;
  type: TaskType;
  description: string;
  completed: boolean;
  completedAt?: string;
}

export enum TaskType {
  LOGIN = 'login',
  SEND_MESSAGE = 'send_message',
  UPDATE_PROFILE = 'update_profile',
  SHARE_PROFILE = 'share_profile',
  FOLLOW_USER = 'follow_user',
  LEAVE_REVIEW = 'leave_review',
}

export interface Badge {
  id: BadgeId;
  name: string;
  description: string;
  iconUrl?: string;
  awardedAt: string;
}

export interface Review {
  id: ReviewId;
  reviewerId: UserId;
  reviewedId: UserId;
  rating: number;
  comment?: string;
  isVerifiedMeeting: boolean;
  createdAt: string;
}

export interface DiscoveryProfile {
  user: User;
  profile: Profile;
  distance?: number;
  badges: Badge[];
  reviewStats: {
    averageRating: number;
    totalReviews: number;
  };
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface PepperTransaction {
  id: string;
  amount: number;
  category: string;
  description: string;
  createdAt: string;
}
