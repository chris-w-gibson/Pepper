import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, BadgeId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface BadgeDetails {
  id: BadgeId;
  name: string;
  description: string;
  iconUrl?: string;
  criteriaType: string;
  criteriaThreshold: number;
}

export interface UserBadgeDetails {
  badgeId: BadgeId;
  badge: BadgeDetails;
  awardedAt: Date;
}

export class BadgeService {
  async evaluateAndAwardBadges(userId: UserId, trx: KyselyDatabase = db): Promise<BadgeId[]> {
    const awardedBadges: BadgeId[] = [];

    // Get all badges with their criteria
    const badges = await trx
      .selectFrom('badges')
      .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
      .selectAll('badges')
      .select([
        'review_badges.min_reviews',
        'review_badges.min_average_rating',
        'review_badges.review_type',
      ])
      .execute();

    // Get user's current badges
    const currentBadges = await trx
      .selectFrom('user_badges')
      .select('badge_id')
      .where('user_id', '=', userId)
      .where('revoked_at', 'is', null)
      .execute();

    const currentBadgeIds = new Set(currentBadges.map((b) => b.badge_id));

    // Check each badge criteria
    for (const badge of badges) {
      if (currentBadgeIds.has(badge.id)) {
        continue; // Already has this badge
      }

      let shouldAward = false;

      switch (badge.criteria_type) {
        case 'review_rating':
          shouldAward = await this.checkReviewRatingCriteria(
            userId,
            badge.min_reviews || 1,
            badge.min_average_rating || badge.criteria_threshold,
            badge.review_type,
            trx,
          );
          break;

        case 'review_count':
          shouldAward = await this.checkReviewCountCriteria(
            userId,
            badge.criteria_threshold,
            badge.review_type,
            trx,
          );
          break;

        case 'streak_days':
          shouldAward = await this.checkStreakCriteria(userId, badge.criteria_threshold, trx);
          break;

        case 'profile_complete':
          shouldAward = await this.checkProfileCompleteness(userId, badge.criteria_threshold, trx);
          break;
      }

      if (shouldAward) {
        await this.awardBadge(userId, badge.id as BadgeId, trx);
        awardedBadges.push(badge.id as BadgeId);
      }
    }

    return awardedBadges;
  }

  private async checkReviewRatingCriteria(
    userId: UserId,
    minReviews: number,
    minAvgRating: number,
    reviewType: string | null,
    trx: KyselyDatabase,
  ): Promise<boolean> {
    let query = trx
      .selectFrom('reviews')
      .select([sql<number>`avg(rating)`.as('avg_rating'), sql<number>`count(*)`.as('count')])
      .where('reviewed_user_id', '=', userId)
      .where('status', '=', 'active');

    if (reviewType === 'verified_only') {
      query = query.where('is_verified_interaction', '=', true);
    }

    const stats = await query.executeTakeFirst();

    return stats !== undefined && stats.count >= minReviews && stats.avg_rating >= minAvgRating;
  }

  private async checkReviewCountCriteria(
    userId: UserId,
    minCount: number,
    reviewType: string | null,
    trx: KyselyDatabase,
  ): Promise<boolean> {
    let query = trx
      .selectFrom('reviews')
      .select(sql<number>`count(*)`.as('count'))
      .where('reviewed_user_id', '=', userId)
      .where('status', '=', 'active');

    if (reviewType === 'verified_only') {
      query = query.where('is_verified_interaction', '=', true);
    }

    const result = await query.executeTakeFirst();

    return result !== undefined && result.count >= minCount;
  }

  private async checkStreakCriteria(
    userId: UserId,
    minStreakDays: number,
    trx: KyselyDatabase,
  ): Promise<boolean> {
    const maxStreak = await trx
      .selectFrom('matches')
      .select(sql<number>`max(streak_count)`.as('max_streak'))
      .where((eb) => eb.or([eb('user_a_id', '=', userId), eb('user_b_id', '=', userId)]))
      .executeTakeFirst();

    return maxStreak !== undefined && maxStreak.max_streak >= minStreakDays;
  }

  private async checkProfileCompleteness(
    userId: UserId,
    minCompleteness: number,
    trx: KyselyDatabase,
  ): Promise<boolean> {
    const user = await trx
      .selectFrom('users')
      .select('profile_completeness')
      .where('id', '=', userId)
      .executeTakeFirst();

    return user !== undefined && user.profile_completeness >= minCompleteness;
  }

