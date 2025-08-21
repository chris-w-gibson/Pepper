import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { buildServer } from '../src/server';
import type { FastifyInstance } from 'fastify';
import { db } from '../src/db';
import jwt from 'jsonwebtoken';
import type { UserId } from '@pepper/shared';

describe('/api/v1 follow endpoints', () => {
  let app: FastifyInstance;
  let userA: { id: UserId; token: string };
  let userB: { id: UserId; token: string };

  beforeAll(async () => {
    app = buildServer();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Clean up test data
    await db.deleteFrom('follows').execute();
    await db.deleteFrom('matches').execute();
    await db.deleteFrom('profiles').execute();
    await db.deleteFrom('users').execute();

    // Create test users
    const userAData = await db
      .insertInto('users')
      .values({
        username: 'userA',
        phone_number: '+1234567890',
        date_of_birth: new Date('2000-01-01'),
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    const userBData = await db
      .insertInto('users')
      .values({
        username: 'userB',
        phone_number: '+0987654321',
        date_of_birth: new Date('2000-01-01'),
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    // Create profiles
    await db.insertInto('profiles').values({ user_id: userAData.id }).execute();
    await db.insertInto('profiles').values({ user_id: userBData.id }).execute();

    // Generate tokens
    const secret = process.env.JWT_SECRET || 'test-secret';
    userA = {
      id: userAData.id as UserId,
      token: jwt.sign({ userId: userAData.id }, secret),
    };
    userB = {
      id: userBData.id as UserId,
      token: jwt.sign({ userId: userBData.id }, secret),
    };
  });

  describe('POST /follow', () => {
    it('should allow user to follow another user', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/follow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.success).toBe(true);
      expect(body.matched).toBe(false);

      // Verify follow was created
      const follow = await db
        .selectFrom('follows')
        .select(['follower_id', 'following_id'])
        .where('follower_id', '=', userA.id)
        .where('following_id', '=', userB.id)
        .executeTakeFirst();

      expect(follow).toBeTruthy();
    });

    it('should create match when both users follow each other', async () => {
      // User A follows User B
      await app.inject({
        method: 'POST',
        url: '/api/v1/follow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      // User B follows User A
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/follow',
        headers: {
          authorization: `Bearer ${userB.token}`,
        },
        payload: {
          userId: userA.id,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.success).toBe(true);
      expect(body.matched).toBe(true);

      // Verify match was created
      const match = await db
        .selectFrom('matches')
        .selectAll()
        .where((eb) =>
          eb.or([
            eb.and([eb('user_a_id', '=', userA.id), eb('user_b_id', '=', userB.id)]),
            eb.and([eb('user_a_id', '=', userB.id), eb('user_b_id', '=', userA.id)]),
          ]),
        )
        .executeTakeFirst();

      expect(match).toBeTruthy();
      expect(match?.streak_count).toBe(0);
    });

    it('should prevent duplicate follows', async () => {
      // First follow
      await app.inject({
        method: 'POST',
        url: '/api/v1/follow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      // Attempt duplicate follow
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/follow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      expect(response.statusCode).toBe(409);
    });
  });

  describe('POST /unfollow', () => {
    beforeEach(async () => {
      // Setup: User A follows User B
      await db
        .insertInto('follows')
        .values({
          follower_id: userA.id,
          following_id: userB.id,
        })
        .execute();
    });

    it('should allow user to unfollow another user', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/unfollow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.success).toBe(true);

      // Verify follow was deleted
      const follow = await db
        .selectFrom('follows')
        .select(['follower_id', 'following_id'])
        .where('follower_id', '=', userA.id)
        .where('following_id', '=', userB.id)
        .executeTakeFirst();

      expect(follow).toBeFalsy();
    });

    it('should remove match when unfollowing', async () => {
      // Setup: Create mutual follow and match
      await db
        .insertInto('follows')
        .values({
          follower_id: userB.id,
          following_id: userA.id,
        })
        .execute();

      await db
        .insertInto('matches')
        .values({
          user_a_id: userA.id,
          user_b_id: userB.id,
        })
        .execute();

      // User A unfollows User B
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/unfollow',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
        payload: {
          userId: userB.id,
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify match was soft deleted
      const match = await db
        .selectFrom('matches')
        .select(['unmatched_at'])
        .where('user_a_id', '=', userA.id)
        .where('user_b_id', '=', userB.id)
        .executeTakeFirst();

      expect(match?.unmatched_at).toBeTruthy();
    });
  });

  describe('GET /users/:userId/follow-stats', () => {
    beforeEach(async () => {
      // Create some followers and following relationships
      const userC = await db
        .insertInto('users')
        .values({
          username: 'userC',
          email: 'userc@example.com',
          date_of_birth: new Date('2000-01-01'),
        })
        .returning(['id'])
        .executeTakeFirstOrThrow();

      await db.insertInto('profiles').values({ user_id: userC.id }).execute();

      // User C follows User A
      await db
        .insertInto('follows')
        .values({
          follower_id: userC.id,
          following_id: userA.id,
        })
        .execute();

      // User A follows User B
      await db
        .insertInto('follows')
        .values({
          follower_id: userA.id,
          following_id: userB.id,
        })
        .execute();
    });

    it('should return correct follow statistics', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/v1/users/${userA.id}/follow-stats`,
        headers: {
          authorization: `Bearer ${userB.token}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.followerCount).toBe(1);
      expect(body.followingCount).toBe(1);
      expect(body.isFollowing).toBe(false);
      expect(body.isFollowedBy).toBe(true);
      expect(body.isMatched).toBe(false);
    });
  });

  describe('GET /matches', () => {
    it('should return user matches', async () => {
      // Create a match
      await db
        .insertInto('follows')
        .values([
          { follower_id: userA.id, following_id: userB.id },
          { follower_id: userB.id, following_id: userA.id },
        ])
        .execute();

      await db
        .insertInto('matches')
        .values({
          user_a_id: userA.id,
          user_b_id: userB.id,
          streak_count: 5,
        })
        .execute();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/matches',
        headers: {
          authorization: `Bearer ${userA.token}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.matches).toHaveLength(1);
      expect(body.matches[0].userId).toBe(userB.id);
      expect(body.matches[0].username).toBe('userB');
      expect(body.matches[0].streakCount).toBe(5);
    });
  });
});
