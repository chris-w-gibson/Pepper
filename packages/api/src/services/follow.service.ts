import { db } from '../db';
import type { UserId, DatingType } from '@pepper/shared';
import { MAX_FOLLOWS } from '@pepper/shared';
import { AnalyticsService } from './analytics.service';

export interface FollowStats {
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isFollowedBy: boolean;
  isMatched: boolean;
}

export class FollowService {
  private analyticsService = new AnalyticsService();
  async follow(followerId: string, followingId: string): Promise<{ matched: boolean }> {
    if (followerId === followingId) {
      throw new Error('Cannot follow yourself');
    }

    // Check if already following
    const existingFollow = await db
      .selectFrom('follows')
      .select('follower_id')
      .where('follower_id', '=', followerId)
      .where('following_id', '=', followingId)
      .executeTakeFirst();

    if (existingFollow) {
      throw new Error('Already following this user');
    }

    // Check follow limit
    const user = await db
      .selectFrom('users')
      .select('following_count')
      .where('id', '=', followerId)
      .executeTakeFirst();

    if (user && user.following_count >= MAX_FOLLOWS) {
      throw new Error(`Cannot follow more than ${MAX_FOLLOWS} users`);
    }

    // Insert follow
    await db
      .insertInto('follows')
      .values({
        follower_id: followerId,
        following_id: followingId,
      })
      .execute();

    // Check if this created a match (the trigger handles it, but we need to check)
    const match = await db
      .selectFrom('matches')
      .select('id')
      .where((eb) =>
        eb.and([
          eb('unmatched_at', 'is', null),
          eb.or([
            eb.and([
              eb('user_a_id', '=', followerId < followingId ? followerId : followingId),
              eb('user_b_id', '=', followerId < followingId ? followingId : followerId),
            ]),
          ]),
        ]),
      )
      .executeTakeFirst();

    // Track follow event
    await this.analyticsService.trackEvent({
      userId: followerId as UserId,
      eventName: 'user_follow',
      properties: {
        followingId,
        matched: !!match,
        source: 'discovery', // This could be passed as a parameter
      },
    });

    // Track match creation if it happened
    if (match) {
      await this.analyticsService.trackEvent({
        userId: followerId as UserId,
        eventName: 'match_created',
        properties: {
          matchId: match.id,
          otherUserId: followingId,
          source: 'mutual_follow',
        },
      });
    }

    return { matched: !!match };
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    const result = await db
      .deleteFrom('follows')
      .where('follower_id', '=', followerId)
      .where('following_id', '=', followingId)
      .executeTakeFirst();

    if (result.numDeletedRows === 0n) {
      throw new Error('Not following this user');
    }
  }

  async getFollowStats(userId: string, targetUserId: string): Promise<FollowStats> {
    // Get user stats
    const targetUser = await db
      .selectFrom('users')
      .select(['follower_count', 'following_count'])
      .where('id', '=', targetUserId)
      .executeTakeFirst();

    if (!targetUser) {
      throw new Error('User not found');
    }

    // Check if current user follows target
    const isFollowing = await db
      .selectFrom('follows')
      .select('follower_id')
      .where('follower_id', '=', userId)
      .where('following_id', '=', targetUserId)
      .executeTakeFirst();

    // Check if target follows current user
    const isFollowedBy = await db
      .selectFrom('follows')
      .select('follower_id')
      .where('follower_id', '=', targetUserId)
      .where('following_id', '=', userId)
      .executeTakeFirst();

    // Check if matched
    const isMatched = await db
      .selectFrom('matches')
      .select('id')
      .where('unmatched_at', 'is', null)
      .where((eb) =>
        eb.or([
          eb.and([
            eb('user_a_id', '=', userId < targetUserId ? userId : targetUserId),
            eb('user_b_id', '=', userId < targetUserId ? targetUserId : userId),
          ]),
        ]),
      )
      .executeTakeFirst();

    return {
      followerCount: targetUser.follower_count,
      followingCount: targetUser.following_count,
      isFollowing: !!isFollowing,
      isFollowedBy: !!isFollowedBy,
      isMatched: !!isMatched,
    };
  }

  async getFollowers(
    userId: string,
    limit = 50,
    offset = 0,
  ): Promise<
    Array<{
      id: UserId;
      username: string;
      datingType: DatingType;
      profilePhotoUrl?: string;
      followedAt: Date;
    }>
  > {
    const followers = await db
      .selectFrom('follows')
      .innerJoin('users', 'follows.follower_id', 'users.id')
      .leftJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.id',
        'users.username',
        'users.dating_type',
        'profiles.photo_urls',
        'follows.created_at',
      ])
      .where('follows.following_id', '=', userId)
      .orderBy('follows.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    return followers.map((f) => ({
      id: f.id as UserId,
      username: f.username,
      datingType: f.dating_type as DatingType,
      profilePhotoUrl: f.photo_urls?.[0],
      followedAt: f.created_at,
    }));
  }

  async getFollowing(
    userId: string,
    limit = 50,
    offset = 0,
  ): Promise<
    Array<{
      id: UserId;
      username: string;
      datingType: DatingType;
      profilePhotoUrl?: string;
      followedAt: Date;
    }>
  > {
    const following = await db
      .selectFrom('follows')
      .innerJoin('users', 'follows.following_id', 'users.id')
      .leftJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.id',
        'users.username',
        'users.dating_type',
        'profiles.photo_urls',
        'follows.created_at',
      ])
      .where('follows.follower_id', '=', userId)
      .orderBy('follows.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    return following.map((f) => ({
      id: f.id as UserId,
      username: f.username,
      datingType: f.dating_type as DatingType,
      profilePhotoUrl: f.photo_urls?.[0],
      followedAt: f.created_at,
    }));
  }

  async getMatches(userId: string): Promise<
    Array<{
      matchId: string;
      userId: UserId;
      username: string;
      datingType: DatingType;
      profilePhotoUrl?: string;
      matchedAt: Date;
      streakCount: number;
      lastMessageAt?: Date;
    }>
  > {
    const matches = await db
      .selectFrom('matches')
      .innerJoin('users', (join) =>
        join.on((eb) =>
          eb.or([
            eb.and([
              eb('matches.user_a_id', '=', userId),
              eb('users.id', '=', eb.ref('matches.user_b_id')),
            ]),
            eb.and([
              eb('matches.user_b_id', '=', userId),
              eb('users.id', '=', eb.ref('matches.user_a_id')),
            ]),
          ]),
        ),
      )
      .leftJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'matches.id as match_id',
        'users.id',
        'users.username',
        'users.dating_type',
        'profiles.photo_urls',
        'matches.matched_at',
        'matches.streak_count',
        'matches.last_message_at',
      ])
      .where('matches.unmatched_at', 'is', null)
      .orderBy('matches.last_message_at', 'desc')
      .execute();

    return matches.map((m) => ({
      matchId: m.match_id,
      userId: m.id as UserId,
      username: m.username,
      datingType: m.dating_type,
      profilePhotoUrl: m.photo_urls?.[0],
      matchedAt: m.matched_at,
      streakCount: m.streak_count,
      lastMessageAt: m.last_message_at || undefined,
    }));
  }
}
