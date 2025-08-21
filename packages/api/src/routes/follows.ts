import type { FastifyPluginAsync } from 'fastify';
import { FollowService } from '../services/follow.service';
import {
  followUserSchema,
  unfollowUserSchema,
  type FollowUserRequest,
  type FollowUserResponse,
  type UnfollowUserRequest,
  type UnfollowUserResponse,
  type GetFollowStatsResponse,
  type GetFollowersResponse,
  type GetFollowingResponse,
  type GetMatchesResponse,
} from '@pepper/api-types';

const followRoutes: FastifyPluginAsync = async (fastify) => {
  const followService = new FollowService();

  // Follow a user
  fastify.post<{ Body: FollowUserRequest; Reply: FollowUserResponse }>(
    '/follow',
    {
      preHandler: [
        fastify.authenticate,
        fastify.customRateLimit('follow', {
          requireCaptchaOnLimit: true,
        }),
      ],
      schema: {
        body: followUserSchema,
      },
    },
    async (request) => {
      const followerId = request.user!.id;
      const { userId: followingId } = request.body;

      try {
        const result = await followService.follow(followerId, followingId);

        return {
          success: true,
          matched: result.matched,
        };
      } catch (error) {
        const message = (error as Error).message;
        if (message.includes('yourself')) {
          throw fastify.httpErrors.badRequest('Cannot follow yourself');
        }
        if (message.includes('Already following')) {
          throw fastify.httpErrors.conflict('Already following this user');
        }
        if (message.includes('Cannot follow more')) {
          throw fastify.httpErrors.badRequest(message);
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to follow user');
      }
    },
  );

  // Unfollow a user
  fastify.post<{ Body: UnfollowUserRequest; Reply: UnfollowUserResponse }>(
    '/unfollow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: unfollowUserSchema,
      },
    },
    async (request) => {
      const followerId = request.user!.id;
      const { userId: followingId } = request.body;

      try {
        await followService.unfollow(followerId, followingId);

        return {
          success: true,
        };
      } catch (error) {
        const message = (error as Error).message;
        if (message.includes('Not following')) {
          throw fastify.httpErrors.notFound('Not following this user');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to unfollow user');
      }
    },
  );

  // Get follow stats for a user
  fastify.get<{ Params: { userId: string }; Reply: GetFollowStatsResponse }>(
    '/users/:userId/follow-stats',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const currentUserId = request.user!.id;
      const { userId: targetUserId } = request.params;

      try {
        const stats = await followService.getFollowStats(currentUserId, targetUserId);
        return stats;
      } catch (error) {
        if ((error as Error).message.includes('not found')) {
          throw fastify.httpErrors.notFound('User not found');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to get follow stats');
      }
    },
  );

  // Get user's followers
  fastify.get<{
    Params: { userId: string };
    Querystring: { limit?: string; offset?: string };
    Reply: GetFollowersResponse;
  }>(
    '/users/:userId/followers',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const { userId } = request.params;
      const limit = parseInt(request.query.limit || '50');
      const offset = parseInt(request.query.offset || '0');

      const followers = await followService.getFollowers(userId, limit, offset);

      return {
        users: followers.map((f) => ({
          ...f,
          followedAt: f.followedAt.toISOString(),
        })),
        hasMore: followers.length === limit,
      };
    },
  );

  // Get user's following
  fastify.get<{
    Params: { userId: string };
    Querystring: { limit?: string; offset?: string };
    Reply: GetFollowingResponse;
  }>(
    '/users/:userId/following',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const { userId } = request.params;
      const limit = parseInt(request.query.limit || '50');
      const offset = parseInt(request.query.offset || '0');

      const following = await followService.getFollowing(userId, limit, offset);

      return {
        users: following.map((f) => ({
          ...f,
          followedAt: f.followedAt.toISOString(),
        })),
        hasMore: following.length === limit,
      };
    },
  );

  // Get current user's matches
  fastify.get<{ Reply: GetMatchesResponse }>(
    '/matches',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user!.id;

      const matches = await followService.getMatches(userId);

      return {
        matches: matches.map((m) => ({
          ...m,
          matchedAt: m.matchedAt.toISOString(),
          lastMessageAt: m.lastMessageAt?.toISOString(),
        })),
      };
    },
  );
};

export default followRoutes;
