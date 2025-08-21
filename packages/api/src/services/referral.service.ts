import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import { PepperService } from './pepper.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface ReferralData {
  refereeId: UserId;
  referralCode: string;
  shareLinkId?: string;
  deviceFingerprint?: string;
  ipAddress?: string;
}

export interface ReferralResult {
  isValid: boolean;
  referrerId?: UserId;
  pepperBonusAwarded: boolean;
  error?: string;
}

export interface ReferralStats {
  totalReferrals: number;
  completedReferrals: number;
  peppersEarned: number;
  monthlyStats: {
    referralsThisMonth: number;
    peppersThisMonth: number;
    remainingThisMonth: number;
  };
}

export class ReferralService {
  private readonly REFERRAL_PEPPER_BONUS = 3; // AC2: Both users get 3 peppers
  private readonly MONTHLY_PEPPER_LIMIT = 30; // 10 referrals * 3 peppers = 30 max
  private pepperService: PepperService;

  constructor() {
    this.pepperService = new PepperService();
  }

  async processReferral(data: ReferralData, trx: KyselyDatabase = db): Promise<ReferralResult> {
    // Find referrer by referral code
    const referrer = await trx
      .selectFrom('users')
      .select(['id', 'username'])
      .where('referral_code', '=', data.referralCode)
      .executeTakeFirst();

    if (!referrer) {
      return {
        isValid: false,
        pepperBonusAwarded: false,
        error: 'Invalid referral code',
      };
    }

    // Check if this is a self-referral
    if (referrer.id === data.refereeId) {
      return {
        isValid: false,
        pepperBonusAwarded: false,
        error: 'Cannot refer yourself',
      };
    }

    // Check for existing referral between these users
    const existingReferral = await trx
      .selectFrom('referrals')
      .select('id')
      .where('referrer_id', '=', referrer.id)
      .where('referee_id', '=', data.refereeId)
      .executeTakeFirst();

    if (existingReferral) {
      return {
        isValid: false,
        pepperBonusAwarded: false,
        error: 'Referral already exists',
      };
    }

    // Check monthly limit for referrer
    const monthlyStats = await this.getMonthlyReferralStats(referrer.id as UserId, trx);
    if (monthlyStats.peppersThisMonth >= this.MONTHLY_PEPPER_LIMIT) {
      // Still create the referral but don't award peppers
      await this.createReferral(
        {
          ...data,
          referrerId: referrer.id as UserId,
          status: 'expired',
        },
        trx,
      );

      return {
        isValid: true,
        referrerId: referrer.id as UserId,
        pepperBonusAwarded: false,
        error: 'Monthly referral limit reached',
      };
    }

    // AC4: Fraud detection - Check for same device or suspicious IP clusters
    const fraudCheck = await this.checkForFraud(data, referrer.id as UserId, trx);
    if (fraudCheck.isFraudulent) {
      await this.createReferral(
        {
          ...data,
          referrerId: referrer.id as UserId,
          status: 'fraudulent',
        },
        trx,
      );

      return {
        isValid: false,
        pepperBonusAwarded: false,
        error: fraudCheck.reason,
      };
    }

    // Create pending referral
    await this.createReferral(
      {
        ...data,
        referrerId: referrer.id as UserId,
        status: 'pending',
      },
      trx,
    );

    // Update referee's referral info
    await trx
      .updateTable('users')
      .set({
        referred_by: referrer.id,
        referral_link_clicked_at: new Date(),
      })
      .where('id', '=', data.refereeId)
      .execute();

    return {
      isValid: true,
      referrerId: referrer.id as UserId,
      pepperBonusAwarded: false, // Will be awarded after onboarding completion
    };
  }

  async completeReferral(refereeId: UserId, trx: KyselyDatabase = db): Promise<boolean> {
    // Find pending referral for this referee
    const referral = await trx
      .selectFrom('referrals')
      .select(['id', 'referrer_id', 'pepper_bonus_awarded'])
      .where('referee_id', '=', refereeId)
      .where('status', '=', 'pending')
      .executeTakeFirst();

    if (!referral || referral.pepper_bonus_awarded) {
      return false;
    }

    // Check if referee has completed onboarding
    const referee = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select(['users.profile_completeness'])
      .where('users.id', '=', refereeId)
      .executeTakeFirst();

    if (!referee || referee.profile_completeness < 50) {
      return false; // Not ready yet
    }

    // AC2: Award 3 peppers to both users
    await this.pepperService.awardPeppers(
      referral.referrer_id as UserId,
      this.REFERRAL_PEPPER_BONUS,
      'referral_bonus',
      { refereeId },
      trx,
    );

    await this.pepperService.awardPeppers(
      refereeId,
      this.REFERRAL_PEPPER_BONUS,
      'referral_signup_bonus',
      { referrerId: referral.referrer_id },
      trx,
    );

    // Update referral status
    await trx
      .updateTable('referrals')
      .set({
        status: 'completed',
        pepper_bonus_awarded: true,
        referee_registered_at: new Date(),
        bonus_awarded_at: new Date(),
      })
      .where('id', '=', referral.id)
      .execute();

    // Update monthly stats
    await this.updateMonthlyStats(referral.referrer_id as UserId, trx);

    return true;
  }

