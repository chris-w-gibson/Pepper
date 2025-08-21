import { describe, expect, test, beforeEach, afterEach } from 'vitest';
import { BlockService } from '../block.service';
import { db } from '../../db';
import type { UserId } from '@pepper/shared';

describe('BlockService', () => {
  let blockService: BlockService;
  let testUserAId: UserId;
  let testUserBId: UserId;

  beforeEach(async () => {
    blockService = new BlockService();

    // Clean up test data
    await db.deleteFrom('user_blocks').execute();
    await db.deleteFrom('users').execute();

    // Create test users
    const userA = await db
      .insertInto('users')
      .values({
        username: 'test-user-a',
        phone_number: '+1234567890',
        date_of_birth: new Date('1995-01-01'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const userB = await db
      .insertInto('users')
      .values({
        username: 'test-user-b',
        phone_number: '+1234567891',
        date_of_birth: new Date('1996-01-01'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    testUserAId = userA.id as UserId;
    testUserBId = userB.id as UserId;
  });

  afterEach(async () => {
    await db.deleteFrom('user_blocks').execute();
    await db.deleteFrom('users').execute();
  });

  describe('blockUser', () => {
    test('successfully blocks a user', async () => {
      const blockData = {
        blockerId: testUserAId,
        blockedId: testUserBId,
        reason: 'spam',
      };

      const result = await blockService.blockUser(blockData);

      expect(result.blockerId).toBe(testUserAId);
      expect(result.blockedId).toBe(testUserBId);
      expect(result.reason).toBe('spam');
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.unblockedAt).toBeUndefined();
    });

    test('throws error when trying to block yourself', async () => {
      const blockData = {
        blockerId: testUserAId,
        blockedId: testUserAId,
      };

      await expect(blockService.blockUser(blockData)).rejects.toThrow('Cannot block yourself');
    });

    test('throws error when user is already blocked', async () => {
      const blockData = {
        blockerId: testUserAId,
        blockedId: testUserBId,
      };

      await blockService.blockUser(blockData);

      await expect(blockService.blockUser(blockData)).rejects.toThrow('User is already blocked');
    });

    test('re-blocks previously unblocked user', async () => {
      // Block user
      const blockData = {
        blockerId: testUserAId,
        blockedId: testUserBId,
        reason: 'initial reason',
      };
      await blockService.blockUser(blockData);

      // Unblock user
      await blockService.unblockUser(testUserAId, testUserBId);

      // Re-block with new reason
      const newBlockData = {
        blockerId: testUserAId,
        blockedId: testUserBId,
        reason: 'new reason',
      };
      const result = await blockService.blockUser(newBlockData);

      expect(result.reason).toBe('new reason');
      expect(result.unblockedAt).toBeUndefined();
    });
  });

  describe('unblockUser', () => {
    test('successfully unblocks a user', async () => {
      // First block the user
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });

      // Then unblock
      await blockService.unblockUser(testUserAId, testUserBId);

      // Verify user is unblocked
      const isBlocked = await blockService.isUserBlocked(testUserAId, testUserBId);
      expect(isBlocked).toBe(false);
    });

    test('throws error when no active block found', async () => {
      await expect(blockService.unblockUser(testUserAId, testUserBId)).rejects.toThrow(
        'No active block found',
      );
    });
  });

  describe('isUserBlocked', () => {
    test('returns true when user is blocked', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });

      const isBlocked = await blockService.isUserBlocked(testUserAId, testUserBId);
      expect(isBlocked).toBe(true);
    });

    test('returns false when user is not blocked', async () => {
      const isBlocked = await blockService.isUserBlocked(testUserAId, testUserBId);
      expect(isBlocked).toBe(false);
    });

    test('returns false when user was previously blocked but unblocked', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });
      await blockService.unblockUser(testUserAId, testUserBId);

      const isBlocked = await blockService.isUserBlocked(testUserAId, testUserBId);
      expect(isBlocked).toBe(false);
    });
  });

  describe('areUsersBlocking', () => {
    test('detects when user A blocks user B', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });

      const result = await blockService.areUsersBlocking(testUserAId, testUserBId);
      expect(result.aBlocksB).toBe(true);
      expect(result.bBlocksA).toBe(false);
    });

    test('detects when user B blocks user A', async () => {
      await blockService.blockUser({
        blockerId: testUserBId,
        blockedId: testUserAId,
      });

      const result = await blockService.areUsersBlocking(testUserAId, testUserBId);
      expect(result.aBlocksB).toBe(false);
      expect(result.bBlocksA).toBe(true);
    });

    test('detects mutual blocking', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });
      await blockService.blockUser({
        blockerId: testUserBId,
        blockedId: testUserAId,
      });

      const result = await blockService.areUsersBlocking(testUserAId, testUserBId);
      expect(result.aBlocksB).toBe(true);
      expect(result.bBlocksA).toBe(true);
    });

    test('returns false when no blocking exists', async () => {
      const result = await blockService.areUsersBlocking(testUserAId, testUserBId);
      expect(result.aBlocksB).toBe(false);
      expect(result.bBlocksA).toBe(false);
    });
  });

  describe('getBlockedUsers', () => {
    test('returns list of blocked users', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
        reason: 'spam',
      });

      const blockedUsers = await blockService.getBlockedUsers(testUserAId);

      expect(blockedUsers).toHaveLength(1);
      expect(blockedUsers[0].blockedId).toBe(testUserBId);
      expect(blockedUsers[0].reason).toBe('spam');
    });

    test('returns empty array when no users are blocked', async () => {
      const blockedUsers = await blockService.getBlockedUsers(testUserAId);
      expect(blockedUsers).toHaveLength(0);
    });

    test('does not include unblocked users', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });
      await blockService.unblockUser(testUserAId, testUserBId);

      const blockedUsers = await blockService.getBlockedUsers(testUserAId);
      expect(blockedUsers).toHaveLength(0);
    });
  });

  describe('filterBlockedUsers', () => {
    test('filters out blocked users', async () => {
      // Create third user
      const userC = await db
        .insertInto('users')
        .values({
          username: 'test-user-c',
          phone_number: '+1234567892',
          date_of_birth: new Date('1997-01-01'),
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      const testUserCId = userC.id as UserId;

      // Block user B
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });

      const userIds = [testUserBId, testUserCId];
      const allowedUsers = await blockService.filterBlockedUsers(testUserAId, userIds);

      expect(allowedUsers).toHaveLength(1);
      expect(allowedUsers).toContain(testUserCId);
      expect(allowedUsers).not.toContain(testUserBId);
    });

    test('returns empty array when all users are blocked', async () => {
      await blockService.blockUser({
        blockerId: testUserAId,
        blockedId: testUserBId,
      });

      const userIds = [testUserBId];
      const allowedUsers = await blockService.filterBlockedUsers(testUserAId, userIds);

      expect(allowedUsers).toHaveLength(0);
    });

    test('returns all users when none are blocked', async () => {
      const userIds = [testUserBId];
      const allowedUsers = await blockService.filterBlockedUsers(testUserAId, userIds);

      expect(allowedUsers).toHaveLength(1);
      expect(allowedUsers).toContain(testUserBId);
    });
  });
});
