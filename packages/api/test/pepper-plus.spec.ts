import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { build } from '../src/app';
import type { FastifyInstance } from 'fastify';
import { createTestUser, generateOTP } from '../src/utils/test-helpers';
import type { UserId } from '@pepper/shared';

describe('Pepper+ Subscription Integration Tests', () => {
  let app: FastifyInstance;
  let testUserId: UserId;
  let authToken: string;
  let premiumUserId: UserId;
  let premiumToken: string;

  beforeEach(async () => {
    app = await build({ logger: false });
    await app.ready();

    // Create regular test user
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

    // Create premium test user
    const premiumUser = await createTestUser(app.db, {
      username: 'premium_user',
      phone: '+1555999888',
      email: 'premium@test.com',
    });
    premiumUserId = premiumUser.id;

    // Add active Pepper+ subscription
    await app.db
      .insertInto('pepper_plus_subscriptions')
      .values({
        user_id: premiumUserId,
        plan_type: 'annual',
        status: 'active',
        start_date: new Date(),
        end_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        current_period_end: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        price: 89.99,
        currency: 'USD',
        platform: 'apple',
        original_transaction_id: 'test_transaction_123',
      })
      .execute();

    // Update user to have Pepper+
    await app.db
      .updateTable('users')
      .set({
        is_pepper_plus: true,
        pepper_plus_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      })
      .where('id', '=', premiumUserId)
      .execute();

    // Login premium user
    const premiumOtp = generateOTP();
    await app.db
      .insertInto('otp_sessions')
      .values({
        channel: 'email',
        recipient: premiumUser.email!,
        code: premiumOtp,
        expires_at: new Date(Date.now() + 10 * 60 * 1000),
      })
      .execute();

    const premiumLoginResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/verify-otp',
      payload: {
        channel: 'email',
        recipient: premiumUser.email!,
        code: premiumOtp,
      },
    });

    premiumToken = JSON.parse(premiumLoginResponse.body).token;
  });

  afterEach(async () => {
    await app.close();
  });

  describe('Feature Gating', () => {
    it('should allow free users to upload up to 6 photos', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/photos/upload/presigned',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          photoSlot: 6,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('uploadUrl');
      expect(body).toHaveProperty('photoId');
    });

    it('should block free users from uploading more than 6 photos', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/photos/upload/presigned',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          photoSlot: 7,
        },
      });

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('Pepper+ subscription required');
    });

    it('should allow Pepper+ users to upload up to 9 photos', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/photos/upload/presigned',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
        payload: {
          photoSlot: 9,
        },
      });

      expect(response.statusCode).toBe(200);
    });

    it('should check feature access correctly', async () => {
      // Check photo slots for free user
      const freeResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/features/check',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          feature: 'PHOTO_SLOTS',
        },
      });

      expect(freeResponse.statusCode).toBe(200);
      const freeBody = JSON.parse(freeResponse.body);
      expect(freeBody.limit).toBe(6);

      // Check photo slots for premium user
      const premiumResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/features/check',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
        payload: {
          feature: 'PHOTO_SLOTS',
        },
      });

      expect(premiumResponse.statusCode).toBe(200);
      const premiumBody = JSON.parse(premiumResponse.body);
      expect(premiumBody.limit).toBe(9);
    });

    it('should limit who liked visibility for free users', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/features/who-liked-limit',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.visibleCount).toBeLessThanOrEqual(3);
    });
  });

  describe('Subscription Management', () => {
    it('should validate Apple receipt', async () => {
      // Mock Apple receipt validation
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/purchases/validate',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          platform: 'apple',
          receipt: 'mock_receipt_data',
          productId: 'com.pepper.plus.annual',
        },
      });

      // In test environment, this would use mock validation
      expect(response.statusCode).toBeLessThanOrEqual(400);
    });

    it('should handle subscription cancellation', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/subscription/cancel',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
        payload: {
          reason: 'Too expensive',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
      expect(body.benefitsActiveUntil).toBeDefined();

      // Check subscription status
      const subscription = await app.db
        .selectFrom('pepper_plus_subscriptions')
        .select('status')
        .where('user_id', '=', premiumUserId)
        .executeTakeFirst();

      expect(subscription?.status).toBe('cancelled');
    });

    it('should provide win-back offer for lapsed users', async () => {
      // Create a lapsed subscription
      await app.db
        .insertInto('pepper_plus_subscriptions')
        .values({
          user_id: testUserId,
          plan_type: 'annual',
          status: 'cancelled',
          start_date: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
          end_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
          current_period_end: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          price: 89.99,
          currency: 'USD',
          platform: 'apple',
          original_transaction_id: 'test_transaction_456',
          cancelled_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
        })
        .execute();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/subscription/win-back-offer',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.hasOffer).toBe(true);
      expect(body.offer?.discountPercentage).toBe(30); // 30% off within 7 days
    });
  });

  describe('Discovery Filters', () => {
    it('should limit distance filter for free users', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/features',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          distanceKm: 100,
          minAge: 21,
          maxAge: 35,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.filters.distanceKm).toBe(50); // Limited to 50km
      expect(body.appliedRestrictions).toContain('Distance limited to 50km for free users');
    });

    it('should allow unlimited distance for Pepper+ users', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/features',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
        payload: {
          distanceKm: 200,
          minAge: 21,
          maxAge: 35,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.filters.distanceKm).toBe(200);
      expect(body.appliedRestrictions).toBeUndefined();
    });

    it('should block verified-only filter for free users', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/v1/features',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          isVerifiedOnly: true,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.filters.isVerifiedOnly).toBeUndefined();
      expect(body.appliedRestrictions).toContain('Verified-only filter requires Pepper+');
    });
  });

  describe('Super Likes', () => {
    it('should track super like usage', async () => {
      // Check initial limit
      const checkResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/features/super-likes',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(checkResponse.statusCode).toBe(200);
      const checkBody = JSON.parse(checkResponse.body);
      expect(checkBody.remaining).toBe(2); // Free users get 2/month

      // Use a super like (create another user first)
      const targetUser = await createTestUser(app.db, {
        username: 'target_user',
        phone: '+1555111222',
      });

      await app.db
        .insertInto('follows')
        .values({
          follower_id: testUserId,
          following_id: targetUser.id,
          is_super_like: true,
        })
        .execute();

      // Increment feature usage
      await app.inject({
        method: 'POST',
        url: '/api/v1/features/track-usage',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        payload: {
          feature: 'SUPER_LIKES',
        },
      });

      // Check remaining
      const afterResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/features/super-likes',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(afterResponse.statusCode).toBe(200);
      const afterBody = JSON.parse(afterResponse.body);
      expect(afterBody.remaining).toBe(1);
    });

    it('should allow unlimited super likes for Pepper+ users', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/features/super-likes',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.remaining).toBe(-1); // -1 indicates unlimited
    });
  });

  describe('Profile Photo Slots', () => {
    it('should return correct photo slot limits', async () => {
      // Free user
      const freeResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/features/photo-slots',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(freeResponse.statusCode).toBe(200);
      const freeBody = JSON.parse(freeResponse.body);
      expect(freeBody.limit).toBe(6);

      // Premium user
      const premiumResponse = await app.inject({
        method: 'GET',
        url: '/api/v1/features/photo-slots',
        headers: {
          authorization: `Bearer ${premiumToken}`,
        },
      });

      expect(premiumResponse.statusCode).toBe(200);
      const premiumBody = JSON.parse(premiumResponse.body);
      expect(premiumBody.limit).toBe(9);
    });
  });
});