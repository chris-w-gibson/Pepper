import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { register, collectDefaultMetrics, Counter, Histogram, Gauge, Summary } from 'prom-client';

declare module 'fastify' {
  interface FastifyInstance {
    metrics: {
      httpRequestDuration: Histogram<string>;
      httpRequestTotal: Counter<string>;
      httpRequestErrors: Counter<string>;
      activeConnections: Gauge<string>;
      pepperTransactions: Counter<string>;
      matchesCreated: Counter<string>;
      messagesDelivered: Counter<string>;
      subscriptionPurchases: Counter<string>;
      dbQueryDuration: Histogram<string>;
      cacheHitRate: Summary<string>;
    };
  }
}

const monitoringPlugin: FastifyPluginAsync = async (fastify) => {
  // Collect default metrics (CPU, memory, etc.)
  collectDefaultMetrics({ prefix: 'pepper_api_' });

  // HTTP metrics
  const httpRequestDuration = new Histogram({
    name: 'pepper_api_http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.001, 0.005, 0.015, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 1, 2, 5],
  });

  const httpRequestTotal = new Counter({
    name: 'pepper_api_http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
  });

  const httpRequestErrors = new Counter({
    name: 'pepper_api_http_request_errors_total',
    help: 'Total number of HTTP request errors',
    labelNames: ['method', 'route', 'error_type'],
  });

  const activeConnections = new Gauge({
    name: 'pepper_api_active_connections',
    help: 'Number of active connections',
    labelNames: ['type'],
  });

  // Business metrics
  const pepperTransactions = new Counter({
    name: 'pepper_api_pepper_transactions_total',
    help: 'Total number of pepper transactions',
    labelNames: ['type', 'category'],
  });

  const matchesCreated = new Counter({
    name: 'pepper_api_matches_created_total',
    help: 'Total number of matches created',
  });

  const messagesDelivered = new Counter({
    name: 'pepper_api_messages_delivered_total',
    help: 'Total number of messages delivered',
    labelNames: ['type'],
  });

  const subscriptionPurchases = new Counter({
    name: 'pepper_api_subscription_purchases_total',
    help: 'Total number of subscription purchases',
    labelNames: ['plan_type', 'platform'],
  });

  // Performance metrics
  const dbQueryDuration = new Histogram({
    name: 'pepper_api_db_query_duration_seconds',
    help: 'Duration of database queries in seconds',
    labelNames: ['operation', 'table'],
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  });

  const cacheHitRate = new Summary({
    name: 'pepper_api_cache_hit_rate',
    help: 'Cache hit rate',
    labelNames: ['cache_type'],
    percentiles: [0.5, 0.9, 0.95, 0.99],
  });

  // Decorate fastify with metrics
  fastify.decorate('metrics', {
    httpRequestDuration,
    httpRequestTotal,
    httpRequestErrors,
    activeConnections,
    pepperTransactions,
    matchesCreated,
    messagesDelivered,
    subscriptionPurchases,
    dbQueryDuration,
    cacheHitRate,
  });

  // Track HTTP requests
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    // Track request start time
    request.startTime = Date.now();
    
    // Increment active connections
    activeConnections.inc({ type: 'http' });
  });

  fastify.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    // Calculate request duration
    const duration = (Date.now() - (request.startTime || Date.now())) / 1000;
    
    // Get route pattern (not the actual URL to avoid high cardinality)
    const route = request.routerPath || request.url;
    const method = request.method;
    const statusCode = reply.statusCode.toString();

    // Record metrics
    httpRequestDuration.observe({ method, route, status_code: statusCode }, duration);
    httpRequestTotal.inc({ method, route, status_code: statusCode });

    // Decrement active connections
    activeConnections.dec({ type: 'http' });

    // Log slow requests
    if (duration > 1) {
      fastify.log.warn({
        method,
        url: request.url,
        duration,
        statusCode,
      }, 'Slow request detected');
    }
  });

  fastify.addHook('onError', async (request: FastifyRequest, reply: FastifyReply, error: Error) => {
    const route = request.routerPath || request.url;
    const method = request.method;
    const errorType = error.name || 'UnknownError';

    httpRequestErrors.inc({ method, route, error_type: errorType });

    // Log errors with context
    fastify.log.error({
      method,
      url: request.url,
      error: error.message,
      stack: error.stack,
      userId: request.user?.id,
    }, 'Request error');
  });

  // Metrics endpoint
  fastify.get('/metrics', async (request, reply) => {
    reply.type('text/plain');
    return register.metrics();
  });

  // Health check with detailed status
  fastify.get('/health', async (request, reply) => {
    try {
      // Check database connection
      const dbHealthy = await checkDatabaseHealth();
      
      // Check Redis connection
      const redisHealthy = await checkRedisHealth();
      
      // Check external services
      const servicesHealthy = await checkExternalServices();

      const allHealthy = dbHealthy && redisHealthy && servicesHealthy;
      const status = allHealthy ? 'healthy' : 'degraded';

      reply.code(allHealthy ? 200 : 503);
      return {
        status,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        checks: {
          database: dbHealthy ? 'ok' : 'error',
          redis: redisHealthy ? 'ok' : 'error',
          externalServices: servicesHealthy ? 'ok' : 'error',
        },
        version: process.env.APP_VERSION || 'unknown',
        environment: process.env.NODE_ENV,
      };
    } catch (error) {
      reply.code(503);
      return {
        status: 'unhealthy',
        error: 'Health check failed',
        timestamp: new Date().toISOString(),
      };
    }
  });

  // Helper functions for health checks
  async function checkDatabaseHealth(): Promise<boolean> {
    try {
      const result = await fastify.db.selectFrom('users').select('id').limit(1).execute();
      return true;
    } catch {
      return false;
    }
  }

  async function checkRedisHealth(): Promise<boolean> {
    try {
      const { redisService } = await import('../services/redis.service');
      await redisService.ping();
      return true;
    } catch {
      return false;
    }
  }

  async function checkExternalServices(): Promise<boolean> {
    // Check critical external services
    // For now, return true as these are optional
    return true;
  }

  // Custom metrics helpers
  fastify.decorate('recordBusinessMetric', function(metric: string, labels?: Record<string, string>) {
    switch (metric) {
      case 'pepper_transaction':
        pepperTransactions.inc(labels || {});
        break;
      case 'match_created':
        matchesCreated.inc();
        break;
      case 'message_delivered':
        messagesDelivered.inc(labels || {});
        break;
      case 'subscription_purchase':
        subscriptionPurchases.inc(labels || {});
        break;
    }
  });

  // Database query monitoring
  fastify.decorate('recordDbQuery', function(operation: string, table: string, duration: number) {
    dbQueryDuration.observe({ operation, table }, duration / 1000);
  });

  // Cache monitoring
  fastify.decorate('recordCacheMetric', function(hit: boolean, cacheType: string) {
    cacheHitRate.observe({ cache_type: cacheType }, hit ? 1 : 0);
  });
};

// Extend FastifyRequest type
declare module 'fastify' {
  interface FastifyRequest {
    startTime?: number;
  }

  interface FastifyInstance {
    recordBusinessMetric: (metric: string, labels?: Record<string, string>) => void;
    recordDbQuery: (operation: string, table: string, duration: number) => void;
    recordCacheMetric: (hit: boolean, cacheType: string) => void;
  }
}

export default fp(monitoringPlugin, {
  name: 'monitoring',
});