import type { UserId } from '@pepper/shared';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>;
    requireAdmin: (request: FastifyRequest) => Promise<void>;
    requirePepperPlus: (request: FastifyRequest) => Promise<void>;
    checkPepperPlus: (request: FastifyRequest) => boolean;
    httpErrors: {
      badRequest: (msg?: string) => Error;
      unauthorized: (msg?: string) => Error;
      forbidden: (msg?: string) => Error;
      notFound: (msg?: string) => Error;
      internalServerError: (msg?: string) => Error;
    };
  }

  interface FastifyRequest {
    user: {
      id: UserId;
      isAdmin?: boolean;
      isVerified?: boolean;
      pepper_plus?: boolean;
    };
  }
}
