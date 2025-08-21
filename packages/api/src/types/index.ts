import type {
  UserId,
  MatchId,
  ConversationId,
  MessageId,
  SpiceMessageId,
  TaskId,
  BadgeId,
  TransactionId,
} from '@pepper/shared';

// API-specific interfaces that use branded types
export interface Match {
  id: MatchId;
  userAId: UserId;
  userBId: UserId;
  matchedAt: Date;
  unmatchedAt?: Date;
  conversationStartedAt?: Date;
  streakCount: number;
  lastMessageAt?: Date;
}

export interface ConversationDetail {
  id: ConversationId;
  matchId: MatchId;
  participants: Array<{
    userId: UserId;
    username: string;
    profilePhotoUrl?: string;
    datingType: string;
  }>;
  lastMessage?: {
    content: string;
    senderId: UserId;
    createdAt: Date;
  };
  messageCount: number;
  unreadCount?: number;
  createdAt: Date;
}

export interface MessageDetail {
  id: MessageId;
  conversationId?: ConversationId;
  senderId: UserId;
  content: string;
  createdAt: Date;
  readAt?: Date;
  editedAt?: Date;
  reactions?: Array<{
    userId: UserId;
    emoji: string;
  }>;
}

export interface SpiceMessageDetail {
  id: SpiceMessageId;
  senderId: UserId;
  recipientId: UserId;
  content: string;
  pepperCost: number;
  createdAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
  refundedAt?: Date;
  transactionId?: TransactionId;
}

export interface DailyTask {
  id: TaskId;
  type: 'login' | 'post' | 'share' | 'update_profile' | 'send_message' | 'add_photo';
  title: string;
  description: string;
  points: number;
  completed: boolean;
}

export interface TaskProgress {
  userId: UserId;
  date: string;
  completedTasks: TaskId[];
  totalProgress: number;
  lastPepperEarned?: Date;
}

export interface FollowStats {
  followerCount: number;
  followingCount: number;
  isFollowing?: boolean;
  isFollowedBy?: boolean;
  isMatched?: boolean;
}

export interface DiscoveryProfile {
  id: UserId;
  username: string;
  datingType: string;
  age: number;
  bio?: string;
  photoUrls: string[];
  interests: string[];
  distance: number;
  discoveryScore: number;
  isVerified: boolean;
  badges: Array<{
    id: BadgeId;
    name: string;
    iconUrl?: string;
  }>;
}

export interface DiscoveryFilters {
  radiusKm: number;
  datingTypes?: string[];
  ageRange?: {
    min: number;
    max: number;
  };
}
