import { z } from 'zod';
import type { QuizQuestion, QuizResult, DatingType } from '@pepper/shared';

// Get quiz questions
export interface GetQuizQuestionsResponse {
  questions: QuizQuestion[];
  version: string;
}

// Submit quiz answers
export const submitQuizAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string(),
        optionId: z.string(),
      }),
    )
    .min(1),
});

export type SubmitQuizAnswersRequest = z.infer<typeof submitQuizAnswersSchema>;

export interface SubmitQuizAnswersResponse {
  result: QuizResult;
  profileCompleteness: number;
}

// Get user dating type
export interface GetUserDatingTypeResponse {
  datingType: DatingType;
  lastUpdated: string;
}