  private async awardBadge(userId: UserId, badgeId: BadgeId, trx: KyselyDatabase): Promise<void> {
    await trx
      .insertInto('user_badges')
      .values({
        user_id: userId,
        badge_id: badgeId,
      })
      .onConflict((oc) => oc.columns(['user_id', 'badge_id']).doUpdateSet({ revoked_at: null }))
      .execute();
  }

  async revokeBadge(userId: UserId, badgeId: BadgeId, trx: KyselyDatabase = db): Promise<void> {
    await trx
      .updateTable('user_badges')
      .set({ revoked_at: new Date() })
      .where('user_id', '=', userId)
      .where('badge_id', '=', badgeId)
      .where('revoked_at', 'is', null)
      .execute();
  }

  async getUserBadges(userId: UserId, trx: KyselyDatabase = db): Promise<UserBadgeDetails[]> {
    const badges = await trx
      .selectFrom('user_badges')
      .innerJoin('badges', 'user_badges.badge_id', 'badges.id')
      .select([
        'badges.id',
        'badges.name',
        'badges.description',
        'badges.icon_url',
        'badges.criteria_type',
        'badges.criteria_threshold',
        'user_badges.awarded_at',
      ])
      .where('user_badges.user_id', '=', userId)
      .where('user_badges.revoked_at', 'is', null)
      .orderBy('user_badges.awarded_at', 'desc')
      .execute();

    return badges.map((b) => ({
      badgeId: b.id as BadgeId,
      badge: {
        id: b.id as BadgeId,
        name: b.name,
        description: b.description,
        iconUrl: b.icon_url || undefined,
        criteriaType: b.criteria_type,
        criteriaThreshold: b.criteria_threshold,
      },
      awardedAt: b.awarded_at,
    }));
  }

  async getAllBadges(trx: KyselyDatabase = db): Promise<BadgeDetails[]> {
    const badges = await trx.selectFrom('badges').selectAll().execute();

    return badges.map((b) => ({
      id: b.id as BadgeId,
      name: b.name,
      description: b.description,
      iconUrl: b.icon_url || undefined,
      criteriaType: b.criteria_type,
      criteriaThreshold: b.criteria_threshold,
    }));
  }

  async checkAndRevokeBadges(userId: UserId, trx: KyselyDatabase = db): Promise<BadgeId[]> {
    const revokedBadges: BadgeId[] = [];

    // Get user's current badges
    const currentBadges = await this.getUserBadges(userId, trx);

    // Re-check criteria for each badge
    for (const userBadge of currentBadges) {
      const badge = await trx
        .selectFrom('badges')
        .leftJoin('review_badges', 'badges.id', 'review_badges.badge_id')
        .selectAll('badges')
        .select([
          'review_badges.min_reviews',
          'review_badges.min_average_rating',
          'review_badges.review_type',
        ])
        .where('badges.id', '=', userBadge.badgeId)
        .executeTakeFirst();

      if (!badge) continue;

      let stillQualifies = true;

      switch (badge.criteria_type) {
        case 'review_rating':
          stillQualifies = await this.checkReviewRatingCriteria(
            userId,
            badge.min_reviews || 1,
            badge.min_average_rating || badge.criteria_threshold,
            badge.review_type,
            trx,
          );
          break;

        case 'review_count':
          stillQualifies = await this.checkReviewCountCriteria(
            userId,
            badge.criteria_threshold,
            badge.review_type,
            trx,
          );
          break;
      }

      if (!stillQualifies) {
        await this.revokeBadge(userId, userBadge.badgeId, trx);
        revokedBadges.push(userBadge.badgeId);
      }
    }

    return revokedBadges;
  }

