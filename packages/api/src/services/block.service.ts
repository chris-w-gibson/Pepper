import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, BlockId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface BlockUserData {
  blockerId: UserId;
  blockedId: UserId;
  reason?: string;
}

export interface BlockDetails {
  id: BlockId;
  blockerId: UserId;
  blockedId: UserId;
  reason?: string;
  createdAt: Date;
  unblockedAt?: Date;
}

export class BlockService {
  async blockUser(data: BlockUserData, trx: KyselyDatabase = db): Promise<BlockDetails> {
    if (data.blockerId === data.blockedId) {
      throw new Error('Cannot block yourself');
    }

    // Check if already blocked
    const existingBlock = await trx
      .selectFrom('user_blocks')
      .select(['id', 'unblocked_at'])
      .where('blocker_id', '=', data.blockerId)
      .where('blocked_id', '=', data.blockedId)
      .executeTakeFirst();

    if (existingBlock && !existingBlock.unblocked_at) {
      throw new Error('User is already blocked');
    }

    let block;
    if (existingBlock) {
      // Re-block previously unblocked user
      block = await trx
        .updateTable('user_blocks')
        .set({
          reason: data.reason,
          unblocked_at: null,
        })
        .where('id', '=', existingBlock.id)
        .returningAll()
        .executeTakeFirstOrThrow();
    } else {
      // Create new block
      block = await trx
        .insertInto('user_blocks')
        .values({
          blocker_id: data.blockerId,
          blocked_id: data.blockedId,
          reason: data.reason,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    return {
      id: block.id as BlockId,
      blockerId: block.blocker_id as UserId,
      blockedId: block.blocked_id as UserId,
      reason: block.reason || undefined,
      createdAt: block.created_at,
      unblockedAt: block.unblocked_at || undefined,
    };
  }

  async unblockUser(blockerId: UserId, blockedId: UserId, trx: KyselyDatabase = db): Promise<void> {
    const result = await trx
      .updateTable('user_blocks')
      .set({ unblocked_at: new Date() })
      .where('blocker_id', '=', blockerId)
      .where('blocked_id', '=', blockedId)
      .where('unblocked_at', 'is', null)
      .execute();

    if (result.length === 0) {
      throw new Error('No active block found');
    }
  }

  async isUserBlocked(
    blockerId: UserId,
    targetUserId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<boolean> {
    const block = await trx
      .selectFrom('user_blocks')
      .select('id')
      .where('blocker_id', '=', blockerId)
      .where('blocked_id', '=', targetUserId)
      .where('unblocked_at', 'is', null)
      .executeTakeFirst();

    return !!block;
  }

  async areUsersBlocking(
    userAId: UserId,
    userBId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{ aBlocksB: boolean; bBlocksA: boolean }> {
    const blocks = await trx
      .selectFrom('user_blocks')
      .select(['blocker_id', 'blocked_id'])
      .where((eb) =>
        eb.or([
          eb.and([eb('blocker_id', '=', userAId), eb('blocked_id', '=', userBId)]),
          eb.and([eb('blocker_id', '=', userBId), eb('blocked_id', '=', userAId)]),
        ]),
      )
      .where('unblocked_at', 'is', null)
      .execute();

    const aBlocksB = blocks.some((b) => b.blocker_id === userAId && b.blocked_id === userBId);
    const bBlocksA = blocks.some((b) => b.blocker_id === userBId && b.blocked_id === userAId);

    return { aBlocksB, bBlocksA };
  }

  async getBlockedUsers(
    userId: UserId,
    limit: number = 20,
    offset: number = 0,
    trx: KyselyDatabase = db,
  ): Promise<BlockDetails[]> {
    const blocks = await trx
      .selectFrom('user_blocks')
      .selectAll()
      .where('blocker_id', '=', userId)
      .where('unblocked_at', 'is', null)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    return blocks.map((b) => ({
      id: b.id as BlockId,
      blockerId: b.blocker_id as UserId,
      blockedId: b.blocked_id as UserId,
      reason: b.reason || undefined,
      createdAt: b.created_at,
      unblockedAt: b.unblocked_at || undefined,
    }));
  }

  async getUsersWhoBlockedUser(userId: UserId, trx: KyselyDatabase = db): Promise<UserId[]> {
    const blocks = await trx
      .selectFrom('user_blocks')
      .select('blocker_id')
      .where('blocked_id', '=', userId)
      .where('unblocked_at', 'is', null)
      .execute();

    return blocks.map((b) => b.blocker_id as UserId);
  }

  async filterBlockedUsers(
    currentUserId: UserId,
    userIds: UserId[],
    trx: KyselyDatabase = db,
  ): Promise<UserId[]> {
    if (userIds.length === 0) {
      return [];
    }

    const blocks = await trx
      .selectFrom('user_blocks')
      .select(['blocker_id', 'blocked_id'])
      .where((eb) =>
        eb.or([
          eb.and([eb('blocker_id', '=', currentUserId), eb('blocked_id', 'in', userIds)]),
          eb.and([eb('blocker_id', 'in', userIds), eb('blocked_id', '=', currentUserId)]),
        ]),
      )
      .where('unblocked_at', 'is', null)
      .execute();

    const blockedIds = new Set<string>();

    blocks.forEach((block) => {
      if (block.blocker_id === currentUserId) {
        blockedIds.add(block.blocked_id);
      }
      if (block.blocked_id === currentUserId) {
        blockedIds.add(block.blocker_id);
      }
    });

    return userIds.filter((id) => !blockedIds.has(id));
  }
}
