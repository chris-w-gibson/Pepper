import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database, ReviewFlagReason } from '../db/types';
import type { UserId, MatchId, ConversationId, ReviewId } from '@pepper/shared';
import { BadgeService } from './badge.service';
import { GeolocationService } from './geolocation.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface SubmitReviewData {
  reviewerId: UserId;
  matchId: MatchId;
  rating: number;
  comment?: string;
  hadInPersonMeeting?: boolean;
}

export interface ReviewDetails {
  id: ReviewId;
  reviewerId: UserId;
  reviewedUserId: UserId;
  matchId: MatchId;
  rating: number;
  comment?: string;
  totalMessagesExchanged: number;
  conversationDurationDays: number;
  hadInPersonMeeting: boolean;
  isVerifiedInteraction: boolean;
  createdAt: Date;
}

export class ReviewService {
  private badgeService: BadgeService;
  private geolocationService: GeolocationService;

  constructor() {
    this.badgeService = new BadgeService();
    this.geolocationService = new GeolocationService();
  }

  async canSubmitReview(
    reviewerId: UserId,
    matchId: MatchId,
    trx: KyselyDatabase = db,
  ): Promise<boolean> {
    // Check if review already exists
    const existingReview = await trx
      .selectFrom('reviews')
      .select('id')
      .where('reviewer_id', '=', reviewerId)
      .where('match_id', '=', matchId)
      .executeTakeFirst();

    if (existingReview) {
      return false;
    }

    // Use the database function to check eligibility
    const result = await trx
      .selectFrom(
        sql<{ can_submit: boolean }>`can_submit_review(${reviewerId}, ${matchId})`.as('result'),
      )
      .select('can_submit')
      .executeTakeFirst();

    return result?.can_submit || false;
  }

