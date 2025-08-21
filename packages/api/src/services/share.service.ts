import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import type { SharePlatform, ShareType } from '../db/types';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface ShareData {
  userId: UserId;
  platform: SharePlatform;
  shareType: ShareType;
  metadata?: Record<string, any>;
}

export interface ShareResult {
  shareId: string;
  linkId: string;
  profileUrl: string;
  webFallbackUrl: string;
}

export interface ShareStats {
  totalShares: number;
  sharesByPlatform: Record<string, number>;
  recentShares: Array<{
    platform: SharePlatform;
    shareType: ShareType;
    sharedAt: Date;
  }>;
}

export class ShareService {
  private readonly BASE_URL = process.env.BASE_URL || 'https://pepper.app';
  private readonly DEEP_LINK_PREFIX = 'pepper://';

  async createShareEvent(data: ShareData, trx: KyselyDatabase = db): Promise<ShareResult> {
    // Get user details
    const user = await trx
      .selectFrom('users')
      .select(['username', 'referral_code'])
      .where('id', '=', data.userId)
      .executeTakeFirstOrThrow();

    // Create share event
    const shareEvent = await trx
      .insertInto('share_events')
      .values({
        user_id: data.userId,
        platform: data.platform,
        share_type: data.shareType,
        metadata: data.metadata || {},
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Generate URLs based on share type
    let profileUrl = '';
    let webFallbackUrl = '';

    switch (data.shareType) {
      case 'profile':
        profileUrl = `${this.DEEP_LINK_PREFIX}user/${user.username}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        webFallbackUrl = `${this.BASE_URL}/user/${user.username}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        break;
      case 'qr_code':
        profileUrl = `${this.DEEP_LINK_PREFIX}user/${user.username}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        webFallbackUrl = `${this.BASE_URL}/qr/${user.username}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        break;
      case 'deep_link':
        profileUrl = `${this.DEEP_LINK_PREFIX}profile/${data.userId}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        webFallbackUrl = `${this.BASE_URL}/p/${data.userId}?ref=${user.referral_code}&s=${shareEvent.link_id}`;
        break;
    }

    return {
      shareId: shareEvent.id,
      linkId: shareEvent.link_id,
      profileUrl,
      webFallbackUrl,
    };
  }

  async getShareContent(
    userId: UserId,
    platform: SharePlatform,
    trx: KyselyDatabase = db,
  ): Promise<{
    title: string;
    description: string;
    hashtags: string[];
    imageUrl?: string;
    sticker?: Record<string, any>;
  }> {
    // Get user profile details
    const profile = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.username',
        'users.dating_type',
        'profiles.bio',
        'profiles.photo_urls',
        'users.referral_code',
      ])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!profile) {
      throw new Error('Profile not found');
    }

    // Platform-specific content
    const baseHashtag = '#PepperApp';
    const content = {
      title: `@${profile.username} on Pepper`,
      description: profile.bio || `I'm a ${profile.dating_type} on Pepper Dating`,
      hashtags: [baseHashtag],
      imageUrl: profile.photo_urls?.[0],
      sticker: undefined as Record<string, any> | undefined,
    };

    switch (platform) {
      case 'instagram_story':
        // AC2: Instagram Stories share passes sticker with QR and brand watermark
        content.sticker = {
          type: 'profile_qr',
          username: profile.username,
          watermark: 'pepper_logo',
          position: 'bottom_center',
        };
        content.hashtags.push('#DatingApp', '#FindLove');
        break;

      case 'tiktok':
        // AC3: TikTok share opens caption pre-filled with #PepperApp hashtag
        content.description = `Check out my Pepper profile! ${baseHashtag} #Dating #${profile.dating_type}`;
        content.hashtags.push('#Dating', '#DatingAdvice', '#Single');
        break;

      case 'twitter':
        content.description = `Just joined @PepperDating as a ${profile.dating_type}! Find me: ${profile.username} 🌶️`;
        content.hashtags.push('#Dating', '#NewApp');
        break;

      case 'whatsapp':
        content.title = `Hey! Check out my Pepper profile`;
        content.description = `I'm @${profile.username} on Pepper Dating. Join using my code: ${profile.referral_code}`;
        break;

      case 'facebook':
        content.title = `${profile.username} is on Pepper Dating`;
        content.description =
          profile.bio || `Discover genuine connections as a ${profile.dating_type}`;
        content.hashtags.push('#Dating', '#SingleLife');
        break;

      case 'snapchat':
        content.sticker = {
          type: 'profile_link',
          username: profile.username,
          dating_type: profile.dating_type,
        };
        content.hashtags.push('#PepperDating');
        break;

      case 'linkedin':
        content.title = `Professional networking meets dating on Pepper`;
        content.description = `Connect authentically as a ${profile.dating_type} professional`;
        content.hashtags.push('#ProfessionalDating', '#Networking');
        break;

      case 'sms':
        content.title = 'Check out Pepper Dating!';
        content.description = `Download Pepper and find me @${profile.username}. Use code ${profile.referral_code} for bonus peppers!`;
        content.hashtags = []; // No hashtags in SMS
        break;

      case 'email':
        content.title = `${profile.username} invited you to Pepper Dating`;
        content.description = `Join me on Pepper, the dating app that rewards genuine connections. Use my referral code ${profile.referral_code} when you sign up!`;
        content.hashtags = [];
        break;
    }

    return content;
  }

  async getUserShareStats(userId: UserId, trx: KyselyDatabase = db): Promise<ShareStats> {
    // Get total shares
    const totalResult = await trx
      .selectFrom('share_events')
      .select(sql<number>`count(*)`.as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirst();

    // Get shares by platform
    const platformStats = await trx
      .selectFrom('share_events')
      .select(['platform', sql<number>`count(*)`.as('count')])
      .where('user_id', '=', userId)
      .groupBy('platform')
      .execute();

    // Get recent shares (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentShares = await trx
      .selectFrom('share_events')
      .select(['platform', 'share_type', 'created_at'])
      .where('user_id', '=', userId)
      .where('created_at', '>=', thirtyDaysAgo)
      .orderBy('created_at', 'desc')
      .limit(10)
      .execute();

    const sharesByPlatform: Record<string, number> = {};
    platformStats.forEach((stat) => {
      sharesByPlatform[stat.platform] = Number(stat.count);
    });

    return {
      totalShares: Number(totalResult?.total || 0),
      sharesByPlatform,
      recentShares: recentShares.map((share) => ({
        platform: share.platform,
        shareType: share.share_type,
        sharedAt: share.created_at,
      })),
    };
  }

  async trackShareConversion(
    linkId: string,
    _deviceId?: string,
    trx: KyselyDatabase = db,
  ): Promise<{ referralCode?: string; referrerId?: UserId }> {
    // Find the share event
    const shareEvent = await trx
      .selectFrom('share_events')
      .innerJoin('users', 'share_events.user_id', 'users.id')
      .select(['users.id', 'users.referral_code', 'share_events.id as share_id'])
      .where('share_events.link_id', '=', linkId)
      .executeTakeFirst();

    if (!shareEvent) {
      return {};
    }

    // Update share event metadata to track conversion
    await trx
      .updateTable('share_events')
      .set({
        metadata: sql`metadata || jsonb_build_object('conversions', COALESCE(metadata->>'conversions', '0')::int + 1, 'last_conversion_at', NOW())`,
      })
      .where('id', '=', shareEvent.share_id)
      .execute();

    return {
      referralCode: shareEvent.referral_code,
      referrerId: shareEvent.id as UserId,
    };
  }
}
