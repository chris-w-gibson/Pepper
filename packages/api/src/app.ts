import Fastify from 'fastify';
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
// import sensible from '@fastify/sensible';
import jwt from './plugins/jwt';
import pepperPlus from './plugins/pepper-plus';
import rateLimiter from './plugins/rate-limiter';
import websocket from './plugins/websocket';
import versioningPlugin from './plugins/versioning';
import monitoringPlugin from './plugins/monitoring';
import loggingPlugin from './plugins/logging';
import securityPlugin from './plugins/security';
import authRoutes from './routes/auth';
import quizRoutes from './routes/quiz';
import profileRoutes from './routes/profile';
import taskRoutes from './routes/tasks';
import followRoutes from './routes/follows';
import messageRoutes from './routes/messages';
import discoveryRoutes from './routes/discovery';
import verificationRoutes from './routes/verification';
import reviewRoutes from './routes/reviews';
import moderationRoutes from './routes/moderation';
import blockRoutes from './routes/blocks';
import photoRoutes from './routes/photos';
import photoUploadRoutes from './routes/photo-upload';
import purchaseRoutes from './routes/purchases';
import premiumRoutes from './routes/premium';
import qrRoutes from './routes/qr';
import adminFeatureFlagRoutes from './routes/admin-feature-flags';
import datingTypeDisplayRoutes from './routes/dating-type-display';
import geolocationRoutes from './routes/geolocation';
import pushNotificationRoutes from './routes/push-notifications';
import shareRoutes from './routes/share';
import featureGatingRoutes from './routes/feature-gating';
import subscriptionManagementRoutes from './routes/subscription-management';
import personaQuizRoutes from './routes/persona-quiz';
import personaCardRoutes from './routes/persona-cards';
import personaEngagementRoutes from './routes/persona-engagement';
import { db } from './db';
import { GeolocationService } from './services/geolocation.service';
import { DiscoveryFilterService } from './services/discovery-filter.service';
import { FeatureFlagService } from './services/feature-flag.service';

declare module 'fastify' {
  interface FastifyInstance {
    db: typeof db;
    geolocationService: GeolocationService;
    discoveryFilterService: DiscoveryFilterService;
    featureFlagService: FeatureFlagService;
  }
}

const buildApp = (options = {}) => {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
      ...(process.env.NODE_ENV === 'development' && {
        transport: {
          target: 'pino-pretty',
          options: {
            translateTime: 'HH:MM:ss Z',
            ignore: 'pid,hostname',
          },
        },
      }),
    },
    ...options,
  });

  // Register plugins
  fastify.register(compress, {
    global: true,
    threshold: 1024, // Only compress responses larger than 1KB
    encodings: ['gzip', 'deflate'],
  });

  fastify.register(cors, {
    origin: process.env.CORS_ORIGIN?.split(',') || true,
    credentials: true,
  });

  fastify.register(helmet, {
    contentSecurityPolicy: false,
  });

  fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });

  // Add httpErrors manually since we're not using fastify-sensible
  fastify.decorate('httpErrors', {
    badRequest: (msg?: string) => new Error(msg || 'Bad Request'),
    unauthorized: (msg?: string) => new Error(msg || 'Unauthorized'),
    paymentRequired: (msg?: string) => new Error(msg || 'Payment Required'),
    forbidden: (msg?: string) => new Error(msg || 'Forbidden'),
    notFound: (msg?: string) => new Error(msg || 'Not Found'),
    conflict: (msg?: string) => new Error(msg || 'Conflict'),
    tooManyRequests: (msg?: string) => new Error(msg || 'Too Many Requests'),
    internalServerError: (msg?: string) => new Error(msg || 'Internal Server Error'),
  });

  // Register core plugins
  fastify.register(loggingPlugin);
  fastify.register(securityPlugin);
  fastify.register(monitoringPlugin);

  // Register versioning before other plugins
  fastify.register(versioningPlugin, {
    defaultVersion: '1.0.0',
    supportedVersions: ['1.0.0', '2.0.0'],
    deprecatedVersions: [],
    strict: true,
  });

  // fastify.register(sensible);
  fastify.register(jwt);
  fastify.register(pepperPlus);
  fastify.register(rateLimiter);
  fastify.register(websocket);

  // Decorate with database and services
  fastify.decorate('db', db);
  fastify.decorate('geolocationService', new GeolocationService());
  fastify.decorate('discoveryFilterService', new DiscoveryFilterService());
  fastify.decorate('featureFlagService', new FeatureFlagService());

  // Register routes with version support
  // Legacy routes (will use default version)
  fastify.register(authRoutes, { prefix: '/api/v1' });
  fastify.register(quizRoutes, { prefix: '/api/v1' });
  fastify.register(profileRoutes, { prefix: '/api/v1' });
  fastify.register(taskRoutes, { prefix: '/api/v1' });
  fastify.register(followRoutes, { prefix: '/api/v1' });
  fastify.register(messageRoutes, { prefix: '/api/v1' });
  fastify.register(discoveryRoutes, { prefix: '/api/v1' });
  fastify.register(verificationRoutes, { prefix: '/api/v1' });
  fastify.register(reviewRoutes, { prefix: '/api/v1' });
  fastify.register(moderationRoutes, { prefix: '/api/v1/moderation' });
  fastify.register(blockRoutes, { prefix: '/api/v1' });
  fastify.register(photoRoutes, { prefix: '/api/v1/photos' });
  fastify.register(photoUploadRoutes, { prefix: '/api/v1/photos/upload' });
  fastify.register(purchaseRoutes, { prefix: '/api/v1/purchases' });
  fastify.register(premiumRoutes, { prefix: '/api/v1/premium' });
  fastify.register(qrRoutes, { prefix: '/api/v1/qr' });
  fastify.register(adminFeatureFlagRoutes, { prefix: '/api/admin/feature-flags' });
  fastify.register(datingTypeDisplayRoutes, { prefix: '/api/v1/dating-type-display' });
  fastify.register(geolocationRoutes, { prefix: '/api/v1/geolocation' });
  fastify.register(pushNotificationRoutes, { prefix: '/api/v1/notifications' });
  fastify.register(shareRoutes, { prefix: '/api/v1/share' });
  fastify.register(featureGatingRoutes, { prefix: '/api/v1/features' });
  fastify.register(subscriptionManagementRoutes, { prefix: '/api/v1/subscription' });

  // Personality Engine v2 routes
  fastify.register(personaQuizRoutes, { prefix: '/api/v2' });
  fastify.register(personaCardRoutes, { prefix: '/api/v2' });
  fastify.register(personaEngagementRoutes, { prefix: '/api/v2' });

  // Versioned routes (new structure)
  // These routes will respect API versioning headers
  // import v1Routes from './routes/v1';
  // fastify.register(v1Routes, { prefix: '/v1' });

  // Health check
  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  return fastify;
};

export { buildApp as build };
export default buildApp;
