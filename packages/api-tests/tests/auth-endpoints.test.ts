import { describe, test, expect, beforeEach } from 'vitest';
import { APITestClient } from '../src/api-client';
import {
  SendOTPSchema,
  VerifyOTPSchema,
  RefreshTokenSchema,
  OTPResponseSchema,
  AuthResponseSchema,
  LogoutResponseSchema,
  AuthErrorSchema
} from '../src/schemas/auth-schemas';

describe('Authentication API Endpoints', () => {
  let client: APITestClient;
  let testPhoneNumber: string;

  beforeEach(() => {
    client = new APITestClient(process.env.API_BASE_URL || 'http://localhost:3001');
    testPhoneNumber = `+1555${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`;
  });

  describe('POST /api/auth/send-otp', () => {
    test('should send OTP for valid phone number', async () => {
      const request = {
        phoneNumber: testPhoneNumber,
        type: 'sms' as const
      };

      // Validate request schema
      expect(() => client.validateSchema(SendOTPSchema, request)).not.toThrow();

      const response = await client.post('/api/auth/send-otp', request);

      // Validate response status
      expect(response.status).toBe(200);

      // Validate response schema
      expect(() => client.validateSchema(OTPResponseSchema, response.data)).not.toThrow();

      // Validate response content
      expect(response.data.success).toBe(true);
      expect(response.data.remainingAttempts).toBeGreaterThan(0);
      expect(new Date(response.data.expiresAt)).toBeInstanceOf(Date);
    });

    test('should reject invalid phone number format', async () => {
      const invalidRequests = [
        { phoneNumber: '123456789', type: 'sms' }, // Missing country code
        { phoneNumber: '+1', type: 'sms' }, // Too short
        { phoneNumber: 'invalid', type: 'sms' }, // Not a number
        { phoneNumber: '+123456789012345678', type: 'sms' }, // Too long
      ];

      for (const request of invalidRequests) {
        const response = await client.post('/api/auth/send-otp', request, { validateStatus: false });
        
        expect(response.status).toBe(400);
        expect(() => client.validateSchema(AuthErrorSchema, response.data)).not.toThrow();
        expect(response.data.code).toBe('INVALID_PHONE');
      }
    });

    test('should handle rate limiting', async () => {
      const request = {
        phoneNumber: testPhoneNumber,
        type: 'sms' as const
      };

      // Make multiple requests rapidly
      const promises = Array(6).fill(0).map(() => 
        client.post('/api/auth/send-otp', request, { validateStatus: false })
      );

      const responses = await Promise.all(promises);
      
      // At least one should be rate limited
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);

      // Rate limited responses should have proper error format
      rateLimitedResponses.forEach(response => {
        expect(() => client.validateSchema(AuthErrorSchema, response.data)).not.toThrow();
        expect(response.data.code).toBe('TOO_MANY_ATTEMPTS');
      });
    });

    test('should support voice OTP option', async () => {
      const request = {
        phoneNumber: testPhoneNumber,
        type: 'voice' as const
      };

      const response = await client.post('/api/auth/send-otp', request);

      expect(response.status).toBe(200);
      expect(response.data.success).toBe(true);
    });
  });

  describe('POST /api/auth/verify-otp', () => {
    test('should verify valid OTP and return auth tokens', async () => {
      // First send OTP
      await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });

      // Verify with test OTP
      const verifyRequest = {
        phoneNumber: testPhoneNumber,
        code: '123456', // Test OTP
        deviceInfo: {
          platform: 'ios',
          version: '17.0',
          deviceId: 'test-device-123'
        }
      };

      // Validate request schema
      expect(() => client.validateSchema(VerifyOTPSchema, verifyRequest)).not.toThrow();

      const response = await client.post('/api/auth/verify-otp', verifyRequest);

      // Validate response
      expect(response.status).toBe(200);
      expect(() => client.validateSchema(AuthResponseSchema, response.data)).not.toThrow();

      // Validate token format
      expect(response.data.accessToken).toMatch(/^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/);
      expect(response.data.refreshToken).toMatch(/^[A-Za-z0-9-_]{32,}$/);
      expect(response.data.expiresIn).toBeGreaterThan(0);

      // Validate user data
      expect(response.data.user.id).toBeDefined();
      expect(response.data.user.phoneNumber).toBe(testPhoneNumber);
      expect(typeof response.data.user.isNewUser).toBe('boolean');
    });

    test('should reject invalid OTP codes', async () => {
      // Send OTP first
      await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });

      const invalidCodes = ['000000', '999999', '12345', 'abcdef', ''];

      for (const code of invalidCodes) {
        const response = await client.post('/api/auth/verify-otp', {
          phoneNumber: testPhoneNumber,
          code
        }, { validateStatus: false });

        expect(response.status).toBe(400);
        expect(() => client.validateSchema(AuthErrorSchema, response.data)).not.toThrow();
        expect(response.data.code).toBe('INVALID_OTP');
      }
    });

    test('should handle expired OTP', async () => {
      // Mock expired OTP scenario
      const response = await client.post('/api/auth/verify-otp', {
        phoneNumber: '+15551234567', // Known test number with expired OTP
        code: '123456'
      }, { validateStatus: false });

      expect(response.status).toBe(400);
      expect(response.data.code).toBe('OTP_EXPIRED');
    });

    test('should lock account after too many failed attempts', async () => {
      // Send OTP
      await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });

      // Make multiple failed attempts
      const promises = Array(6).fill(0).map(() => 
        client.post('/api/auth/verify-otp', {
          phoneNumber: testPhoneNumber,
          code: '000000' // Wrong code
        }, { validateStatus: false })
      );

      const responses = await Promise.all(promises);
      
      // Should have some locked responses
      const lockedResponses = responses.filter(r => r.data.code === 'ACCOUNT_LOCKED');
      expect(lockedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/auth/refresh', () => {
    let refreshToken: string;

    beforeEach(async () => {
      // Get valid refresh token
      await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });

      const authResponse = await client.post('/api/auth/verify-otp', {
        phoneNumber: testPhoneNumber,
        code: '123456'
      });

      refreshToken = authResponse.data.refreshToken;
    });

    test('should refresh access token with valid refresh token', async () => {
      const request = { refreshToken };

      // Validate request schema
      expect(() => client.validateSchema(RefreshTokenSchema, request)).not.toThrow();

      const response = await client.post('/api/auth/refresh', request);

      // Validate response
      expect(response.status).toBe(200);
      expect(() => client.validateSchema(AuthResponseSchema, response.data)).not.toThrow();

      // Should get new tokens
      expect(response.data.accessToken).toBeDefined();
      expect(response.data.refreshToken).toBeDefined();
      expect(response.data.accessToken).not.toBe(''); // Should be new token
    });

    test('should reject invalid refresh token', async () => {
      const response = await client.post('/api/auth/refresh', {
        refreshToken: 'invalid-token'
      }, { validateStatus: false });

      expect(response.status).toBe(401);
      expect(() => client.validateSchema(AuthErrorSchema, response.data)).not.toThrow();
      expect(response.data.code).toBe('INVALID_TOKEN');
    });

    test('should reject expired refresh token', async () => {
      // Mock expired token
      const expiredToken = 'expired.refresh.token.here';
      
      const response = await client.post('/api/auth/refresh', {
        refreshToken: expiredToken
      }, { validateStatus: false });

      expect(response.status).toBe(401);
      expect(response.data.code).toBe('INVALID_TOKEN');
    });
  });

  describe('POST /api/auth/logout', () => {
    let accessToken: string;

    beforeEach(async () => {
      // Get valid access token
      await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });

      const authResponse = await client.post('/api/auth/verify-otp', {
        phoneNumber: testPhoneNumber,
        code: '123456'
      });

      accessToken = authResponse.data.accessToken;
      client.setAuthToken(accessToken);
    });

    test('should logout user and invalidate tokens', async () => {
      const response = await client.post('/api/auth/logout');

      // Validate response
      expect(response.status).toBe(200);
      expect(() => client.validateSchema(LogoutResponseSchema, response.data)).not.toThrow();
      expect(response.data.success).toBe(true);

      // Token should be invalidated - subsequent requests should fail
      const protectedResponse = await client.get('/api/profile', { validateStatus: false });
      expect(protectedResponse.status).toBe(401);
    });

    test('should handle logout without authentication', async () => {
      client.clearAuthToken();
      
      const response = await client.post('/api/auth/logout', {}, { validateStatus: false });
      expect(response.status).toBe(401);
    });

    test('should handle logout with invalid token', async () => {
      client.setAuthToken('invalid.jwt.token');
      
      const response = await client.post('/api/auth/logout', {}, { validateStatus: false });
      expect(response.status).toBe(401);
      expect(response.data.code).toBe('INVALID_TOKEN');
    });
  });

  describe('Authentication Flow Integration', () => {
    test('should complete full authentication flow', async () => {
      // Step 1: Send OTP
      const otpResponse = await client.post('/api/auth/send-otp', {
        phoneNumber: testPhoneNumber,
        type: 'sms'
      });
      expect(otpResponse.data.success).toBe(true);

      // Step 2: Verify OTP
      const authResponse = await client.post('/api/auth/verify-otp', {
        phoneNumber: testPhoneNumber,
        code: '123456'
      });
      expect(authResponse.data.accessToken).toBeDefined();

      // Step 3: Use access token
      client.setAuthToken(authResponse.data.accessToken);
      const profileResponse = await client.get('/api/profile');
      expect(profileResponse.status).toBe(200);

      // Step 4: Refresh token
      const refreshResponse = await client.post('/api/auth/refresh', {
        refreshToken: authResponse.data.refreshToken
      });
      expect(refreshResponse.data.accessToken).toBeDefined();

      // Step 5: Logout
      client.setAuthToken(refreshResponse.data.accessToken);
      const logoutResponse = await client.post('/api/auth/logout');
      expect(logoutResponse.data.success).toBe(true);
    });
  });
});