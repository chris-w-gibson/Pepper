import type { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';

const authRoutes: FastifyPluginAsync = async (fastify) => {
  // Send OTP
  const SendOtpBody = Type.Object({
    recipient: Type.String({ minLength: 1 }),
    channel: Type.Union([Type.Literal('phone'), Type.Literal('email')]),
  });

  fastify.post<{ Body: Static<typeof SendOtpBody> }>('/otp/send', {
    schema: {
      body: SendOtpBody,
      response: {
        200: Type.Object({
          message: Type.String(),
          sessionId: Type.String(),
        }),
      },
    },
  }, async (request, reply) => {
    const { recipient, channel } = request.body;
    
    // Implementation would call the auth service
    return {
      message: 'OTP sent successfully',
      sessionId: 'session-id',
    };
  });

  // Verify OTP
  const VerifyOtpBody = Type.Object({
    sessionId: Type.String(),
    code: Type.String({ minLength: 6, maxLength: 6 }),
  });

  fastify.post<{ Body: Static<typeof VerifyOtpBody> }>('/otp/verify', {
    schema: {
      body: VerifyOtpBody,
      response: {
        200: Type.Object({
          accessToken: Type.String(),
          refreshToken: Type.String(),
          user: Type.Object({
            id: Type.String(),
            username: Type.String(),
            isNewUser: Type.Boolean(),
          }),
        }),
      },
    },
  }, async (request, reply) => {
    const { sessionId, code } = request.body;
    
    // Implementation would verify OTP and create tokens
    return {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: {
        id: 'user-id',
        username: 'username',
        isNewUser: false,
      },
    };
  });

  // Refresh token
  const RefreshTokenBody = Type.Object({
    refreshToken: Type.String(),
  });

  fastify.post<{ Body: Static<typeof RefreshTokenBody> }>('/refresh', {
    schema: {
      body: RefreshTokenBody,
      response: {
        200: Type.Object({
          accessToken: Type.String(),
          refreshToken: Type.String(),
        }),
      },
    },
  }, async (request, reply) => {
    const { refreshToken } = request.body;
    
    // Implementation would validate and refresh tokens
    return {
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    };
  });

  // Logout
  fastify.post('/logout', {
    preHandler: [fastify.authenticate],
    schema: {
      response: {
        200: Type.Object({
          message: Type.String(),
        }),
      },
    },
  }, async (request, reply) => {
    // Implementation would invalidate tokens
    return {
      message: 'Logged out successfully',
    };
  });
};

export default authRoutes;