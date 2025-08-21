import { z } from 'zod';
import type { UserId, DatingType } from '@pepper/shared';

// Follow user
export const followUserSchema = z.object({
  userId: z.string().uuid(),
});

export type FollowUserRequest = z.infer<typeof followUserSchema>;

export interface FollowUserResponse {
  success: boolean;
  matched: boolean;
}

// Unfollow user
export const unfollowUserSchema = z.object({
  userId: z.string().uuid(),
});

export type UnfollowUserRequest = z.infer<typeof unfollowUserSchema>;

export interface UnfollowUserResponse {
  success: boolean;
}

// Get follow stats
export interface GetFollowStatsResponse {
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isFollowedBy: boolean;
  isMatched: boolean;
}

// User list item
export interface UserListItem {
  id: UserId;
  username: string;
  datingType: DatingType;
  profilePhotoUrl?: string;
  followedAt?: string;
}

// Get followers
export interface GetFollowersResponse {
  users: UserListItem[];
  hasMore: boolean;
}

// Get following
export interface GetFollowingResponse {
  users: UserListItem[];
  hasMore: boolean;
}

// Match item
export interface MatchItem {
  matchId: string;
  userId: UserId;
  username: string;
  datingType: DatingType;
  profilePhotoUrl?: string;
  matchedAt: string;
  streakCount: number;
  lastMessageAt?: string;
}

// Get matches
export interface GetMatchesResponse {
  matches: MatchItem[];
}
