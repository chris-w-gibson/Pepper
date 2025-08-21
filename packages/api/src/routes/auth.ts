import type { FastifyPluginAsync } from 'fastify';
import { AuthService } from '../services/auth.service';
import { SMSService } from '../services/sms.service';
import { EmailService } from '../services/email.service';
import {
  requestOTPSchema,
  verifyOTPSchema,
  completeRegistrationSchema,
  type RequestOTPRequest,
  type RequestOTPResponse,
  type VerifyOTPRequest,
  type VerifyOTPResponse,
  type CompleteRegistrationRequest,
  type CompleteRegistrationResponse,
} from '@pepper/api-types';
import type { OTPSessionId } from '@pepper/shared';

const authRoutes: FastifyPluginAsync = async (fastify) => {
  const authService = new AuthService();
  const smsService = new SMSService();
  const emailService = new EmailService();

  // Request OTP
  fastify.post<{ Body: RequestOTPRequest; Reply: RequestOTPResponse }>(
    '/auth/request-otp',
    {
      schema: {
        body: requestOTPSchema,
      },
    },
    async (request) => {
      const { identifier, type } = request.body;

      try {
        const { sessionId, otp, expiresAt } = await authService.createOTPSession(identifier);

        // Send OTP
        const sent =
          type === 'phone'
            ? await smsService.sendOTP(identifier, otp)
            : await emailService.sendOTP(identifier, otp);

        if (!sent) {
          throw fastify.httpErrors.internalServerError('Failed to send OTP');
        }

        return {
          sessionId,
          expiresAt: expiresAt.toISOString(),
        };
      } catch (error) {
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to process OTP request');
      }
    },
  );

  // Verify OTP
  fastify.post<{ Body: VerifyOTPRequest; Reply: VerifyOTPResponse }>(
    '/auth/verify-otp',
    {
      schema: {
        body: verifyOTPSchema,
      },
    },
    async (request) => {
      const { sessionId, otp } = request.body;

      const { isValid, identifier } = await authService.verifyOTP(sessionId as OTPSessionId, otp);

      if (!isValid || !identifier) {
        throw fastify.httpErrors.badRequest('Invalid or expired OTP');
      }

      // Check if user exists
      const existingUser = await authService.findUserByIdentifier(identifier);

      if (existingUser) {
        // Generate JWT for existing user
        const token = fastify.jwt.sign({
          id: existingUser.id,
          username: existingUser.username,
        });

        return {
          isNewUser: false,
          token,
        };
      }

      // Generate temporary registration token for new user
      const registrationToken = fastify.jwt.sign(
        { id: identifier, username: 'temp' },
        { expiresIn: '1h' },
      );

      return {
        isNewUser: true,
        registrationToken,
      };
    },
  );

  // Complete Registration
  fastify.post<{ Body: CompleteRegistrationRequest; Reply: CompleteRegistrationResponse }>(
    '/auth/complete-registration',
    {
      schema: {
        body: completeRegistrationSchema,
      },
    },
    async (request) => {
      const { registrationToken, username, dateOfBirth } = request.body;

      try {
        // Verify registration token
        const payload = fastify.jwt.verify<{ identifier: string; verified: boolean }>(
          registrationToken,
        );

        if (!payload.verified) {
          throw new Error('Invalid registration token');
        }

        // Determine identifier type
        const identifierType = payload.identifier.includes('@') ? 'email' : 'phone';

        // Create user
        const user = await authService.createUser({
          identifier: payload.identifier,
          identifierType,
          username,
          dateOfBirth: new Date(dateOfBirth),
        });

        // Generate JWT
        const token = fastify.jwt.sign({
          id: user.id,
          username: user.username,
        });

        return {
          token,
          user: {
            id: user.id,
            username: user.username,
            datingType: 'Undeclared' as const,
            profileCompleteness: 20, // Basic info completed
          },
        };
      } catch (error) {
        if ((error as any).code === '23505') {
          // Unique constraint violation
          throw fastify.httpErrors.conflict('Username already taken');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.badRequest('Invalid registration token');
      }
    },
  );

  // Refresh Token
  fastify.post(
    '/auth/refresh',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const token = fastify.jwt.sign({
        id: request.user!.id,
        username: request.user!.username,
      });

      return { token };
    },
  );
};

export default authRoutes;
