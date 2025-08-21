import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import jwt from 'jsonwebtoken';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface PepperPlusFeature {
  feature: string;
  description: string;
  requiresPepperPlus: boolean;
  freeLimit?: number;
  pepperPlusLimit?: number;
}

export interface FeatureCheckResult {
  hasAccess: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number;
  upgradeRequired?: boolean;
}

export class FeatureGatingService {
  private readonly JWT_SECRET = process.env.JWT_SECRET || 'pepper-secret';

  // Define all Pepper+ features and their limits
  private readonly FEATURES: Record<string, PepperPlusFeature> = {
    // US-028 AC1: Advanced discovery filters only for Pepper+
    ADVANCED_FILTERS: {
      feature: 'advanced_filters',
      description: 'Advanced discovery filters (verified only, specific badges)',
      requiresPepperPlus: true,
    },

    // US-028 AC2: Non-Pepper+ see 4 photos max
    PHOTO_SLOTS: {
      feature: 'photo_slots',
      description: 'Additional photo slots',
      requiresPepperPlus: false,
      freeLimit: 6,
      pepperPlusLimit: 9,
    },

    // US-028 AC3: Who Liked tab limited to 3
    WHO_LIKED_VISIBILITY: {
      feature: 'who_liked_visibility',
      description: 'See who liked you',
      requiresPepperPlus: false,
      freeLimit: 3,
      pepperPlusLimit: -1, // Unlimited
    },

    // US-028 AC4: 2 Super Likes per month free, unlimited with Pepper+
    SUPER_LIKES: {
      feature: 'super_likes',
      description: 'Super likes per month',
      requiresPepperPlus: false,
      freeLimit: 2,
      pepperPlusLimit: -1, // Unlimited
    },

    // US-006 AC2: Video Bio 15sec non-Pepper+, 60sec Pepper+
    VIDEO_BIO_LENGTH: {
      feature: 'video_bio_length',
      description: 'Video bio length in seconds',
      requiresPepperPlus: false,
      freeLimit: 15,
      pepperPlusLimit: 60,
    },

    // Additional premium features
    READ_RECEIPTS: {
      feature: 'read_receipts',
      description: 'See when messages are read',
      requiresPepperPlus: true,
    },

    INCOGNITO_MODE: {
      feature: 'incognito_mode',
      description: 'Browse profiles without being seen',
      requiresPepperPlus: true,
    },

    UNDO_PASS: {
      feature: 'undo_pass',
      description: 'Undo last pass',
      requiresPepperPlus: true,
    },

    BOOST_PROFILE: {
      feature: 'boost_profile',
      description: 'Boost profile visibility',
      requiresPepperPlus: false,
      freeLimit: 1, // 1 free boost per month
      pepperPlusLimit: 5, // 5 boosts per month
    },

    TRAVEL_MODE: {
      feature: 'travel_mode',
      description: 'Change location to another city',
      requiresPepperPlus: true,
    },
  };

  async checkFeatureAccess(
    userId: UserId,
    feature: string,
    trx: KyselyDatabase = db,
  ): Promise<FeatureCheckResult> {
    const featureConfig = this.FEATURES[feature];

    if (!featureConfig) {
      return {
        hasAccess: false,
        reason: 'Unknown feature',
      };
    }

    // Check if user has active Pepper+ subscription
    const hasActivePepperPlus = await this.hasActivePepperPlus(userId, trx);

    // If feature requires Pepper+ and user doesn't have it
    if (featureConfig.requiresPepperPlus && !hasActivePepperPlus) {
      return {
        hasAccess: false,
        reason: `${featureConfig.description} requires Pepper+ subscription`,
        upgradeRequired: true,
      };
    }

    // If feature has usage limits
    if (featureConfig.freeLimit !== undefined) {
      const currentUsage = await this.getFeatureUsage(userId, feature, trx);
      const limit = hasActivePepperPlus
        ? featureConfig.pepperPlusLimit === -1
          ? Infinity
          : featureConfig.pepperPlusLimit!
        : featureConfig.freeLimit;

      const hasAccess = currentUsage < limit;

      return {
        hasAccess,
        reason: hasAccess ? undefined : `You've reached your ${feature} limit`,
        currentUsage,
        limit: limit === Infinity ? -1 : limit,
        upgradeRequired: !hasAccess && !hasActivePepperPlus,
      };
    }

    // Feature has no limits, access granted
    return { hasAccess: true };
  }

