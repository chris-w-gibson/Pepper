import type { FastifyPluginAsync } from 'fastify';
import { QuizService } from '../services/quiz.service';
import {
  submitQuizAnswersSchema,
  type GetQuizQuestionsResponse,
  type SubmitQuizAnswersRequest,
  type SubmitQuizAnswersResponse,
  type GetUserDatingTypeResponse,
} from '@pepper/api-types';

const quizRoutes: FastifyPluginAsync = async (fastify) => {
  const quizService = new QuizService();

  // Get quiz questions
  fastify.get<{ Reply: GetQuizQuestionsResponse }>(
    '/quiz/questions',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const questions = quizService.getQuestions();

      return {
        questions,
        version: '1.0',
      };
    },
  );

  // Submit quiz answers
  fastify.post<{ Body: SubmitQuizAnswersRequest; Reply: SubmitQuizAnswersResponse }>(
    '/quiz/submit',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: submitQuizAnswersSchema,
      },
    },
    async (request, reply) => {
      const { answers } = request.body;
      const userId = request.user!.id;

      // Calculate dating type
      const result = quizService.calculateDatingType(answers);

      // Save to database
      await quizService.saveDatingType(userId, result.datingType);

      // Get updated profile completeness
      const user = await fastify.db
        .selectFrom('users')
        .select('profile_completeness')
        .where('id', '=', userId)
        .executeTakeFirstOrThrow();

      return {
        result,
        profileCompleteness: user.profile_completeness,
      };
    },
  );

  // Get user's current dating type
  fastify.get<{ Reply: GetUserDatingTypeResponse }>(
    '/quiz/dating-type',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id;

      const datingType = await quizService.getUserDatingType(userId);

      if (!datingType || datingType === 'Undeclared') {
        throw fastify.httpErrors.notFound('Dating type not set. Please complete the quiz.');
      }

      const user = await fastify.db
        .selectFrom('users')
        .select('updated_at')
        .where('id', '=', userId)
        .executeTakeFirstOrThrow();

      return {
        datingType,
        lastUpdated: user.updated_at.toISOString(),
      };
    },
  );
};

export default quizRoutes;
