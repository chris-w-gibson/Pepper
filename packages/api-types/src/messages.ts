import { z } from 'zod';
import type { Message, Conversation, SpiceMessage } from '@pepper/shared';

// Send message
export const sendMessageSchema = z.object({
  matchId: z.string().uuid(),
  content: z.string().min(1).max(1000),
});

export type SendMessageRequest = z.infer<typeof sendMessageSchema>;

export interface SendMessageResponse {
  message: Message;
}

// Get conversation
export interface GetConversationResponse {
  conversation: Conversation;
}

// Get messages
export interface GetMessagesResponse {
  messages: Message[];
  hasMore: boolean;
}

// Send spice message
export const sendSpiceMessageSchema = z.object({
  recipientId: z.string().uuid(),
  content: z.string().min(1).max(500),
});

export type SendSpiceMessageRequest = z.infer<typeof sendSpiceMessageSchema>;

export interface SendSpiceMessageResponse {
  spiceMessage: SpiceMessage;
  newPepperBalance: number;
}

// Get spice messages
export interface GetSpiceMessagesResponse {
  messages: SpiceMessage[];
}

// Respond to spice message
export const respondToSpiceMessageSchema = z.object({
  spiceMessageId: z.string().uuid(),
  action: z.enum(['accept', 'ignore']),
});

export type RespondToSpiceMessageRequest = z.infer<typeof respondToSpiceMessageSchema>;

export interface RespondToSpiceMessageResponse {
  success: boolean;
  followedBack?: boolean;
}

// React to message
export const reactToMessageSchema = z.object({
  messageId: z.string().uuid(),
  emoji: z.string().max(10),
});

export type ReactToMessageRequest = z.infer<typeof reactToMessageSchema>;

export interface ReactToMessageResponse {
  success: boolean;
}

// Get conversations list
export interface ConversationListItem {
  conversation: Conversation;
  match: {
    id: string;
    streakCount: number;
  };
}

export interface GetConversationsResponse {
  conversations: ConversationListItem[];
}
