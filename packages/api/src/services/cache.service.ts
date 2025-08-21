import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  namespace?: string;
}

export class CacheService {
  private readonly DEFAULT_TTL = 300; // 5 minutes
  private readonly CACHE_VERSION = 1;

  private generateKey(namespace: string, key: string): string {
    return `cache:v${this.CACHE_VERSION}:${namespace}:${key}`;
  }

  async get<T>(namespace: string, key: string): Promise<T | null> {
    const cacheKey = this.generateKey(namespace, key);
    const cached = await redisService.get(cacheKey);

    if (!cached) {
      return null;
    }

    try {
      return JSON.parse(cached) as T;
    } catch {
      // Invalid JSON, delete the key
      await redisService.del(cacheKey);
      return null;
    }
  }

  async set<T>(namespace: string, key: string, value: T, options?: CacheOptions): Promise<void> {
    const cacheKey = this.generateKey(namespace, key);
    const ttl = options?.ttl ?? this.DEFAULT_TTL;

    await redisService.set(cacheKey, JSON.stringify(value), ttl);
  }

  async del(namespace: string, key: string): Promise<void> {
    const cacheKey = this.generateKey(namespace, key);
    await redisService.del(cacheKey);
  }

  async invalidateNamespace(namespace: string): Promise<void> {
    const pattern = `cache:v${this.CACHE_VERSION}:${namespace}:*`;
    const keys = await redisService.keys(pattern);

    if (keys.length > 0) {
      await redisService.del(...keys);
    }
  }

  // Profile-specific caching methods
  async getUserProfile(userId: UserId): Promise<any | null> {
    return this.get('profile', userId);
  }

  async setUserProfile(userId: UserId, profile: any, ttl = 600): Promise<void> {
    await this.set('profile', userId, profile, { ttl });
  }

  async invalidateUserProfile(userId: UserId): Promise<void> {
    await this.del('profile', userId);
  }

  // Discovery feed caching
  async getDiscoveryFeed(userId: UserId, page: number, filterHash: string): Promise<any | null> {
    const key = `${userId}:${page}:${filterHash}`;
    return this.get('discovery', key);
  }

  async setDiscoveryFeed(
    userId: UserId,
    page: number,
    filterHash: string,
    feed: any,
    ttl = 180, // 3 minutes
  ): Promise<void> {
    const key = `${userId}:${page}:${filterHash}`;
    await this.set('discovery', key, feed, { ttl });
  }

  // Badge caching
  async getUserBadges(userId: UserId): Promise<any[] | null> {
    return this.get('badges', userId);
  }

  async setUserBadges(userId: UserId, badges: any[], ttl = 3600): Promise<void> {
    await this.set('badges', userId, badges, { ttl });
  }

  // Feature flag caching
  async getFeatureFlags(userId: UserId): Promise<Record<string, any> | null> {
    return this.get('feature-flags', userId);
  }

  async setFeatureFlags(userId: UserId, flags: Record<string, any>, ttl = 300): Promise<void> {
    await this.set('feature-flags', userId, flags, { ttl });
  }

  // Pepper balance caching (with shorter TTL for accuracy)
  async getPepperBalance(userId: UserId): Promise<number | null> {
    return this.get('pepper-balance', userId);
  }

  async setPepperBalance(userId: UserId, balance: number, ttl = 60): Promise<void> {
    await this.set('pepper-balance', userId, balance, { ttl });
  }

  async invalidatePepperBalance(userId: UserId): Promise<void> {
    await this.del('pepper-balance', userId);
  }

  // Task progress caching
  async getTaskProgress(userId: UserId, date: string): Promise<any | null> {
    const key = `${userId}:${date}`;
    return this.get('task-progress', key);
  }

  async setTaskProgress(userId: UserId, date: string, progress: any, ttl = 3600): Promise<void> {
    const key = `${userId}:${date}`;
    await this.set('task-progress', key, progress, { ttl });
  }

  // Conversation list caching
  async getConversationList(userId: UserId): Promise<any[] | null> {
    return this.get('conversations', userId);
  }

  async setConversationList(userId: UserId, conversations: any[], ttl = 120): Promise<void> {
    await this.set('conversations', userId, conversations, { ttl });
  }

  async invalidateConversationList(userId: UserId): Promise<void> {
    await this.del('conversations', userId);
  }

  // Generate a hash for filters to use as cache key
  generateFilterHash(filters: Record<string, any>): string {
    const sortedKeys = Object.keys(filters).sort();
    const normalized = sortedKeys.reduce(
      (acc, key) => {
        acc[key] = filters[key];
        return acc;
      },
      {} as Record<string, any>,
    );

    return Buffer.from(JSON.stringify(normalized)).toString('base64');
  }

  // Cache warming for frequently accessed data
  async warmCache(userId: UserId): Promise<void> {
    // This could be called on login to pre-load frequently accessed data
    // Implementation would depend on specific needs
  }
}

export const cacheService = new CacheService();
