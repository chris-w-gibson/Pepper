import { z } from 'zod';

// Request schemas
export const submitReviewSchema = z.object({
  matchId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(300).optional(),
  hadInPersonMeeting: z.boolean().optional(),
});

export const flagReviewSchema = z.object({
  reviewId: z.string(),
  reason: z.enum(['harassment', 'false_information', 'spam', 'inappropriate', 'other']),
  details: z.string().max(500).optional(),
});

// Response schemas
export const reviewDetailsSchema = z.object({
  id: z.string(),
  reviewerId: z.string(),
  reviewedUserId: z.string(),
  matchId: z.string(),
  rating: z.number(),
  comment: z.string().optional(),
  totalMessagesExchanged: z.number(),
  conversationDurationDays: z.number(),
  hadInPersonMeeting: z.boolean(),
  isVerifiedInteraction: z.boolean(),
  createdAt: z.string(),
});

export const reviewsResponseSchema = z.object({
  reviews: z.array(reviewDetailsSchema),
  averageRating: z.number(),
  totalReviews: z.number(),
});

export const canReviewResponseSchema = z.object({
  canReview: z.boolean(),
  reason: z.string().optional(),
});

// Type exports
export type SubmitReviewRequest = z.infer<typeof submitReviewSchema>;
export type FlagReviewRequest = z.infer<typeof flagReviewSchema>;
export type ReviewDetailsResponse = z.infer<typeof reviewDetailsSchema>;
export type ReviewsResponse = z.infer<typeof reviewsResponseSchema>;
export type CanReviewResponse = z.infer<typeof canReviewResponseSchema>;
