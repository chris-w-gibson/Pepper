import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { buildServer } from '../src/server';
import type { FastifyInstance } from 'fastify';
import { db } from '../src/db';

describe('/api/v1/auth', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildServer();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Clean up test data
    await db.deleteFrom('otp_sessions').execute();
    await db.deleteFrom('profiles').execute();
    await db.deleteFrom('users').execute();
  });

  describe('POST /auth/request-otp', () => {
    it('should send OTP for valid phone number', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/request-otp',
        payload: {
          identifier: '+1234567890',
          type: 'phone',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveProperty('sessionId');
      expect(body).toHaveProperty('expiresAt');
    });

    it('should send OTP for valid email', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/request-otp',
        payload: {
          identifier: 'test@example.com',
          type: 'email',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveProperty('sessionId');
      expect(body).toHaveProperty('expiresAt');
    });

    it('should reject invalid phone number', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/request-otp',
        payload: {
          identifier: 'invalid-phone',
          type: 'phone',
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /auth/verify-otp', () => {
    it('should verify correct OTP for new user', async () => {
      // First, request OTP
      const otpResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/request-otp',
        payload: {
          identifier: '+1234567890',
          type: 'phone',
        },
      });

      const { sessionId } = otpResponse.json();

      // Get the OTP from database for testing
      const session = await db
        .selectFrom('otp_sessions')
        .select('otp')
        .where('id', '=', sessionId)
        .executeTakeFirst();

      // For testing, we'll need to decrypt the OTP or use a known value
      // In a real test, we'd mock the SMS service to capture the OTP
      const testOtp = '123456'; // This would be the actual OTP sent

      const verifyResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/verify-otp',
        payload: {
          sessionId,
          otp: testOtp,
        },
      });

      expect(verifyResponse.statusCode).toBe(200);
      const body = verifyResponse.json();
      expect(body.isNewUser).toBe(true);
      expect(body).toHaveProperty('registrationToken');
    });

    it('should reject invalid OTP', async () => {
      const otpResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/request-otp',
        payload: {
          identifier: '+1234567890',
          type: 'phone',
        },
      });

      const { sessionId } = otpResponse.json();

      const verifyResponse = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/verify-otp',
        payload: {
          sessionId,
          otp: '000000',
        },
      });

      expect(verifyResponse.statusCode).toBe(401);
    });
  });

  describe('POST /auth/complete-registration', () => {
    it('should complete registration for new user', async () => {
      // Mock registration token (in real app, this would come from verify-otp)
      const registrationToken = 'test-registration-token';

      // For testing, we'll manually insert the token data
      // In a real implementation, this would be stored in Redis or similar

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/complete-registration',
        payload: {
          registrationToken,
          username: 'testuser123',
          dateOfBirth: '2000-01-01',
        },
      });

      // This test would need to be completed based on actual implementation
      expect(response.statusCode).toBe(200);
    });
  });
});
