import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from 'fastify';
import { cacheService } from '../services/cache.service';
import crypto from 'crypto';

export interface CacheMiddlewareOptions {
  namespace: string;
  ttl?: number;
  keyGenerator?: (request: FastifyRequest) => string;
  shouldCache?: (request: FastifyRequest, response: any) => boolean;
}

export function cacheMiddleware(options: CacheMiddlewareOptions) {
  return async function (
    request: FastifyRequest,
    reply: FastifyReply,
    done: HookHandlerDoneFunction
  ) {
    // Only cache GET requests
    if (request.method !== 'GET') {
      return done();
    }

    // Generate cache key
    const cacheKey = options.keyGenerator
      ? options.keyGenerator(request)
      : generateDefaultCacheKey(request);

    // Try to get from cache
    const cached = await cacheService.get(options.namespace, cacheKey);
    if (cached) {
      reply.header('X-Cache', 'HIT');
      reply.send(cached);
      return;
    }

    // Store original send function
    const originalSend = reply.send.bind(reply);

    // Override send to cache the response
    reply.send = function (data: any) {
      // Check if we should cache this response
      const shouldCache = options.shouldCache ? options.shouldCache(request, data) : true;

      if (shouldCache && reply.statusCode === 200) {
        // Cache the response asynchronously
        cacheService
          .set(options.namespace, cacheKey, data, { ttl: options.ttl })
          .catch((err) => {
            request.log.error({ err }, 'Failed to cache response');
          });
      }

      reply.header('X-Cache', 'MISS');
      return originalSend(data);
    };

    done();
  };
}

function generateDefaultCacheKey(request: FastifyRequest): string {
  const userId = request.user?.id || 'anonymous';
  const url = request.url;
  const queryString = JSON.stringify(request.query);

  const hash = crypto
    .createHash('md5')
    .update(`${userId}:${url}:${queryString}`)
    .digest('hex');

  return hash;
}

// Pre-configured middleware for common endpoints
export const profileCacheMiddleware = cacheMiddleware({
  namespace: 'profile',
  ttl: 300, // 5 minutes
  keyGenerator: (request) => {
    const params = request.params as { userId: string };
    return params.userId;
  },
});

export const discoveryCacheMiddleware = cacheMiddleware({
  namespace: 'discovery',
  ttl: 60, // 1 minute
  keyGenerator: (request) => {
    const userId = request.user?.id || '';
    const query = request.query as Record<string, any>;
    const filterHash = cacheService.generateFilterHash(query);
    return `${userId}:${filterHash}`;
  },
});

export const badgesCacheMiddleware = cacheMiddleware({
  namespace: 'badges',
  ttl: 600, // 10 minutes
  keyGenerator: (request) => {
    const params = request.params as { userId: string };
    return params.userId;
  },
});

export const tasksCacheMiddleware = cacheMiddleware({
  namespace: 'tasks',
  ttl: 300, // 5 minutes
  keyGenerator: (request) => {
    const userId = request.user?.id || '';
    const today = new Date().toISOString().split('T')[0];
    return `${userId}:${today}`;
  },
});

// Cache invalidation helpers
export async function invalidateUserCache(userId: string): Promise<void> {
  await Promise.all([
    cacheService.invalidateUserProfile(userId),
    cacheService.invalidatePepperBalance(userId),
    cacheService.invalidateConversationList(userId),
    cacheService.del('tasks', `${userId}:${new Date().toISOString().split('T')[0]}`),
  ]);
}

export async function invalidateDiscoveryCache(): Promise<void> {
  await cacheService.invalidateNamespace('discovery');
}