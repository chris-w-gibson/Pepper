import { FastifyPluginAsync } from 'fastify';

interface GetRateLimitStatusResponse {
  limits: Array<{
    action: string;
    limit: number;
    remaining: number;
    resetAt: string;
    blocked: boolean;
    blockedUntil?: string;
  }>;
  suspicious: boolean;
  suspiciousReasons?: string[];
}

interface CaptchaChallengeRequest {
  action: string;
  type?: 'recaptcha' | 'turnstile' | 'hcaptcha';
}

interface CaptchaChallengeResponse {
  challengeId: string;
  type: string;
  siteKey: string;
  expiresAt: string;
}

interface CaptchaVerifyRequest {
  challengeId: string;
  token: string;
}

interface CaptchaVerifyResponse {
  success: boolean;
  score?: number;
  errorCodes?: string[];
}

const rateLimitRoutes: FastifyPluginAsync = async (fastify) => {
  // Get current rate limit status for authenticated user
  fastify.get<{ Reply: GetRateLimitStatusResponse }>(
    '/status',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const deviceId = request.headers['x-device-id'] as string;

      // Check various rate limits
      const actions = [
        { name: 'api', limit: 100 },
        { name: 'message', limit: 30 },
        { name: 'spiceMessage', limit: 3 },
        { name: 'follow', limit: 50 },
        { name: 'profileUpdate', limit: 10 },
        { name: 'taskCompletion', limit: 2 },
      ];

      const limits = await Promise.all(
        actions.map(async (action) => {
          const key = userId;
          const blocked = await fastify.rateLimiter.isBlocked(action.name, key);

          // Get current state without incrementing
          const result = await fastify.rateLimiter.checkLimit(action.name, key + ':check', {
            userAgent: request.headers['user-agent'],
            deviceId,
          });

          return {
            action: action.name,
            limit: action.limit,
            remaining: result.remaining,
            resetAt: result.resetAt.toISOString(),
            blocked: blocked.blocked,
            blockedUntil: blocked.blockedUntil?.toISOString(),
          };
        }),
      );

      // Check for suspicious activity
      const suspiciousCheck = deviceId
        ? await fastify.rateLimiter.checkSuspiciousActivity(userId, deviceId)
        : { suspicious: false, reasons: [] };

      return reply.send({
        limits,
        suspicious: suspiciousCheck.suspicious,
        suspiciousReasons: suspiciousCheck.suspicious ? suspiciousCheck.reasons : undefined,
      });
    },
  );

  // Create CAPTCHA challenge
  fastify.post<{ Body: CaptchaChallengeRequest; Reply: CaptchaChallengeResponse }>(
    '/captcha/challenge',
    async (request, reply) => {
      const { action, type = 'turnstile' } = request.body;
      const userId = request.user?.id || request.ip;

      const challenge = await fastify.captcha.createChallenge(userId, action, type);

      return reply.send({
        challengeId: challenge.challengeId,
        type: challenge.challengeType,
        siteKey: challenge.siteKey,
        expiresAt: challenge.expiresAt.toISOString(),
      });
    },
  );

  // Verify CAPTCHA
  fastify.post<{ Body: CaptchaVerifyRequest; Reply: CaptchaVerifyResponse }>(
    '/captcha/verify',
    async (request, reply) => {
      const { challengeId, token } = request.body;

      const result = await fastify.captcha.verifyChallenge(challengeId, token, request.ip);

      return reply.send({
        success: result.success,
        score: result.score,
        errorCodes: result.errorCodes,
      });
    },
  );

  // Admin endpoints
  fastify.register(async (adminRoutes) => {
    adminRoutes.addHook('onRequest', async (request, reply) => {
      await fastify.authenticate(request);
      if (!request.user.isAdmin) {
        return reply.code(403).send({ error: 'Admin access required' });
      }
    });

    // Reset rate limits for a user
    adminRoutes.post<{ Body: { userId: string; action?: string } }>(
      '/reset',
      async (request, reply) => {
        const { userId, action } = request.body;

        if (action) {
          await fastify.rateLimiter.resetLimit(action, userId);
          return reply.send({
            success: true,
            message: `Rate limit reset for action ${action}`,
          });
        }

        // Reset all common actions
        const actions = [
          'api',
          'message',
          'spiceMessage',
          'follow',
          'profileUpdate',
          'taskCompletion',
        ];
        await Promise.all(actions.map((a) => fastify.rateLimiter.resetLimit(a, userId)));

        return reply.send({
          success: true,
          message: 'All rate limits reset',
        });
      },
    );

    // Get rate limit stats for monitoring
    adminRoutes.get('/stats', async (request, reply) => {
      // This would connect to a monitoring service in production
      return reply.send({
        totalBlockedUsers: 0,
        recentThrottles: [],
        captchaChallenges: {
          created: 0,
          verified: 0,
          failed: 0,
        },
      });
    });
  });
};

export default rateLimitRoutes;
