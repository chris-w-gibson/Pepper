import { FastifyPluginAsync } from 'fastify';
import { BlockService } from '../services/block.service';
import type { UserId, BlockId } from '@pepper/shared';

const blockService = new BlockService();

interface BlockUserRequest {
  userId: UserId;
  reason?: string;
}

interface BlockUserResponse {
  blockId?: BlockId;
  blocked?: boolean;
  error?: string;
}

interface GetBlockedUsersResponse {
  blockedUsers: Array<{
    blockId: BlockId;
    blockedUserId: UserId;
    reason?: string;
    blockedAt: Date;
  }>;
  total: number;
}

const blockRoutes: FastifyPluginAsync = async (fastify) => {
  // Block a user
  fastify.post<{ Body: BlockUserRequest; Reply: BlockUserResponse }>(
    '/users/:userId/block',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const currentUserId = request.user.id;
      const { userId: targetUserId } = request.params as { userId: string };
      const { reason } = request.body;

      if (currentUserId === targetUserId) {
        return reply.code(400).send({ error: 'Cannot block yourself' });
      }

      try {
        const result = await blockService.blockUser({
          blockerId: currentUserId,
          blockedId: targetUserId as UserId,
          reason,
        });

        return reply.send({
          blockId: result.id,
          blocked: true,
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'User is already blocked') {
          return reply.code(409).send({ error: 'User is already blocked' });
        }
        throw error;
      }
    },
  );

  // Unblock a user
  fastify.delete(
    '/users/:userId/block',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const currentUserId = request.user.id;
      const { userId: targetUserId } = request.params as { userId: string };

      try {
        await blockService.unblockUser(currentUserId, targetUserId as UserId);
        return reply.send({ unblocked: true });
      } catch (error) {
        if (error instanceof Error && error.message === 'No active block found') {
          return reply.code(404).send({ error: 'No active block found' });
        }
        throw error;
      }
    },
  );

  // Get list of blocked users
  fastify.get<{ Reply: GetBlockedUsersResponse }>(
    '/blocks',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const currentUserId = request.user.id;
      const { limit = 20, offset = 0 } = request.query as {
        limit?: number;
        offset?: number;
      };

      const blockedUsers = await blockService.getBlockedUsers(
        currentUserId,
        Number(limit),
        Number(offset),
      );

      return reply.send({
        blockedUsers: blockedUsers.map((block) => ({
          blockId: block.id,
          blockedUserId: block.blockedId,
          reason: block.reason,
          blockedAt: block.createdAt,
        })),
        total: blockedUsers.length,
      });
    },
  );

  // Check if a user is blocked
  fastify.get(
    '/users/:userId/blocked',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const currentUserId = request.user.id;
      const { userId: targetUserId } = request.params as { userId: string };

      const isBlocked = await blockService.isUserBlocked(currentUserId, targetUserId as UserId);

      return reply.send({ blocked: isBlocked });
    },
  );
};

export default blockRoutes;
