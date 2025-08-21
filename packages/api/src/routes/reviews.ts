import type { FastifyPluginAsync } from 'fastify';
import { ReviewService } from '../services/review.service';
import type { UserId, MatchId, ReviewId } from '@pepper/shared';
import {
  submitReviewSchema,
  flagReviewSchema,
  type SubmitReviewRequest,
  type FlagReviewRequest,
  type ReviewDetailsResponse,
  type ReviewsResponse,
  type CanReviewResponse,
} from '@pepper/api-types';

const reviewRoutes: FastifyPluginAsync = async (fastify) => {
  const reviewService = new ReviewService();

  // Check if can submit review
  fastify.get<{
    Params: { matchId: string };
    Reply: CanReviewResponse;
  }>(
    '/reviews/can-review/:matchId',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user.id;
      const { matchId } = request.params;

      const canReview = await reviewService.canSubmitReview(userId, matchId as MatchId);

      return {
        canReview,
        reason: canReview ? undefined : 'Already reviewed or insufficient interaction',
      };
    },
  );

  // Submit review
  fastify.post<{
    Body: SubmitReviewRequest;
    Reply: ReviewDetailsResponse;
  }>(
    '/reviews/submit',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: submitReviewSchema,
      },
    },
    async (request) => {
      const userId = request.user.id;
      const { matchId, rating, comment, hadInPersonMeeting } = request.body;

      // Check if can submit
      const canReview = await reviewService.canSubmitReview(userId, matchId as MatchId);

      if (!canReview) {
        throw fastify.httpErrors.forbidden('Cannot submit review for this match');
      }

      const review = await reviewService.submitReview({
        reviewerId: userId,
        matchId: matchId as MatchId,
        rating,
        comment,
        hadInPersonMeeting,
      });

      return {
        id: review.id,
        reviewerId: review.reviewerId,
        reviewedUserId: review.reviewedUserId,
        matchId: review.matchId,
        rating: review.rating,
        comment: review.comment,
        totalMessagesExchanged: review.totalMessagesExchanged,
        conversationDurationDays: review.conversationDurationDays,
        hadInPersonMeeting: review.hadInPersonMeeting,
        isVerifiedInteraction: review.isVerifiedInteraction,
        createdAt: review.createdAt.toISOString(),
      };
    },
  );

  // Get reviews for a user
  fastify.get<{
    Params: { userId: string };
    Querystring: { limit?: string; offset?: string };
    Reply: ReviewsResponse;
  }>(
    '/reviews/user/:userId',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const { userId } = request.params;
      const limit = parseInt(request.query.limit || '20');
      const offset = parseInt(request.query.offset || '0');

      const result = await reviewService.getReviewsForUser(userId as UserId, limit, offset);

      return {
        reviews: result.reviews.map((r) => ({
          id: r.id,
          reviewerId: r.reviewerId,
          reviewedUserId: r.reviewedUserId,
          matchId: r.matchId,
          rating: r.rating,
          comment: r.comment,
          totalMessagesExchanged: r.totalMessagesExchanged,
          conversationDurationDays: r.conversationDurationDays,
          hadInPersonMeeting: r.hadInPersonMeeting,
          isVerifiedInteraction: r.isVerifiedInteraction,
          createdAt: r.createdAt.toISOString(),
        })),
        averageRating: result.averageRating,
        totalReviews: result.totalReviews,
      };
    },
  );

  // Flag a review
  fastify.post<{ Body: FlagReviewRequest }>(
    '/reviews/flag',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: flagReviewSchema,
      },
    },
    async (request) => {
      const userId = request.user.id;
      const { reviewId, reason, details } = request.body;

      await reviewService.flagReview(reviewId as ReviewId, userId, reason, details);

      return { success: true };
    },
  );
};

export default reviewRoutes;
