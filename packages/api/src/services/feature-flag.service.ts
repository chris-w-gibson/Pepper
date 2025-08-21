import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

export interface DiscoveryWeights {
  proximity: number;
  activity: number;
  intentSimilarity: number;
  reviewScore: number;
}

export interface FeatureFlags {
  discoveryWeights: DiscoveryWeights;
}

export interface FeatureFlagConfig {
  name: string;
  value: any;
  rolloutPercentage: number;
  targetedUserIds?: string[];
  updatedAt: Date;
}

export class FeatureFlagService {
  private readonly CACHE_TTL = 900; // 15 minutes (AC2)
  private readonly CACHE_KEY_PREFIX = 'feature_flags:';

  // Default weights as specified in the user story
  private readonly DEFAULT_DISCOVERY_WEIGHTS: DiscoveryWeights = {
    proximity: 60,
    activity: 25,
    intentSimilarity: 10,
    reviewScore: 5,
  };

  async getDiscoveryWeights(userId: UserId): Promise<DiscoveryWeights> {
    // Check cache first
    const cacheKey = `${this.CACHE_KEY_PREFIX}discovery_weights:${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached) {
      return JSON.parse(cached);
    }

    // Get user's assigned weights based on rollout
    const weights = await this.getUserDiscoveryWeights(userId);

    // Cache the result
    await redisService.set(cacheKey, JSON.stringify(weights), this.CACHE_TTL);

    return weights;
  }

  private async getUserDiscoveryWeights(userId: UserId): Promise<DiscoveryWeights> {
    // Check if user is in any targeted rollout
    const configKey = `${this.CACHE_KEY_PREFIX}config:discovery_weights`;
    const configStr = await redisService.get(configKey);

    if (!configStr) {
      // No remote config, use defaults
      return this.DEFAULT_DISCOVERY_WEIGHTS;
    }

    const config: FeatureFlagConfig = JSON.parse(configStr);

    // Check if user is specifically targeted
    if (config.targetedUserIds?.includes(userId)) {
      return config.value as DiscoveryWeights;
    }

    // Check rollout percentage
    if (this.isUserInRollout(userId, config.rolloutPercentage)) {
      return config.value as DiscoveryWeights;
    }

    // User not in rollout, use defaults
    return this.DEFAULT_DISCOVERY_WEIGHTS;
  }

  private isUserInRollout(userId: UserId, rolloutPercentage: number): boolean {
    // Use consistent hashing to ensure user always gets same result
    const hash = this.hashUserId(userId);
    const userBucket = hash % 100;
    return userBucket < rolloutPercentage;
  }

  private hashUserId(userId: UserId): number {
    // Simple hash function for consistent bucketing
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      const char = userId.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  async updateDiscoveryWeights(
    weights: DiscoveryWeights,
    rolloutPercentage: number,
    targetedUserIds?: string[],
  ): Promise<void> {
    // Validate weights sum to 100
    const sum =
      weights.proximity + weights.activity + weights.intentSimilarity + weights.reviewScore;
    if (Math.abs(sum - 100) > 0.01) {
      throw new Error('Weights must sum to 100');
    }

    const config: FeatureFlagConfig = {
      name: 'discovery_weights',
      value: weights,
      rolloutPercentage,
      targetedUserIds,
      updatedAt: new Date(),
    };

    // AC1: Store in remote config
    const configKey = `${this.CACHE_KEY_PREFIX}config:discovery_weights`;
    await redisService.set(configKey, JSON.stringify(config));

    // AC2: Trigger cache bust for affected users
    await this.bustDiscoveryWeightsCache();
  }

  async rollbackDiscoveryWeights(): Promise<void> {
    // AC4: One-click rollback to default weights
    const configKey = `${this.CACHE_KEY_PREFIX}config:discovery_weights`;
    await redisService.del(configKey);

    // Bust cache immediately
    await this.bustDiscoveryWeightsCache();
  }

  private async bustDiscoveryWeightsCache(): Promise<void> {
    // AC2: Cache-bust push for immediate propagation
    // In production, this would trigger a pub/sub event to all servers
    // For now, we'll clear local cache pattern
    const pattern = `${this.CACHE_KEY_PREFIX}discovery_weights:*`;
    const keys = await redisService.keys(pattern);

    if (keys.length > 0) {
      await redisService.del(...keys);
    }
  }

  async trackExposure(
    userId: UserId,
    weights: DiscoveryWeights,
    scrollDepth: number,
    followedUserIds: string[],
  ): Promise<void> {
    // AC3: Analytics capture exposure group, scroll depth, and follow actions
    const analyticsData = {
      userId,
      featureFlag: 'discovery_weights',
      variant: this.getVariantName(weights),
      weights,
      scrollDepth,
      followCount: followedUserIds.length,
      followedUserIds,
      timestamp: new Date(),
    };

    // Store in analytics events
    const analyticsKey = `analytics:discovery_weights:${userId}:${Date.now()}`;
    await redisService.set(analyticsKey, JSON.stringify(analyticsData), 86400 * 7); // Keep for 7 days
  }

  private getVariantName(weights: DiscoveryWeights): string {
    // Identify variant based on weights
    if (this.weightsEqual(weights, this.DEFAULT_DISCOVERY_WEIGHTS)) {
      return 'control';
    }

    // Name variants based on their primary weight
    if (weights.proximity > 60) return 'proximity_heavy';
    if (weights.activity > 25) return 'activity_heavy';
    if (weights.intentSimilarity > 10) return 'intent_heavy';
    if (weights.reviewScore > 5) return 'review_heavy';

    return 'experimental';
  }

  private weightsEqual(a: DiscoveryWeights, b: DiscoveryWeights): boolean {
    return (
      Math.abs(a.proximity - b.proximity) < 0.01 &&
      Math.abs(a.activity - b.activity) < 0.01 &&
      Math.abs(a.intentSimilarity - b.intentSimilarity) < 0.01 &&
      Math.abs(a.reviewScore - b.reviewScore) < 0.01
    );
  }

  async getActiveExperiments(): Promise<{
    discoveryWeights?: {
      config: FeatureFlagConfig;
      currentUsers: number;
    };
  }> {
    const configKey = `${this.CACHE_KEY_PREFIX}config:discovery_weights`;
    const configStr = await redisService.get(configKey);

    if (!configStr) {
      return {};
    }

    const config: FeatureFlagConfig = JSON.parse(configStr);

    // Count users in experiment
    const pattern = `analytics:discovery_weights:*`;
    const keys = await redisService.keys(pattern);
    const uniqueUsers = new Set(keys.map((key) => key.split(':')[2])).size;

    return {
      discoveryWeights: {
        config,
        currentUsers: uniqueUsers,
      },
    };
  }
}