  async submitReview(data: SubmitReviewData, trx: KyselyDatabase = db): Promise<ReviewDetails> {
    // Get match details
    const match = await trx
      .selectFrom('matches')
      .innerJoin('conversations', 'matches.id', 'conversations.match_id')
      .select([
        'matches.user_a_id',
        'matches.user_b_id',
        'matches.matched_at',
        'conversations.id as conversation_id',
        'conversations.message_count',
      ])
      .where('matches.id', '=', data.matchId)
      .executeTakeFirst();

    if (!match) {
      throw new Error('Match not found');
    }

    // Determine reviewed user
    const reviewedUserId = match.user_a_id === data.reviewerId ? match.user_b_id : match.user_a_id;

    // Calculate conversation duration
    const durationDays = Math.floor(
      (Date.now() - new Date(match.matched_at).getTime()) / (1000 * 60 * 60 * 24),
    );

    // Get message count for reviewer
    const messageCount = await trx
      .selectFrom('messages')
      .where('conversation_id', '=', match.conversation_id)
      .where('sender_id', '=', data.reviewerId)
      .where('deleted_at', 'is', null)
      .select(sql<number>`count(*)`.as('count'))
      .executeTakeFirst();

    // Check for proximity verification (if both users were in same location recently)
    const proximityCheck = await this.checkProximityVerification(
      data.reviewerId,
      reviewedUserId as UserId,
      new Date(match.matched_at),
      trx,
    );

    // Insert review
    const review = await trx
      .insertInto('reviews')
      .values({
        reviewer_id: data.reviewerId,
        reviewed_user_id: reviewedUserId,
        match_id: data.matchId,
        conversation_id: match.conversation_id as ConversationId,
        rating: data.rating,
        comment: data.comment,
        total_messages_exchanged: Number(messageCount?.count || 0),
        conversation_duration_days: durationDays,
        had_in_person_meeting: data.hadInPersonMeeting || false,
        is_verified_interaction: proximityCheck.verified,
        proximity_verified_at: proximityCheck.verifiedAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Check if this new review should trigger badge revocation for the reviewed user
    try {
      await this.badgeService.checkAndRevokeOnNegativeTrend(reviewedUserId as UserId, trx);
    } catch (error) {
      console.error(`Error checking badge revocation for user ${reviewedUserId}:`, error);
      // Don't fail the review submission if badge check fails
    }

    return {
      id: review.id as ReviewId,
      reviewerId: review.reviewer_id as UserId,
      reviewedUserId: review.reviewed_user_id as UserId,
      matchId: review.match_id as MatchId,
      rating: review.rating,
      comment: review.comment || undefined,
      totalMessagesExchanged: review.total_messages_exchanged,
      conversationDurationDays: review.conversation_duration_days,
      hadInPersonMeeting: review.had_in_person_meeting,
      isVerifiedInteraction: review.is_verified_interaction,
      createdAt: review.created_at,
    };
  }

  async checkProximityVerification(
    userAId: UserId,
    userBId: UserId,
    conversationStartTime: Date,
    trx: KyselyDatabase = db,
  ): Promise<{ verified: boolean; verifiedAt?: Date }> {
    // AC3: Reviews tagged "Verified In-Person" if both GPS within 5km during conversation
    const validationResult = await this.geolocationService.validateGeoMatch(
      userAId,
      userBId,
      conversationStartTime,
      trx,
    );

    if (validationResult.isValid) {
      // Get the most recent location update time for verification timestamp
      const [locationA, locationB] = await Promise.all([
        this.geolocationService.getUserLocation(userAId, trx),
        this.geolocationService.getUserLocation(userBId, trx),
      ]);

      const verifiedAt =
        locationA && locationB
          ? new Date(
              Math.max(
                locationA.location_updated_at.getTime(),
                locationB.location_updated_at.getTime(),
              ),
            )
          : new Date();

      return {
        verified: true,
        verifiedAt,
      };
    }

    return { verified: false };
  }

  async getReviewsForUser(
    userId: UserId,
    limit: number = 20,
    offset: number = 0,
    trx: KyselyDatabase = db,
  ): Promise<{
    reviews: ReviewDetails[];
    averageRating: number;
    totalReviews: number;
  }> {
    // Get reviews
    const reviews = await trx
      .selectFrom('reviews')
      .selectAll()
      .where('reviewed_user_id', '=', userId)
      .where('status', '=', 'active')
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    // Get stats
    const stats = await trx
      .selectFrom('reviews')
      .select([sql<number>`avg(rating)`.as('avg_rating'), sql<number>`count(*)`.as('total')])
      .where('reviewed_user_id', '=', userId)
      .where('status', '=', 'active')
      .executeTakeFirst();

    return {
      reviews: reviews.map((r) => ({
        id: r.id as ReviewId,
        reviewerId: r.reviewer_id as UserId,
        reviewedUserId: r.reviewed_user_id as UserId,
        matchId: r.match_id as MatchId,
        rating: r.rating,
        comment: r.comment || undefined,
        totalMessagesExchanged: r.total_messages_exchanged,
        conversationDurationDays: r.conversation_duration_days,
        hadInPersonMeeting: r.had_in_person_meeting,
        isVerifiedInteraction: r.is_verified_interaction,
        createdAt: r.created_at,
      })),
      averageRating: Number(stats?.avg_rating || 0),
      totalReviews: Number(stats?.total || 0),
    };
  }

  async flagReview(
    reviewId: ReviewId,
    flaggerId: UserId,
    reason: string,
    details?: string,
    trx: KyselyDatabase = db,
  ): Promise<{ flagId: string; reviewStatus: string }> {
    const flag = await trx
      .insertInto('review_flags')
      .values({
        review_id: reviewId,
        flagger_id: flaggerId,
        reason: reason as ReviewFlagReason,
        details,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // Check if review should be auto-hidden based on flag count
    const flagCount = await trx
      .selectFrom('review_flags')
      .where('review_id', '=', reviewId)
      .select(sql<number>`count(*)`.as('count'))
      .executeTakeFirst();

    let reviewStatus = 'active';
    if (flagCount && flagCount.count >= 3) {
      await trx
        .updateTable('reviews')
        .set({
          status: 'flagged',
          flagged_reason: 'Multiple user reports',
        })
        .where('id', '=', reviewId)
        .execute();
      reviewStatus = 'flagged';
    }

    return {
      flagId: flag.id,
      reviewStatus,
    };
  }
}