  async hasActivePepperPlus(userId: UserId, trx: KyselyDatabase = db): Promise<boolean> {
    const subscription = await trx
      .selectFrom('pepper_plus_subscriptions')
      .select(['id', 'status', 'end_date'])
      .where('user_id', '=', userId)
      .where('status', 'in', ['active', 'trial'])
      .where('end_date', '>', new Date())
      .executeTakeFirst();

    return !!subscription;
  }

  async getFeatureUsage(
    userId: UserId,
    feature: string,
    trx: KyselyDatabase = db,
  ): Promise<number> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    switch (feature) {
      case 'PHOTO_SLOTS':
        const photoCount = await trx
          .selectFrom('user_photos')
          .select(trx.fn.count('id').as('count'))
          .where('user_id', '=', userId)
          .where('status', '=', 'active')
          .executeTakeFirst();
        return Number(photoCount?.count || 0);

      case 'WHO_LIKED_VISIBILITY':
        // Count how many likes the user has viewed this session
        const viewedLikes = await trx
          .selectFrom('profile_views')
          .select(trx.fn.count('id').as('count'))
          .where('viewer_id', '=', userId)
          .where('view_context', '=', 'who_liked')
          .where('created_at', '>=', new Date(Date.now() - 24 * 60 * 60 * 1000)) // Last 24 hours
          .executeTakeFirst();
        return Number(viewedLikes?.count || 0);

      case 'SUPER_LIKES':
        const superLikes = await trx
          .selectFrom('follows')
          .select(trx.fn.count('id').as('count'))
          .where('follower_id', '=', userId)
          .where('is_super_like', '=', true)
          .where('created_at', '>=', monthStart)
          .executeTakeFirst();
        return Number(superLikes?.count || 0);

      case 'BOOST_PROFILE':
        const boosts = await trx
          .selectFrom('profile_boosts')
          .select(trx.fn.count('id').as('count'))
          .where('user_id', '=', userId)
          .where('created_at', '>=', monthStart)
          .executeTakeFirst();
        return Number(boosts?.count || 0);

      default:
        return 0;
    }
  }

  async incrementFeatureUsage(
    userId: UserId,
    feature: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Record feature usage for analytics
    await trx
      .insertInto('feature_usage')
      .values({
        user_id: userId,
        feature,
        used_at: new Date(),
      })
      .execute();
  }

  async getPepperPlusFeatures(): Promise<PepperPlusFeature[]> {
    return Object.values(this.FEATURES);
  }

  async getUserFeatureLimits(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<Record<string, FeatureCheckResult>> {
    const limits: Record<string, FeatureCheckResult> = {};

    for (const [key, feature] of Object.entries(this.FEATURES)) {
      limits[key] = await this.checkFeatureAccess(userId, key, trx);
    }

    return limits;
  }

  // Generate JWT with pepper_plus claim
  async generatePepperPlusJWT(userId: UserId, hasPepperPlus: boolean): Promise<string> {
    const payload = {
      sub: userId,
      pepper_plus: hasPepperPlus,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60, // 30 days
    };

    return jwt.sign(payload, this.JWT_SECRET);
  }

  // Verify JWT has valid pepper_plus claim
  verifyPepperPlusClaim(token: string): { isValid: boolean; hasPepperPlus: boolean } {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET) as any;
      return {
        isValid: true,
        hasPepperPlus: decoded.pepper_plus === true,
      };
    } catch {
      return {
        isValid: false,
        hasPepperPlus: false,
      };
    }
  }

  // Check if a specific UI element should be shown
  async shouldShowPepperPlusUpsell(
    userId: UserId,
    context: string,
    trx: KyselyDatabase = db,
  ): Promise<boolean> {
    const hasActivePepperPlus = await this.hasActivePepperPlus(userId, trx);
    if (hasActivePepperPlus) return false;

    // Define contexts where we show upsell
    const upsellContexts = [
      'photo_upload_limit',
      'who_liked_blur',
      'super_like_limit',
      'advanced_filters_locked',
      'video_bio_length',
      'read_receipts',
      'boost_limit',
    ];

    return upsellContexts.includes(context);
  }
}
