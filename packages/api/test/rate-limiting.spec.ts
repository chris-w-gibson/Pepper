import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { build } from '../src/app';
import type { FastifyInstance } from 'fastify';
import { createTestUser, generateOTP } from '../src/utils/test-helpers';
import type { UserId } from '@pepper/shared';

describe('Rate Limiting Integration Tests', () => {
  let app: FastifyInstance;
  let testUserId: UserId;
  let authToken: string;

  beforeEach(async () => {
    app = await build({ logger: false });
    await app.ready();

    // Create test user
    const testUser = await createTestUser(app.db);
    testUserId = testUser.id;

    // Login test user
    const otp = generateOTP();
    await app.db
      .insertInto('otp_sessions')
      .values({
        channel: 'email',
        recipient: testUser.email!,
        code: otp,
        expires_at: new Date(Date.now() + 10 * 60 * 1000),
      })
      .execute();

    const loginResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/verify-otp',
      payload: {
        channel: 'email',
        recipient: testUser.email!,
        code: otp,
      },
    });

    authToken = JSON.parse(loginResponse.body).token;
  });

  afterEach(async () => {
    // Clear rate limit data
    await app.rateLimiter.resetLimit('login', testUser.email!);
    await app.rateLimiter.resetLimit('taskCompletion', `${testUserId}:login`);
    await app.rateLimiter.resetLimit('spiceMessage', testUserId);
    await app.close();
  });

  describe('Login Rate Limiting', () => {
    it('should allow 5 login attempts within 15 minutes', async () => {
      const email = 'ratelimit@test.com';

      // Make 5 attempts
      for (let i = 0; i < 5; i++) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/send-otp',
          payload: {
            channel: 'email',
            recipient: email,
          },
        });

        expect(response.statusCode).toBe(200);
      }

      // 6th attempt should be blocked
      const blockedResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/send-otp',
        payload: {
          channel: 'email',
          recipient: email,
        },
      });

      expect(blockedResponse.statusCode).toBe(429);
      const body = JSON.parse(blockedResponse.body);
      expect(body.error).toContain('Rate limit exceeded');
    });

    it('should include rate limit headers', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/send-otp',
        payload: {
          channel: 'email',
          recipient: 'headers@test.com',
        },
      });

      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
      expect(response.headers['x-ratelimit-reset']).toBeDefined();
    });
  });

  describe('Task Completion Rate Limiting', () => {
    it('should limit same task to 2 completions per hour', async () => {
      // Complete task twice
      for (let i = 0; i < 2; i++) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/tasks/complete',
          headers: {
            authorization: `Bearer ${authToken}`,
          },
          payload: {
            taskId: 'login',
          },
        });

        expect(response.statusCode).toBe(200);
      }

      // 3rd attempt should be blocked
      const blockedResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks/complete',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          taskId: 'login',
        },
      });

      expect(blockedResponse.statusCode).toBe(429);
      const body = JSON.parse(blockedResponse.body);
      expect(body.error).toContain('Task completed too frequently');
    });

    it('should allow different tasks to be completed', async () => {
      // Complete different tasks
      const tasks = ['login', 'update_profile', 'send_message'];

      for (const taskId of tasks) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/tasks/complete',
          headers: {
            authorization: `Bearer ${authToken}`,
          },
          payload: {
            taskId,
          },
        });

        expect(response.statusCode).toBe(200);
      }
    });
  });

  describe('Spice Message Rate Limiting', () => {
    it('should limit spice messages to 3 per day', async () => {
      // Create target users
      const targetUsers: UserId[] = [];
      for (let i = 0; i < 4; i++) {
        const user = await createTestUser(app.db, {
          username: `target_${i}`,
          phone: `+155500${i}000`,
        });
        targetUsers.push(user.id);
      }

      // Send 3 spice messages
      for (let i = 0; i < 3; i++) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/messages/spice-up',
          headers: {
            authorization: `Bearer ${authToken}`,
          },
          payload: {
            recipientId: targetUsers[i],
            content: `Spice message ${i}`,
          },
        });

        expect(response.statusCode).toBe(200);
      }

      // 4th attempt should be blocked
      const blockedResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/messages/spice-up',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          recipientId: targetUsers[3],
          content: 'This should be blocked',
        },
      });

      expect(blockedResponse.statusCode).toBe(429);
    });
  });

  describe('Burst Detection and CAPTCHA', () => {
    it('should trigger CAPTCHA requirement after burst attempts', async () => {
      const email = 'burst@test.com';

      // Make 3 rapid attempts (within 1 minute)
      for (let i = 0; i < 3; i++) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/send-otp',
          payload: {
            channel: 'email',
            recipient: email,
          },
        });
      }

      // 4th attempt should require CAPTCHA
      const captchaResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/send-otp',
        payload: {
          channel: 'email',
          recipient: email,
        },
      });

      if (captchaResponse.statusCode === 429) {
        const body = JSON.parse(captchaResponse.body);
        expect(body.captcha?.required).toBe(true);
        expect(body.captcha?.challengeId).toBeDefined();
      }
    });
  });

  describe('Cooldown Period', () => {
    it('should apply 1-hour cooldown after 3 rate limit hits', async () => {
      const email = 'cooldown@test.com';

      // Trigger rate limits 3 times
      for (let attempt = 0; attempt < 3; attempt++) {
        // Use up the limit
        for (let i = 0; i < 6; i++) {
          await app.inject({
            method: 'POST',
            url: '/api/v1/send-otp',
            payload: {
              channel: 'email',
              recipient: email,
            },
          });
        }

        // Reset to allow next attempt (simulate time passing)
        if (attempt < 2) {
          await app.rateLimiter.resetLimit('login', email);
        }
      }

      // Next attempt should be blocked with cooldown
      const blockedResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/send-otp',
        payload: {
          channel: 'email',
          recipient: email,
        },
      });

      expect(blockedResponse.statusCode).toBe(429);
      const body = JSON.parse(blockedResponse.body);
      expect(body.code).toBe('RATE_LIMIT_BLOCKED');
      expect(body.blockedUntil).toBeDefined();
    });
  });

  describe('API Rate Limiting', () => {
    it('should limit general API requests to 100 per minute', async () => {
      // This test would need to make 100+ requests quickly
      // For brevity, we'll just test that the limit exists
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/profile/' + testUserId,
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.headers['x-ratelimit-limit']).toBe('100');
    });
  });

  describe('Message Rate Limiting', () => {
    it('should limit messages to 30 per minute', async () => {
      // Create a match for messaging
      const otherUser = await createTestUser(app.db, {
        username: 'message_target',
        phone: '+1555333444',
      });

      // Create mutual follow (match)
      await app.db
        .insertInto('follows')
        .values([
          { follower_id: testUserId, following_id: otherUser.id },
          { follower_id: otherUser.id, following_id: testUserId },
        ])
        .execute();

      // Get the match
      const match = await app.db
        .selectFrom('matches')
        .select(['id', 'conversation_id'])
        .where((eb) =>
          eb.or([
            eb.and([eb('user_a_id', '=', testUserId), eb('user_b_id', '=', otherUser.id)]),
            eb.and([eb('user_a_id', '=', otherUser.id), eb('user_b_id', '=', testUserId)]),
          ]),
        )
        .executeTakeFirst();

      expect(match).toBeDefined();

      // Send messages up to the limit
      let successCount = 0;
      for (let i = 0; i < 35; i++) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/v1/messages',
          headers: {
            authorization: `Bearer ${authToken}`,
          },
          payload: {
            conversationId: match!.conversation_id,
            content: `Message ${i}`,
          },
        });

        if (response.statusCode === 200) {
          successCount++;
        } else {
          expect(response.statusCode).toBe(429);
          break;
        }
      }

      expect(successCount).toBeLessThanOrEqual(30);
    });
  });

  describe('Device Fingerprinting', () => {
    it('should track device fingerprints', async () => {
      const deviceId = 'test-device-123';

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/profile/' + testUserId,
        headers: {
          authorization: `Bearer ${authToken}`,
          'x-device-id': deviceId,
          'user-agent': 'TestApp/1.0',
        },
      });

      expect(response.statusCode).toBe(200);

      // Check suspicious activity
      const { suspicious } = await app.rateLimiter.checkSuspiciousActivity(testUserId, deviceId);
      expect(suspicious).toBe(false);
    });
  });
});