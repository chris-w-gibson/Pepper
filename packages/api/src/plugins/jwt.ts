import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { UserId } from '@pepper/shared';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>;
    requireAdmin: (request: FastifyRequest) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      id: string;
      username: string;
      isAdmin?: boolean;
      isVerified?: boolean;
      pepper_plus?: boolean;
    };
    user: {
      id: UserId;
      username: string;
      isAdmin: boolean;
      isVerified: boolean;
      pepper_plus: boolean;
    };
  }
}

export interface JWTPayload {
  id: string;
  username: string;
  isAdmin?: boolean;
  isVerified?: boolean;
  pepper_plus?: boolean;
}

const jwtPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(jwt, {
    secret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
    sign: {
      expiresIn: '7d',
    },
  });

  fastify.decorate('authenticate', async (request: FastifyRequest) => {
    try {
      const payload = await request.jwtVerify<JWTPayload>();
      request.user = {
        id: payload.id as UserId,
        username: payload.username,
        isAdmin: payload.isAdmin || false,
        isVerified: payload.isVerified || false,
        pepper_plus: payload.pepper_plus || false,
      };
    } catch (err) {
      throw new Error('Unauthorized: Invalid token');
    }
  });

  fastify.decorate('requireAdmin', async (request: FastifyRequest) => {
    await fastify.authenticate(request);
    if (!request.user?.isAdmin) {
      throw new Error('Forbidden: Admin access required');
    }
  });
};

export default fp(jwtPlugin, {
  name: 'jwt',
});
