import { db } from '../db';
import type { UpdateProfileRequest } from '@pepper/api-types';
import { MAX_PHOTOS, DATING_TYPE_CONFIGS } from '@pepper/shared';
import type { UserId } from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import { BadgeShowcaseService } from './badge-showcase.service';
import { ProfileCompletenessService } from './profile-completeness.service';
import { cacheService } from './cache.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export class ProfileService {
  private badgeShowcaseService = new BadgeShowcaseService();
  private profileCompletenessService = new ProfileCompletenessService();

  async getProfile(userId: UserId, trx: KyselyDatabase = db) {
    // Check cache first (only if not in a transaction)
    if (trx === db) {
      const cached = await cacheService.getUserProfile(userId);
      if (cached) {
        return cached;
      }
    }

    const user = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.id',
        'users.username',
        'users.dating_type',
        'users.profile_completeness',
        'users.pepper_balance',
        'users.is_verified',
        'profiles.bio',
        'profiles.photo_urls',
        'profiles.interests',
        'profiles.location_lat',
        'profiles.location_lng',
        'profiles.location_accuracy',
        'profiles.location_updated_at',
      ])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new Error('User not found');
    }

    // US-004: Include dating type display information
    const datingTypeDisplay = DATING_TYPE_CONFIGS[user.dating_type];

    // US-005: Get badge showcase
    const badgeShowcase = await this.badgeShowcaseService.getUserBadgeShowcase(
      user.id as UserId,
      trx,
    );

    const result = {
      userId: user.id as UserId,
      username: user.username,
      datingType: user.dating_type,
      datingTypeDisplay, // AC1: Badge info for profile header
      profileCompleteness: user.profile_completeness,
      pepperBalance: user.pepper_balance,
      isVerified: user.is_verified,
      bio: user.bio || undefined,
      photoUrls: user.photo_urls || [],
      interests: user.interests || [],
      location:
        user.location_lat && user.location_lng
          ? {
              latitude: user.location_lat,
              longitude: user.location_lng,
              accuracy: user.location_accuracy || 0,
              lastUpdated: user.location_updated_at || new Date(),
            }
          : undefined,
      badgeShowcase, // US-005: AC1 - Display up to 5 newest badges
    };

    // Cache the result (only if not in a transaction)
    if (trx === db) {
      await cacheService.setUserProfile(userId, result);
    }

    return result;
  }

  async updateProfile(userId: string, data: UpdateProfileRequest) {
    const updates: any = {};

    if (data.bio !== undefined) {
      updates.bio = data.bio;
    }

    if (data.interests !== undefined) {
      updates.interests = data.interests;
    }

    if (data.photoUrls !== undefined) {
      updates.photo_urls = data.photoUrls;
    }

    if (data.location !== undefined) {
      updates.location_lat = data.location.latitude;
      updates.location_lng = data.location.longitude;
      updates.location_accuracy = data.location.accuracy || 50;
      updates.location_updated_at = new Date();
    }

    await db.updateTable('profiles').set(updates).where('user_id', '=', userId).execute();

    // Invalidate profile cache
    await cacheService.invalidateUserProfile(userId as UserId);

    // Update profile completeness using the new service (US-006 AC1: Real-time updates)
    const completenessDetails = await this.profileCompletenessService.updateProfileCompleteness(
      userId as UserId,
    );
    const newCompleteness = completenessDetails.percentage;

    // Check if referral should be completed (50%+ profile completion)
    if (newCompleteness >= 50) {
      // Import dynamically to avoid circular dependency
      const { ReferralService } = await import('./referral.service');
      const referralService = new ReferralService();
      await referralService.completeReferral(userId as UserId).catch((err) => {
        console.error('Failed to complete referral:', err);
      });
    }

    return newCompleteness;
  }

  async calculateProfileCompleteness(userId: string): Promise<number> {
    const profile = await db
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select(['users.dating_type', 'profiles.bio', 'profiles.photo_urls', 'profiles.interests'])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!profile) return 0;

    let completeness = 20; // Base for having an account

    // Dating type quiz completed: +20%
    if (profile.dating_type !== 'Undeclared') {
      completeness += 20;
    }

    // Has bio: +15%
    if (profile.bio && profile.bio.length > 0) {
      completeness += 15;
    }

    // Has photos: +25% (scaled by number of photos)
    if (profile.photo_urls && profile.photo_urls.length > 0) {
      const photoScore = Math.min(profile.photo_urls.length / 3, 1) * 25;
      completeness += Math.round(photoScore);
    }

    // Has interests: +20%
    if (profile.interests && profile.interests.length >= 3) {
      completeness += 20;
    }

    return Math.min(completeness, 100);
  }

  async addPhoto(userId: string, photoUrl: string): Promise<string[]> {
    const profile = await db
      .selectFrom('profiles')
      .select('photo_urls')
      .where('user_id', '=', userId)
      .executeTakeFirst();

    const currentPhotos = profile?.photo_urls || [];

    if (currentPhotos.length >= MAX_PHOTOS) {
      throw new Error(`Maximum ${MAX_PHOTOS} photos allowed`);
    }

    const newPhotos = [...currentPhotos, photoUrl];

    await db
      .updateTable('profiles')
      .set({ photo_urls: newPhotos })
      .where('user_id', '=', userId)
      .execute();

    // Update profile completeness
    await this.calculateProfileCompleteness(userId);

    return newPhotos;
  }

  async removePhoto(userId: string, photoUrl: string): Promise<string[]> {
    const profile = await db
      .selectFrom('profiles')
      .select('photo_urls')
      .where('user_id', '=', userId)
      .executeTakeFirst();

    const currentPhotos = profile?.photo_urls || [];
    const newPhotos = currentPhotos.filter((url) => url !== photoUrl);

    await db
      .updateTable('profiles')
      .set({ photo_urls: newPhotos })
      .where('user_id', '=', userId)
      .execute();

    // Update profile completeness
    await this.calculateProfileCompleteness(userId);

    return newPhotos;
  }
}
