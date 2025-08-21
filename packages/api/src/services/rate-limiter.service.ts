import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

export interface RateLimitConfig {
  windowMs: number;
  maxAttempts: number;
  blockDurationMs?: number;
  keyPrefix: string;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  requiresCaptcha: boolean;
  blocked: boolean;
  blockedUntil?: Date;
}

export class RateLimiterService {
  private readonly configs: Record<string, RateLimitConfig> = {
    // AC1: Same task >2x per hour yields no credit
    taskCompletion: {
      windowMs: 60 * 60 * 1000, // 1 hour
      maxAttempts: 2,
      keyPrefix: 'ratelimit:task',
    },
    // Spice up messages: max 3 per 24h
    spiceMessage: {
      windowMs: 24 * 60 * 60 * 1000, // 24 hours
      maxAttempts: 3,
      keyPrefix: 'ratelimit:spice',
    },
    // Login attempts
    login: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      maxAttempts: 5,
      blockDurationMs: 60 * 60 * 1000, // 1 hour block
      keyPrefix: 'ratelimit:login',
    },
    // Profile updates
    profileUpdate: {
      windowMs: 60 * 60 * 1000, // 1 hour
      maxAttempts: 10,
      keyPrefix: 'ratelimit:profile',
    },
    // Message sending
    message: {
      windowMs: 60 * 1000, // 1 minute
      maxAttempts: 30,
      keyPrefix: 'ratelimit:message',
    },
    // Follow/unfollow
    follow: {
      windowMs: 60 * 60 * 1000, // 1 hour
      maxAttempts: 50,
      keyPrefix: 'ratelimit:follow',
    },
    // API requests (general)
    api: {
      windowMs: 60 * 1000, // 1 minute
      maxAttempts: 100,
      keyPrefix: 'ratelimit:api',
    },
  };

  private readonly CAPTCHA_THRESHOLD = 3; // AC2: Burst attempts trigger reCAPTCHA
  private readonly COOLDOWN_DURATION_MS = 60 * 60 * 1000; // AC3: 1h cooldown

  async checkLimit(
    action: string,
    identifier: string,
    metadata?: Record<string, any>,
  ): Promise<RateLimitResult> {
    const config = this.configs[action];
    if (!config) {
      throw new Error(`Unknown rate limit action: ${action}`);
    }

    const now = Date.now();
    const windowStart = now - config.windowMs;
    const key = `${config.keyPrefix}:${identifier}`;
    const blockKey = `${key}:blocked`;
    const burstKey = `${key}:burst`;

    // Check if blocked
    const blockedUntil = await redisService.get(blockKey);
    if (blockedUntil) {
      const blockedUntilMs = parseInt(blockedUntil);
      if (blockedUntilMs > now) {
        return {
          allowed: false,
          remaining: 0,
          resetAt: new Date(blockedUntilMs),
          requiresCaptcha: false,
          blocked: true,
          blockedUntil: new Date(blockedUntilMs),
        };
      }
    }

    // Get current attempts in window
    const attempts = await redisService.zcount(key, windowStart, now);

    // Check burst attempts (AC2)
    const recentBurstAttempts = await redisService.incr(burstKey);
    await redisService.expire(burstKey, 60); // Reset burst counter after 1 minute

    const requiresCaptcha = recentBurstAttempts >= this.CAPTCHA_THRESHOLD;

    if (attempts >= config.maxAttempts) {
      // AC3: 1h cooldown after three rate-limit hits
      const rateLimitHits = await redisService.incr(`${key}:hits`);
      await redisService.expire(`${key}:hits`, 3600);

      if (rateLimitHits >= 3 && config.blockDurationMs) {
        const blockedUntilMs = now + this.COOLDOWN_DURATION_MS;
        await redisService.set(
          blockKey,
          blockedUntilMs.toString(),
          this.COOLDOWN_DURATION_MS / 1000,
        );

        // AC4: Log all throttling events
        await this.logThrottlingEvent(action, identifier, metadata);

        return {
          allowed: false,
          remaining: 0,
          resetAt: new Date(now + config.windowMs),
          requiresCaptcha: true,
          blocked: true,
          blockedUntil: new Date(blockedUntilMs),
        };
      }

      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(now + config.windowMs),
        requiresCaptcha,
        blocked: false,
      };
    }

    // Add current attempt
    await redisService.zadd(key, now, `${now}:${Math.random()}`);
    await redisService.expire(key, Math.ceil(config.windowMs / 1000));

    // Clean old entries
    await redisService.zremrangebyscore(key, '-inf', windowStart);

    return {
      allowed: true,
      remaining: config.maxAttempts - attempts - 1,
      resetAt: new Date(now + config.windowMs),
      requiresCaptcha,
      blocked: false,
    };
  }

  async resetLimit(action: string, identifier: string): Promise<void> {
    const config = this.configs[action];
    if (!config) {
      throw new Error(`Unknown rate limit action: ${action}`);
    }

    const key = `${config.keyPrefix}:${identifier}`;
    const blockKey = `${key}:blocked`;
    const burstKey = `${key}:burst`;
    const hitsKey = `${key}:hits`;

    await Promise.all([
      redisService.del(key),
      redisService.del(blockKey),
      redisService.del(burstKey),
      redisService.del(hitsKey),
    ]);
  }

  async isBlocked(
    action: string,
    identifier: string,
  ): Promise<{
    blocked: boolean;
    blockedUntil?: Date;
  }> {
    const config = this.configs[action];
    if (!config) {
      throw new Error(`Unknown rate limit action: ${action}`);
    }

    const blockKey = `${config.keyPrefix}:${identifier}:blocked`;
    const blockedUntil = await redisService.get(blockKey);

    if (!blockedUntil) {
      return { blocked: false };
    }

    const blockedUntilMs = parseInt(blockedUntil);
    const now = Date.now();

    if (blockedUntilMs > now) {
      return {
        blocked: true,
        blockedUntil: new Date(blockedUntilMs),
      };
    }

    // Clean up expired block
    await redisService.del(blockKey);
    return { blocked: false };
  }

  private async logThrottlingEvent(
    action: string,
    identifier: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    // AC4: Log all throttling events with user-agent and device ID
    const event = {
      timestamp: new Date(),
      action,
      identifier,
      userAgent: metadata?.userAgent,
      deviceId: metadata?.deviceId,
      ipAddress: metadata?.ipAddress,
      additionalData: metadata,
    };

    console.log('Rate limit throttling event:', event);

    // In production, this would be sent to a logging service
    // await loggingService.log('rate_limit_throttle', event);
  }

  async checkTaskCompletionLimit(
    userId: UserId,
    taskType: string,
  ): Promise<{
    allowed: boolean;
    reason?: string;
  }> {
    // AC1: Same task >2x per hour yields no credit
    const key = `${this.configs.taskCompletion.keyPrefix}:${userId}:${taskType}`;
    const result = await this.checkLimit('taskCompletion', key);

    if (!result.allowed) {
      return {
        allowed: false,
        reason: 'Task completed too frequently. Try again later.',
      };
    }

    return { allowed: true };
  }

  async recordDeviceFingerprint(
    userId: UserId,
    deviceId: string,
    metadata: {
      userAgent: string;
      ipAddress?: string;
      platform?: string;
    },
  ): Promise<void> {
    const key = `device:${userId}:${deviceId}`;
    const data = {
      lastSeen: Date.now(),
      ...metadata,
    };

    await redisService.set(key, JSON.stringify(data), 30 * 24 * 60 * 60); // 30 days
  }

  async checkSuspiciousActivity(
    userId: UserId,
    _deviceId: string,
  ): Promise<{
    suspicious: boolean;
    reasons: string[];
  }> {
    const reasons: string[] = [];

    // Check for multiple device IDs in short time
    const devicePattern = `device:${userId}:*`;
    const devices = await redisService.keys(devicePattern);

    if (devices.length > 5) {
      reasons.push('Multiple devices detected');
    }

    // Check for rapid action patterns
    const actions = ['message', 'follow', 'spiceMessage'];
    for (const action of actions) {
      const result = await this.checkLimit(action, userId);
      if (result.blocked || result.requiresCaptcha) {
        reasons.push(`Suspicious ${action} activity`);
      }
    }

    return {
      suspicious: reasons.length > 0,
      reasons,
    };
  }
}
