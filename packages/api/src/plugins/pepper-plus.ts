import fp from 'fastify-plugin';
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db';

declare module 'fastify' {
  interface FastifyInstance {
    requirePepperPlus: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    checkPepperPlus: (request: FastifyRequest) => Promise<void>;
  }
  interface FastifyRequest {
    isPepperPlus: boolean;
  }
}

const pepperPlusPlugin: FastifyPluginAsync = async (fastify) => {
  // Middleware to check Pepper+ status
  fastify.decorateRequest('isPepperPlus', false);

  // AC3: Backend validates JWT on premium API calls
  fastify.decorate(
    'requirePepperPlus',
    async function (request: FastifyRequest, reply: FastifyReply) {
      // First ensure user is authenticated
      await fastify.authenticate(request);

      // AC1: Client reads JWT claim to toggle UI gates
      const isPepperPlus = request.user.pepper_plus === true;

      if (isPepperPlus) {
        request.isPepperPlus = true;
        return;
      }

      // Also check database in case JWT is outdated
      const user = await db
        .selectFrom('users')
        .select(['is_pepper_plus', 'pepper_plus_expires_at'])
        .where('id', '=', request.user.id)
        .executeTakeFirst();

      if (
        user?.is_pepper_plus &&
        user.pepper_plus_expires_at &&
        new Date(user.pepper_plus_expires_at) > new Date()
      ) {
        request.isPepperPlus = true;
        return;
      }

      // AC3: Invalid/expired return 402 error
      return reply.code(402).send({
        error: 'Pepper+ subscription required',
        code: 'PEPPER_PLUS_REQUIRED',
        upgradeUrl: '/settings/pepper-plus',
      });
    },
  );

  // Optional middleware that just checks status without blocking
  fastify.decorate('checkPepperPlus', async function (request: FastifyRequest) {
    if (!request.user) {
      request.isPepperPlus = false;
      return;
    }

    // Check JWT claim first
    if (request.user.pepper_plus === true) {
      request.isPepperPlus = true;
      return;
    }

    // Fallback to database check
    const user = await db
      .selectFrom('users')
      .select(['is_pepper_plus', 'pepper_plus_expires_at'])
      .where('id', '=', request.user.id)
      .executeTakeFirst();

    request.isPepperPlus =
      !!user?.is_pepper_plus &&
      !!user.pepper_plus_expires_at &&
      new Date(user.pepper_plus_expires_at) > new Date();
  });
};

export default fp(pepperPlusPlugin, {
  name: 'pepper-plus',
});
