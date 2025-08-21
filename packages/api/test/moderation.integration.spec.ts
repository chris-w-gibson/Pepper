import { describe, expect, test, beforeEach, afterEach } from 'vitest';
import { buildServer } from '../src/server';
import type { FastifyInstance } from 'fastify';
import { db } from '../src/db';
import type { UserId, ReviewId, ReportId, ModerationId } from '@pepper/shared';

describe('Moderation Integration Tests', () => {
  let server: FastifyInstance;
  let userToken: string;
  let adminToken: string;
  let testUserId: UserId;
  let reportedUserId: UserId;
  let reviewId: ReviewId;

  beforeEach(async () => {
    server = buildServer();
    await server.ready();

    // Clean up test data
    await db.deleteFrom('user_sanctions').execute();
    await db.deleteFrom('user_reports').execute();
    await db.deleteFrom('moderation_queue').execute();
    await db.deleteFrom('review_flags').execute();
    await db.deleteFrom('reviews').execute();
    await db.deleteFrom('conversations').execute();
    await db.deleteFrom('matches').execute();
    await db.deleteFrom('follows').execute();
    await db.deleteFrom('profiles').execute();
    await db.deleteFrom('users').execute();

    // Create test users
    const user1 = await db
      .insertInto('users')
      .values({
        username: 'reporter',
        phone_number: '+1234567890',
        date_of_birth: new Date('1995-01-01'),
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();
    testUserId = user1.id as UserId;

    const user2 = await db
      .insertInto('users')
      .values({
        username: 'reported',
        phone_number: '+0987654321',
        date_of_birth: new Date('1996-01-01'),
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();
    reportedUserId = user2.id as UserId;

    // Create admin user
    const adminUser = await db
      .insertInto('users')
      .values({
        username: 'admin',
        phone_number: '+1111111111',
        date_of_birth: new Date('1990-01-01'),
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    // Generate tokens
    userToken = server.jwt.sign({
      id: testUserId,
      username: 'reporter',
    });

    adminToken = server.jwt.sign({
      id: adminUser.id,
      username: 'admin',
      isAdmin: true,
    });

    // Create a match and review for testing
    await db
      .insertInto('follows')
      .values([
        { follower_id: testUserId, following_id: reportedUserId },
        { follower_id: reportedUserId, following_id: testUserId },
      ])
      .execute();

    const match = await db
      .insertInto('matches')
      .values({
        user_a_id: testUserId,
        user_b_id: reportedUserId,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    const conversation = await db
      .insertInto('conversations')
      .values({
        match_id: match.id,
        message_count: 5,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    const review = await db
      .insertInto('reviews')
      .values({
        reviewer_id: testUserId,
        reviewed_user_id: reportedUserId,
        match_id: match.id,
        conversation_id: conversation.id,
        rating: 2,
        comment: 'Bad experience',
        total_messages_exchanged: 5,
        conversation_duration_days: 2,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    reviewId = review.id as ReviewId;
  });

  afterEach(async () => {
    await server.close();
  });

  describe('POST /api/v1/moderation/reports', () => {
    test('creates a user report', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/moderation/reports',
        headers: {
          authorization: `Bearer ${userToken}`,
        },
        payload: {
          reportedUserId,
          reportType: 'harassment',
          description: 'User sent inappropriate messages',
          contextType: 'message',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('reportId');
      expect(body).toHaveProperty('severityScore');
      expect(body.severityScore).toBeGreaterThanOrEqual(0);
      expect(body.severityScore).toBeLessThanOrEqual(100);
    });

    test('blocks underage users immediately', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/moderation/reports',
        headers: {
          authorization: `Bearer ${userToken}`,
        },
        payload: {
          reportedUserId,
          reportType: 'underage',
          description: 'User appears to be under 18',
        },
      });

      expect(response.statusCode).toBe(200);

      // Check if user was suspended
      const user = await db
        .selectFrom('users')
        .select(['is_suspended'])
        .where('id', '=', reportedUserId)
        .executeTakeFirst();

      expect(user?.is_suspended).toBe(true);
    });

    test('requires authentication', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/moderation/reports',
        payload: {
          reportedUserId,
          reportType: 'spam',
          description: 'Spam messages',
        },
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('POST /api/v1/moderation/reviews/:reviewId/flag', () => {
    test('flags a review', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `/api/v1/moderation/reviews/${reviewId}/flag`,
        headers: {
          authorization: `Bearer ${userToken}`,
        },
        payload: {
          reason: 'false_information',
          details: 'This review contains false claims',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('flagId');
      expect(body.reviewStatus).toBe('flagged');
    });
  });

  describe('GET /api/v1/moderation/users/:userId/status', () => {
    test('returns user moderation status', async () => {
      const response = await server.inject({
        method: 'GET',
        url: `/api/v1/moderation/users/${testUserId}/status`,
        headers: {
          authorization: `Bearer ${userToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('isSuspended');
      expect(body).toHaveProperty('activeRestrictions');
      expect(body).toHaveProperty('sanctions');
      expect(body).toHaveProperty('trustScore');
      expect(body).toHaveProperty('reportsAgainst');
      expect(body).toHaveProperty('reportsFiled');
    });

    test('prevents accessing other user status without admin', async () => {
      const response = await server.inject({
        method: 'GET',
        url: `/api/v1/moderation/users/${reportedUserId}/status`,
        headers: {
          authorization: `Bearer ${userToken}`,
        },
      });

      expect(response.statusCode).toBe(403);
    });

    test('allows admin to access any user status', async () => {
      const response = await server.inject({
        method: 'GET',
        url: `/api/v1/moderation/users/${reportedUserId}/status`,
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
    });
  });

  describe('Admin Routes', () => {
    describe('GET /api/v1/moderation/queue', () => {
      test('returns moderation queue for admin', async () => {
        // Create a report first
        await server.inject({
          method: 'POST',
          url: '/api/v1/moderation/reports',
          headers: {
            authorization: `Bearer ${userToken}`,
          },
          payload: {
            reportedUserId,
            reportType: 'harassment',
            description: 'Test report',
          },
        });

        const response = await server.inject({
          method: 'GET',
          url: '/api/v1/moderation/queue',
          headers: {
            authorization: `Bearer ${adminToken}`,
          },
        });

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.body);
        expect(body).toHaveProperty('items');
        expect(body).toHaveProperty('total');
        expect(body.items.length).toBeGreaterThan(0);
      });

      test('prevents non-admin access', async () => {
        const response = await server.inject({
          method: 'GET',
          url: '/api/v1/moderation/queue',
          headers: {
            authorization: `Bearer ${userToken}`,
          },
        });

        expect(response.statusCode).toBe(403);
      });
    });

    describe('POST /api/v1/moderation/queue/:moderationId/resolve', () => {
      test('resolves moderation item', async () => {
        // Create a report first
        const reportResponse = await server.inject({
          method: 'POST',
          url: '/api/v1/moderation/reports',
          headers: {
            authorization: `Bearer ${userToken}`,
          },
          payload: {
            reportedUserId,
            reportType: 'harassment',
            description: 'Test report',
          },
        });

        // Get moderation queue
        const queueResponse = await server.inject({
          method: 'GET',
          url: '/api/v1/moderation/queue',
          headers: {
            authorization: `Bearer ${adminToken}`,
          },
        });

        const queue = JSON.parse(queueResponse.body);
        const moderationId = queue.items[0].id;

        const response = await server.inject({
          method: 'POST',
          url: `/api/v1/moderation/queue/${moderationId}/resolve`,
          headers: {
            authorization: `Bearer ${adminToken}`,
          },
          payload: {
            resolution: 'warning_issued',
            notes: 'User has been warned',
          },
        });

        expect(response.statusCode).toBe(200);
        expect(JSON.parse(response.body)).toEqual({ success: true });
      });
    });

    describe('POST /api/v1/moderation/sanctions', () => {
      test('applies sanction to user', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/v1/moderation/sanctions',
          headers: {
            authorization: `Bearer ${adminToken}`,
          },
          payload: {
            userId: reportedUserId,
            sanctionType: 'temporary_suspension',
            reason: 'Multiple harassment reports',
            duration: 24, // 24 hours
          },
        });

        expect(response.statusCode).toBe(200);
        const body = JSON.parse(response.body);
        expect(body).toHaveProperty('sanctionId');

        // Verify user is suspended
        const user = await db
          .selectFrom('users')
          .select(['is_suspended', 'suspended_until'])
          .where('id', '=', reportedUserId)
          .executeTakeFirst();

        expect(user?.is_suspended).toBe(true);
        expect(user?.suspended_until).toBeTruthy();
      });
    });
  });

  describe('POST /api/v1/moderation/photos/moderate', () => {
    test('moderates photo with AI results', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/moderation/photos/moderate',
        headers: {
          authorization: `Bearer ${userToken}`,
        },
        payload: {
          photoUrl: 'https://example.com/photo.jpg',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('approved');
      expect(body).toHaveProperty('requiresManualReview');
      expect(body.approved).toBe(true); // Mock AI returns low scores
    });
  });
});
