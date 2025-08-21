import type { FastifyPluginAsync } from 'fastify';
import { AdaptiveQuizBuilderService } from '../services/adaptive-quiz-builder.service';
import { PersonaEvolutionEngineService } from '../services/persona-evolution-engine.service';
import { PersonaJourneyTimelineService } from '../services/persona-journey-timeline.service';
import type { PersonaType, UserId } from '../db/types';

const personaQuizRoutes: FastifyPluginAsync = async (fastify) => {
  // Start a new adaptive quiz session
  fastify.post<{
    Reply: {
      sessionId: string;
      firstQuestion: any;
    };
  }>(
    '/persona-quiz/start',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;

      const session = await AdaptiveQuizBuilderService.createQuizSession(fastify.db, userId);

      const firstQuestion = AdaptiveQuizBuilderService.getNextQuestion(session);

      return {
        sessionId: session.id,
        firstQuestion,
      };
    },
  );

  // Get next question in adaptive quiz
  fastify.get<{
    Params: { sessionId: string };
    Reply: {
      question: any | null;
      progress: {
        currentQuestion: number;
        totalQuestions: number;
        percentComplete: number;
      };
    };
  }>(
    '/persona-quiz/session/:sessionId/next',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { sessionId } = request.params;
      const userId = request.user!.id as UserId;

      const session = await AdaptiveQuizBuilderService.getQuizSession(
        fastify.db,
        sessionId,
        userId,
      );

      if (!session) {
        throw fastify.httpErrors.notFound('Quiz session not found');
      }

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      return {
        question,
        progress: {
          currentQuestion: session.questionPath.length,
          totalQuestions: 10,
          percentComplete: (session.questionPath.length / 10) * 100,
        },
      };
    },
  );

  // Submit answer to current question
  fastify.post<{
    Params: { sessionId: string };
    Body: {
      questionId: string;
      answer: string;
    };
    Reply: {
      nextQuestion: any | null;
      isComplete: boolean;
      result?: {
        personaType: PersonaType;
        confidence: number;
        nearMiss: PersonaType | null;
      };
    };
  }>(
    '/persona-quiz/session/:sessionId/answer',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { sessionId } = request.params;
      const { questionId, answer } = request.body;
      const userId = request.user!.id as UserId;

      const session = await AdaptiveQuizBuilderService.getQuizSession(
        fastify.db,
        sessionId,
        userId,
      );

      if (!session) {
        throw fastify.httpErrors.notFound('Quiz session not found');
      }

      await AdaptiveQuizBuilderService.recordResponse(fastify.db, sessionId, questionId, answer);

      const updatedSession = await AdaptiveQuizBuilderService.getQuizSession(
        fastify.db,
        sessionId,
        userId,
      );

      if (!updatedSession) {
        throw fastify.httpErrors.internalServerError('Failed to update session');
      }

      const nextQuestion = AdaptiveQuizBuilderService.getNextQuestion(updatedSession);

      if (!nextQuestion) {
        // Quiz is complete
        const result = await AdaptiveQuizBuilderService.completeQuiz(fastify.db, sessionId);

        // Add journey milestone
        await PersonaJourneyTimelineService.addPersonaChangeMilestone(
          fastify.db,
          userId,
          null,
          result.personaType,
          'quiz_retake',
        );

        return {
          nextQuestion: null,
          isComplete: true,
          result,
        };
      }

      return {
        nextQuestion,
        isComplete: false,
      };
    },
  );

  // Get quiz session status
  fastify.get<{
    Params: { sessionId: string };
    Reply: {
      sessionId: string;
      isComplete: boolean;
      questionsAnswered: number;
      currentScores: Record<PersonaType, number>;
    };
  }>(
    '/persona-quiz/session/:sessionId/status',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { sessionId } = request.params;
      const userId = request.user!.id as UserId;

      const session = await AdaptiveQuizBuilderService.getQuizSession(
        fastify.db,
        sessionId,
        userId,
      );

      if (!session) {
        throw fastify.httpErrors.notFound('Quiz session not found');
      }

      return {
        sessionId: session.id,
        isComplete: session.completedAt !== null,
        questionsAnswered: session.responses.length,
        currentScores: session.personaScores,
      };
    },
  );

  // Get user's persona evolution history
  fastify.get<{
    Reply: {
      currentPersona: PersonaType;
      timeline: Array<{
        id: string;
        eventType: string;
        description: string;
        metadata: Record<string, any>;
        createdAt: string;
      }>;
    };
  }>(
    '/persona-quiz/evolution',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;

      const timeline = await PersonaJourneyTimelineService.getUserTimeline(fastify.db, userId, 20);

      // Get current persona from user profile
      const user = await fastify.db
        .selectFrom('users')
        .select('persona_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      return {
        currentPersona: (user?.persona_type as PersonaType) || 'undeclared',
        timeline: timeline.map((event) => ({
          id: event.id,
          eventType: event.eventType,
          description: event.description,
          metadata: event.metadata,
          createdAt: event.createdAt.toISOString(),
        })),
      };
    },
  );

  // Trigger persona behavior analysis
  fastify.post<{
    Reply: {
      analysisTriggered: boolean;
      nextReviewDate: string;
    };
  }>(
    '/persona-quiz/analyze-behavior',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;

      const result = await PersonaEvolutionEngineService.analyzeUserBehavior(fastify.db, userId);

      return {
        analysisTriggered: true,
        nextReviewDate: result.nextReviewDate.toISOString(),
      };
    },
  );
};

export default personaQuizRoutes;
