import { describe, expect, test, beforeEach, afterEach } from 'vitest';
import { BadgeService } from '../badge.service';
import { db } from '../../db';
import type { UserId, BadgeId } from '@pepper/shared';

describe('BadgeService - Negative Trend Analysis', () => {
  let badgeService: BadgeService;
  let testUserId: UserId;
  let respectfulResponderBadgeId: BadgeId;

  beforeEach(async () => {
    badgeService = new BadgeService();

    // Clean up test data
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('reviews').execute();
    await db.deleteFrom('badges').execute();
    await db.deleteFrom('users').execute();

    // Create test user
    const user = await db
      .insertInto('users')
      .values({
        username: 'test-user',
        phone_number: '+1234567890',
        date_of_birth: new Date('1995-01-01'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    testUserId = user.id as UserId;

    // Create "Respectful Responder" badge for testing
    const badge = await db
      .insertInto('badges')
      .values({
        name: 'Respectful Responder',
        description: 'Maintains respectful communication',
        criteria_type: 'review_rating',
        criteria_threshold: 4,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    respectfulResponderBadgeId = badge.id as BadgeId;

    // Award the badge to the user
    await db
      .insertInto('user_badges')
      .values({
        user_id: testUserId,
        badge_id: respectfulResponderBadgeId,
        awarded_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
      })
      .execute();
  });

  afterEach(async () => {
    await db.deleteFrom('user_badges').execute();
    await db.deleteFrom('reviews').execute();
    await db.deleteFrom('badges').execute();
    await db.deleteFrom('users').execute();
  });

  describe('checkAndRevokeOnNegativeTrend', () => {
    test('revokes Respectful Responder badge when user has ≥5 1-star reviews in rolling 20', async () => {
      // Create 6 1-star reviews and 14 5-star reviews (total 20)
      const reviews = [
        ...Array(6).fill(1), // 6 one-star reviews
        ...Array(14).fill(5), // 14 five-star reviews
      ];

      for (let i = 0; i < reviews.length; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: reviews[i],
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: 'active',
          })
          .execute();
      }

      const revokedBadges = await badgeService.checkAndRevokeOnNegativeTrend(testUserId);

      expect(revokedBadges).toContain(respectfulResponderBadgeId);

      // Verify badge is marked as revoked
      const userBadge = await db
        .selectFrom('user_badges')
        .select('revoked_at')
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .executeTakeFirst();

      expect(userBadge?.revoked_at).toBeTruthy();
    });

    test('does not revoke badge when user has <5 1-star reviews in rolling 20', async () => {
      // Create 4 1-star reviews and 16 5-star reviews (total 20)
      const reviews = [
        ...Array(4).fill(1), // 4 one-star reviews
        ...Array(16).fill(5), // 16 five-star reviews
      ];

      for (let i = 0; i < reviews.length; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: reviews[i],
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: 'active',
          })
          .execute();
      }

      const revokedBadges = await badgeService.checkAndRevokeOnNegativeTrend(testUserId);

      expect(revokedBadges).not.toContain(respectfulResponderBadgeId);

      // Verify badge is still active
      const userBadge = await db
        .selectFrom('user_badges')
        .select('revoked_at')
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .executeTakeFirst();

      expect(userBadge?.revoked_at).toBeNull();
    });

    test('does not analyze when user has fewer than 5 total reviews', async () => {
      // Create only 3 reviews (all 1-star)
      for (let i = 0; i < 3; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: 1,
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: 'active',
          })
          .execute();
      }

      const revokedBadges = await badgeService.checkAndRevokeOnNegativeTrend(testUserId);

      expect(revokedBadges).toHaveLength(0);
    });

    test('only considers active reviews', async () => {
      // Create 5 1-star reviews, but 3 are flagged/hidden
      for (let i = 0; i < 5; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: 1,
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: i < 3 ? 'flagged' : 'active', // First 3 are flagged
          })
          .execute();
      }

      const revokedBadges = await badgeService.checkAndRevokeOnNegativeTrend(testUserId);

      expect(revokedBadges).toHaveLength(0); // Only 2 active reviews, need 5 for analysis
    });
  });

  describe('checkBadgeReEligibility', () => {
    test('re-awards badge after 30 days of good performance', async () => {
      // First revoke the badge
      await db
        .updateTable('user_badges')
        .set({
          revoked_at: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000), // 35 days ago
        })
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .execute();

      // Add good reviews in the last 30 days (only 1 one-star review)
      const reviews = [
        1, // 1 one-star review
        ...Array(9).fill(5), // 9 five-star reviews
      ];

      for (let i = 0; i < reviews.length; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: reviews[i],
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: 'active',
            created_at: new Date(Date.now() - i * 2 * 24 * 60 * 60 * 1000), // Spread over 20 days
          })
          .execute();
      }

      const reEarnedBadges = await badgeService.checkBadgeReEligibility(testUserId);

      expect(reEarnedBadges).toContain(respectfulResponderBadgeId);

      // Verify badge is no longer revoked
      const userBadge = await db
        .selectFrom('user_badges')
        .select('revoked_at')
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .executeTakeFirst();

      expect(userBadge?.revoked_at).toBeNull();
    });

    test('does not re-award badge if performance has not improved', async () => {
      // First revoke the badge
      await db
        .updateTable('user_badges')
        .set({
          revoked_at: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000), // 35 days ago
        })
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .execute();

      // Add poor reviews in the last 30 days (3 one-star reviews)
      const reviews = [
        ...Array(3).fill(1), // 3 one-star reviews (too many for recovery)
        ...Array(7).fill(5), // 7 five-star reviews
      ];

      for (let i = 0; i < reviews.length; i++) {
        await db
          .insertInto('reviews')
          .values({
            reviewer_id: `reviewer-${i}`,
            reviewed_user_id: testUserId,
            match_id: `match-${i}`,
            conversation_id: `conv-${i}`,
            rating: reviews[i],
            total_messages_exchanged: 5,
            conversation_duration_days: 2,
            status: 'active',
            created_at: new Date(Date.now() - i * 2 * 24 * 60 * 60 * 1000),
          })
          .execute();
      }

      const reEarnedBadges = await badgeService.checkBadgeReEligibility(testUserId);

      expect(reEarnedBadges).not.toContain(respectfulResponderBadgeId);

      // Verify badge is still revoked
      const userBadge = await db
        .selectFrom('user_badges')
        .select('revoked_at')
        .where('user_id', '=', testUserId)
        .where('badge_id', '=', respectfulResponderBadgeId)
        .executeTakeFirst();

      expect(userBadge?.revoked_at).toBeTruthy();
    });
  });
});
