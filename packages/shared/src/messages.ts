import type { UserId } from './types';

export interface Message {
  id: string;
  conversationId: string;
  senderId: UserId;
  content: string;
  createdAt: Date;
  readAt?: Date;
  editedAt?: Date;
  deletedAt?: Date;
  reactions?: MessageReaction[];
}

export interface MessageReaction {
  userId: UserId;
  emoji: string;
  createdAt: Date;
}

export interface Conversation {
  id: string;
  matchId: string;
  participants: {
    userId: UserId;
    username: string;
    profilePhotoUrl?: string;
    datingType: string;
  }[];
  lastMessage?: {
    content: string;
    senderId: UserId;
    createdAt: Date;
  };
  messageCount: number;
  unreadCount: number;
  createdAt: Date;
}

export interface SpiceMessage {
  id: string;
  senderId: UserId;
  recipientId: UserId;
  content: string;
  pepperCost: number;
  createdAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
  refundedAt?: Date;
  sender?: {
    username: string;
    profilePhotoUrl?: string;
    datingType: string;
  };
}
