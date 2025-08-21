import type { FastifyPluginAsync } from 'fastify';
import authRoutes from './auth';
import profileRoutes from './profile';
import socialRoutes from './social';
import messagesRoutes from './messages';
import pepperRoutes from './pepper';
import subscriptionRoutes from './subscription';

const v1Routes: FastifyPluginAsync = async (fastify) => {
  // Register all v1 routes
  await fastify.register(authRoutes, { prefix: '/auth' });
  await fastify.register(profileRoutes, { prefix: '/profile' });
  await fastify.register(socialRoutes, { prefix: '/social' });
  await fastify.register(messagesRoutes, { prefix: '/messages' });
  await fastify.register(pepperRoutes, { prefix: '/pepper' });
  await fastify.register(subscriptionRoutes, { prefix: '/subscription' });

  // Version info endpoint
  fastify.get('/', async (request, reply) => {
    return {
      version: '1.0.0',
      status: 'stable',
      endpoints: {
        auth: '/v1/auth',
        profile: '/v1/profile',
        social: '/v1/social',
        messages: '/v1/messages',
        pepper: '/v1/pepper',
        subscription: '/v1/subscription',
      },
    };
  });
};

export default v1Routes;