  async checkAndRevokeOnNegativeTrend(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<BadgeId[]> {
    const revokedBadges: BadgeId[] = [];

    // Get user's current badges
    const currentBadges = await this.getUserBadges(userId, trx);

    // Get rolling 20 latest reviews
    const recentReviews = await trx
      .selectFrom('reviews')
      .select(['rating', 'created_at'])
      .where('reviewed_user_id', '=', userId)
      .where('status', '=', 'active')
      .orderBy('created_at', 'desc')
      .limit(20)
      .execute();

    if (recentReviews.length < 5) {
      return revokedBadges; // Need at least 5 reviews to analyze trend
    }

    // Count low ratings (1-2 stars)
    const lowRatings = recentReviews.filter((r) => r.rating <= 2).length;
    const veryLowRatings = recentReviews.filter((r) => r.rating === 1).length;

    // Revoke specific badges based on negative trends
    for (const userBadge of currentBadges) {
      const badge = await trx
        .selectFrom('badges')
        .select(['name', 'criteria_type'])
        .where('id', '=', userBadge.badgeId)
        .executeTakeFirst();

      if (!badge) continue;

      let shouldRevoke = false;

      // Badge-specific revocation rules based on negative trends
      switch (badge.name) {
        case 'Respectful Responder':
          // Revoke if ≥5 1-star reviews in rolling 20
          shouldRevoke = veryLowRatings >= 5;
          break;

        case 'Great Conversationalist':
          // Revoke if ≥7 low ratings (1-2 stars) in rolling 20
          shouldRevoke = lowRatings >= 7;
          break;

        case 'Reliable Dater':
          // Revoke if ≥6 low ratings in rolling 20
          shouldRevoke = lowRatings >= 6;
          break;

        case 'Positive Vibe':
          // Revoke if average of recent 10 reviews < 3.0
          if (recentReviews.length >= 10) {
            const recent10 = recentReviews.slice(0, 10);
            const avgRating = recent10.reduce((sum, r) => sum + r.rating, 0) / recent10.length;
            shouldRevoke = avgRating < 3.0;
          }
          break;

        default:
          // For review-based badges, apply general negative trend logic
          if (badge.criteria_type === 'review_rating') {
            // Revoke if >60% of recent reviews are low ratings
            const lowRatingPercentage = lowRatings / recentReviews.length;
            shouldRevoke = lowRatingPercentage > 0.6;
          }
          break;
      }

      if (shouldRevoke) {
        await this.revokeBadge(userId, userBadge.badgeId, trx);
        revokedBadges.push(userBadge.badgeId);
      }
    }

    return revokedBadges;
  }

  async checkBadgeReEligibility(userId: UserId, trx: KyselyDatabase = db): Promise<BadgeId[]> {
    const reEligibleBadges: BadgeId[] = [];

    // Get badges that were revoked at least 30 days ago
    const revokedBadges = await trx
      .selectFrom('user_badges')
      .innerJoin('badges', 'user_badges.badge_id', 'badges.id')
      .select([
        'user_badges.badge_id',
        'user_badges.revoked_at',
        'badges.name',
        'badges.criteria_type',
      ])
      .where('user_badges.user_id', '=', userId)
      .where('user_badges.revoked_at', 'is not', null)
      .where('user_badges.revoked_at', '<=', sql`CURRENT_TIMESTAMP - INTERVAL '30 days'`)
      .execute();

    for (const revokedBadge of revokedBadges) {
      // Check if user has maintained good performance for 30 days
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const recentReviews = await trx
        .selectFrom('reviews')
        .select(['rating', 'created_at'])
        .where('reviewed_user_id', '=', userId)
        .where('status', '=', 'active')
        .where('created_at', '>=', thirtyDaysAgo)
        .orderBy('created_at', 'desc')
        .execute();

      if (recentReviews.length < 5) {
        continue; // Need at least 5 reviews in the recovery period
      }

      // Check if performance has recovered
      const lowRatings = recentReviews.filter((r) => r.rating <= 2).length;
      const veryLowRatings = recentReviews.filter((r) => r.rating === 1).length;
      const avgRating = recentReviews.reduce((sum, r) => sum + r.rating, 0) / recentReviews.length;

      let hasRecovered = false;

      switch (revokedBadge.name) {
        case 'Respectful Responder':
          // Can re-earn if <2 1-star reviews in 30 days
          hasRecovered = veryLowRatings < 2;
          break;

        case 'Great Conversationalist':
        case 'Reliable Dater':
          // Can re-earn if <20% low ratings and avg > 3.5
          hasRecovered = lowRatings / recentReviews.length < 0.2 && avgRating > 3.5;
          break;

        case 'Positive Vibe':
          // Can re-earn if average rating > 4.0 for 30 days
          hasRecovered = avgRating > 4.0;
          break;

        default:
          // General recovery: <15% low ratings and avg > 3.5
          hasRecovered = lowRatings / recentReviews.length < 0.15 && avgRating > 3.5;
          break;
      }

      if (hasRecovered) {
        // Re-award the badge
        await trx
          .updateTable('user_badges')
          .set({
            revoked_at: null,
            awarded_at: new Date(), // Update awarded date to current
          })
          .where('user_id', '=', userId)
          .where('badge_id', '=', revokedBadge.badge_id)
          .execute();

        reEligibleBadges.push(revokedBadge.badge_id as BadgeId);
      }
    }

    return reEligibleBadges;
  }
}