  private async createReferral(
    data: ReferralData & { referrerId: UserId; status: 'pending' | 'expired' | 'fraudulent' },
    trx: KyselyDatabase = db,
  ): Promise<string> {
    const referral = await trx
      .insertInto('referrals')
      .values({
        referrer_id: data.referrerId,
        referee_id: data.refereeId,
        referral_code: data.referralCode,
        share_link_id: data.shareLinkId,
        status: data.status,
        device_fingerprint: data.deviceFingerprint,
        ip_address: data.ipAddress,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return referral.id;
  }

  private async checkForFraud(
    data: ReferralData,
    referrerId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{ isFraudulent: boolean; reason?: string }> {
    // AC4: Block referrals from same device
    if (data.deviceFingerprint) {
      const sameDevice = await trx
        .selectFrom('referrals')
        .select('id')
        .where('referrer_id', '=', referrerId)
        .where('device_fingerprint', '=', data.deviceFingerprint)
        .executeTakeFirst();

      if (sameDevice) {
        return { isFraudulent: true, reason: 'Multiple referrals from same device' };
      }
    }

    // AC4: Check suspicious IP clusters (>5 referrals from same IP in 24h)
    if (data.ipAddress) {
      const oneDayAgo = new Date();
      oneDayAgo.setDate(oneDayAgo.getDate() - 1);

      const ipCount = await trx
        .selectFrom('referrals')
        .select(sql<number>`count(*)`.as('count'))
        .where('ip_address', '=', data.ipAddress)
        .where('created_at', '>=', oneDayAgo)
        .executeTakeFirst();

      if (ipCount && Number(ipCount.count) > 5) {
        return { isFraudulent: true, reason: 'Suspicious IP activity' };
      }
    }

    return { isFraudulent: false };
  }

  private async getMonthlyReferralStats(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{
    referralsThisMonth: number;
    peppersThisMonth: number;
  }> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const stats = await trx
      .selectFrom('referral_monthly_stats')
      .select(['referral_count', 'peppers_earned'])
      .where('user_id', '=', userId)
      .where('month', '=', monthStart)
      .executeTakeFirst();

    return {
      referralsThisMonth: stats?.referral_count || 0,
      peppersThisMonth: stats?.peppers_earned || 0,
    };
  }

  private async updateMonthlyStats(userId: UserId, trx: KyselyDatabase = db): Promise<void> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    await trx
      .insertInto('referral_monthly_stats')
      .values({
        user_id: userId,
        month: monthStart,
        referral_count: 1,
        peppers_earned: this.REFERRAL_PEPPER_BONUS,
        last_referral_at: now,
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'month']).doUpdateSet({
          referral_count: sql`referral_monthly_stats.referral_count + 1`,
          peppers_earned: sql`referral_monthly_stats.peppers_earned + ${this.REFERRAL_PEPPER_BONUS}`,
          last_referral_at: now,
        }),
      )
      .execute();
  }

  async getUserReferralStats(userId: UserId, trx: KyselyDatabase = db): Promise<ReferralStats> {
    // Get total referrals
    const totalStats = await trx
      .selectFrom('referrals')
      .select([
        sql<number>`count(*)`.as('total'),
        sql<number>`count(case when status = 'completed' then 1 end)`.as('completed'),
      ])
      .where('referrer_id', '=', userId)
      .executeTakeFirst();

    // Get lifetime peppers earned from referrals
    const lifetimePeppers = await trx
      .selectFrom('pepper_transactions')
      .select(sql<number>`sum(amount)`.as('total'))
      .where('user_id', '=', userId)
      .where('category', '=', 'referral')
      .executeTakeFirst();

    // Get monthly stats
    const monthlyStats = await this.getMonthlyReferralStats(userId, trx);

    return {
      totalReferrals: Number(totalStats?.total || 0),
      completedReferrals: Number(totalStats?.completed || 0),
      peppersEarned: Number(lifetimePeppers?.total || 0),
      monthlyStats: {
        referralsThisMonth: monthlyStats.referralsThisMonth,
        peppersThisMonth: monthlyStats.peppersThisMonth,
        remainingThisMonth: Math.max(0, this.MONTHLY_PEPPER_LIMIT - monthlyStats.peppersThisMonth),
      },
    };
  }

  async generateReferralCode(userId: UserId, trx: KyselyDatabase = db): Promise<string> {
    const user = await trx
      .selectFrom('users')
      .select(['username'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    // Generate code: first 3 chars of username + 5 random chars
    const prefix = user.username.substring(0, 3).toLowerCase();
    const randomSuffix = Math.random().toString(36).substring(2, 7);
    const code = `${prefix}${randomSuffix}`;

    // Update user with the code
    await trx.updateTable('users').set({ referral_code: code }).where('id', '=', userId).execute();

    return code;
  }
}
