import fp from 'fastify-plugin';
import type {
  FastifyPluginAsync,
  FastifyRequest,
  FastifyReply,
  preHandlerAsyncHookHandler,
} from 'fastify';
import { RateLimiterService } from '../services/rate-limiter.service';
import { CaptchaService } from '../services/captcha.service';

declare module 'fastify' {
  interface FastifyInstance {
    rateLimiter: RateLimiterService;
    captcha: CaptchaService;
    customRateLimit: (action: string, options?: RateLimitOptions) => preHandlerAsyncHookHandler;
  }
}

interface RateLimitOptions {
  keyGenerator?: (request: FastifyRequest) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  requireCaptchaOnLimit?: boolean;
}

const rateLimiterPlugin: FastifyPluginAsync = async (fastify) => {
  const rateLimiter = new RateLimiterService();
  const captcha = new CaptchaService();

  fastify.decorate('rateLimiter', rateLimiter);
  fastify.decorate('captcha', captcha);

  // Rate limiting decorator
  fastify.decorate(
    'customRateLimit',
    function (action: string, options: RateLimitOptions = {}): preHandlerAsyncHookHandler {
      return async function (request: FastifyRequest, reply: FastifyReply) {
        // Generate rate limit key
        const defaultKey = request.user?.id || request.ip;
        const key = options.keyGenerator ? options.keyGenerator(request) : defaultKey;

        // Collect metadata for logging
        const metadata = {
          userAgent: request.headers['user-agent'],
          deviceId: request.headers['x-device-id'] as string,
          ipAddress: request.ip,
          userId: request.user?.id,
        };

        // Check rate limit
        const result = await rateLimiter.checkLimit(action, key, metadata);

        // Set rate limit headers
        reply.header('X-RateLimit-Limit', result.remaining.toString());
        reply.header('X-RateLimit-Remaining', result.remaining.toString());
        reply.header('X-RateLimit-Reset', result.resetAt.toISOString());

        if (!result.allowed) {
          // Check if CAPTCHA is required and handle it
          if (result.requiresCaptcha && options.requireCaptchaOnLimit) {
            const captchaToken = request.headers['x-captcha-token'] as string;
            const captchaChallenge = request.headers['x-captcha-challenge'] as string;

            if (captchaToken && captchaChallenge) {
              const verification = await captcha.verifyChallenge(
                captchaChallenge,
                captchaToken,
                request.ip,
              );

              if (verification.success) {
                // Allow request to proceed after successful CAPTCHA
                return;
              }
            }

            // Create new CAPTCHA challenge
            const challenge = await captcha.createChallenge(key, action);

            return reply.code(429).send({
              error: 'Rate limit exceeded',
              code: 'RATE_LIMIT_CAPTCHA_REQUIRED',
              captcha: {
                required: true,
                challengeId: challenge.challengeId,
                type: challenge.challengeType,
                siteKey: challenge.siteKey,
              },
              retryAfter: result.resetAt,
            });
          }

          const errorResponse: any = {
            error: 'Rate limit exceeded',
            code: result.blocked ? 'RATE_LIMIT_BLOCKED' : 'RATE_LIMIT_EXCEEDED',
            retryAfter: result.resetAt,
          };

          if (result.blocked && result.blockedUntil) {
            errorResponse.blockedUntil = result.blockedUntil;
            errorResponse.message = 'Too many attempts. Please try again later.';
          }

          return reply.code(429).send(errorResponse);
        }

        // Record device fingerprint if available
        if (request.user?.id && metadata.deviceId) {
          await rateLimiter.recordDeviceFingerprint(request.user.id, metadata.deviceId, {
            userAgent: metadata.userAgent || '',
            ipAddress: metadata.ipAddress,
            platform: request.headers['x-platform'] as string,
          });
        }

        return;
      };
    },
  );

  // Global rate limiting for all API routes
  fastify.addHook('onRequest', async (request, reply) => {
    // Skip rate limiting for certain paths
    const skipPaths = ['/health', '/metrics', '/docs'];
    if (skipPaths.some((path) => request.url.startsWith(path))) {
      return;
    }

    // Apply general API rate limiting
    const key = request.user?.id || request.ip;
    const result = await rateLimiter.checkLimit('api', key);

    if (!result.allowed) {
      return reply.code(429).send({
        error: 'Too many requests',
        code: 'RATE_LIMIT_API',
        retryAfter: result.resetAt,
      });
    }
  });

  // Middleware to check for suspicious activity
  fastify.addHook('onRequest', async (request) => {
    if (!request.user?.id) return;

    const deviceId = request.headers['x-device-id'] as string;
    if (!deviceId) return;

    const { suspicious, reasons } = await rateLimiter.checkSuspiciousActivity(
      request.user.id,
      deviceId,
    );

    if (suspicious) {
      request.log.warn(
        {
          userId: request.user.id,
          deviceId,
          reasons,
        },
        'Suspicious activity detected',
      );
    }
  });
};

export default fp(rateLimiterPlugin, {
  name: 'rate-limiter',
});
