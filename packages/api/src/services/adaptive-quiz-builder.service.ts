import type { KyselyDatabase, Transaction } from '../db';
import type { Database, PersonaType } from '@pepper/shared/db-types';
import { sql } from 'kysely';
import quizConfig from '../config/quiz-v2.json';

export interface QuizQuestion {
  id: string;
  text: string;
  type: 'single_choice';
  options: Array<{
    id: string;
    text: string;
    scores: Record<string, number>;
  }>;
  is_starter?: boolean;
  is_final?: boolean;
  adaptive_conditions?: {
    show_if?: {
      persona_tendency?: string[];
      high_scores?: string[];
      question_path_excludes?: string[];
      question_count_less_than?: number;
    };
  };
}

export interface QuizSession {
  sessionId: string;
  userId: string;
  responses: Array<{
    questionId: string;
    answerId: string;
    timestamp: Date;
  }>;
  currentScores: Record<string, number>;
  questionPath: string[];
}

export interface QuizResult {
  persona: PersonaType;
  confidence: number;
  allScores: Record<string, number>;
  nearMissData?: {
    persona: PersonaType;
    delta: number;
    threshold: number;
  };
}

export const AdaptiveQuizBuilderService = {
  async createQuizSession(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<string> {
    const activeQuizVersion = await db
      .selectFrom('quiz_versions')
      .selectAll()
      .where('is_active', '=', true)
      .executeTakeFirst();

    if (!activeQuizVersion) {
      throw new Error('No active quiz version found');
    }

    const session = await db
      .insertInto('adaptive_quiz_sessions')
      .values({
        user_id: userId,
        quiz_version_id: activeQuizVersion.id,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return session.id;
  },

  getNextQuestion(session: QuizSession): QuizQuestion | null {
    const questions = quizConfig.questions as QuizQuestion[];
    const answeredQuestionIds = new Set(session.questionPath);

    if (answeredQuestionIds.size >= quizConfig.max_questions) {
      const finalQuestion = questions.find((q) => q.is_final && !answeredQuestionIds.has(q.id));
      return finalQuestion || null;
    }

    if (answeredQuestionIds.size === 0) {
      const starterQuestions = questions.filter((q) => q.is_starter);
      const randomIndex = Math.floor(Math.random() * starterQuestions.length);
      return starterQuestions[randomIndex];
    }

    const candidateQuestions = questions.filter((q) => {
      if (answeredQuestionIds.has(q.id)) return false;
      if (!q.adaptive_conditions) return true;

      const conditions = q.adaptive_conditions.show_if;
      if (!conditions) return true;

      if (conditions.persona_tendency) {
        const topPersonas = this.getTopPersonas(session.currentScores, 2);
        const hasMatchingTendency = conditions.persona_tendency.some((p) =>
          topPersonas.includes(p),
        );
        if (!hasMatchingTendency) return false;
      }

      if (conditions.high_scores) {
        const topPersonas = this.getTopPersonas(session.currentScores, 3);
        const hasHighScore = conditions.high_scores.some((p) => topPersonas.includes(p));
        if (!hasHighScore) return false;
      }

      if (conditions.question_path_excludes) {
        const hasExcludedQuestion = conditions.question_path_excludes.some((q) =>
          answeredQuestionIds.has(q),
        );
        if (hasExcludedQuestion) return false;
      }

      if (conditions.question_count_less_than !== undefined) {
        if (answeredQuestionIds.size >= conditions.question_count_less_than) {
          return false;
        }
      }

      return true;
    });

    if (candidateQuestions.length === 0) {
      return questions.find((q) => !answeredQuestionIds.has(q.id)) || null;
    }

    const randomIndex = Math.floor(Math.random() * candidateQuestions.length);
    return candidateQuestions[randomIndex];
  },

  async recordResponse(
    db: KyselyDatabase | Transaction<Database>,
    sessionId: string,
    questionId: string,
    answerId: string,
  ): Promise<QuizSession> {
    const session = await db
      .selectFrom('adaptive_quiz_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .executeTakeFirstOrThrow();

    const question = (quizConfig.questions as QuizQuestion[]).find((q) => q.id === questionId);
    if (!question) {
      throw new Error(`Question ${questionId} not found`);
    }

    const selectedOption = question.options.find((o) => o.id === answerId);
    if (!selectedOption) {
      throw new Error(`Option ${answerId} not found for question ${questionId}`);
    }

    const currentResponses = (session.responses as any[]) || [];
    const currentPath = session.question_path || [];
    const currentScores = this.calculateScores([
      ...currentResponses,
      { questionId, answerId, timestamp: new Date() },
    ]);

    await db
      .updateTable('adaptive_quiz_sessions')
      .set({
        responses: sql`${JSON.stringify([
          ...currentResponses,
          {
            question_id: questionId,
            answer_id: answerId,
            timestamp: new Date().toISOString(),
          },
        ])}::jsonb`,
        question_path: sql`${JSON.stringify([...currentPath, questionId])}::jsonb`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', sessionId)
      .execute();

    return {
      sessionId,
      userId: session.user_id,
      responses: [
        ...currentResponses.map((r: any) => ({
          questionId: r.question_id,
          answerId: r.answer_id,
          timestamp: new Date(r.timestamp),
        })),
        { questionId, answerId, timestamp: new Date() },
      ],
      currentScores,
      questionPath: [...currentPath, questionId],
    };
  },

  async completeQuiz(
    db: KyselyDatabase | Transaction<Database>,
    sessionId: string,
  ): Promise<QuizResult> {
    const session = await db
      .selectFrom('adaptive_quiz_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .executeTakeFirstOrThrow();

    const responses = (session.responses as any[]) || [];
    const scores = this.calculateScores(
      responses.map((r: any) => ({
        questionId: r.question_id,
        answerId: r.answer_id,
        timestamp: new Date(r.timestamp),
      })),
    );

    const result = this.determinePersona(scores);

    await db
      .updateTable('adaptive_quiz_sessions')
      .set({
        resulted_persona: result.persona,
        all_scores: sql`${JSON.stringify(scores)}::jsonb`,
        near_miss_data: result.nearMissData
          ? sql`${JSON.stringify({
              persona: result.nearMissData.persona,
              delta: result.nearMissData.delta,
              teaser_shown: false,
            })}::jsonb`
          : null,
        completion_time_seconds: Math.floor(
          (new Date().getTime() - new Date(session.created_at).getTime()) / 1000,
        ),
        completed_at: sql`NOW()`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', sessionId)
      .execute();

    return result;
  },

  calculateScores(
    responses: Array<{ questionId: string; answerId: string }>,
  ): Record<string, number> {
    const scores: Record<string, number> = {
      thrill_chaser: 0,
      focus_flame: 0,
      spark_connector: 0,
      easy_breezy: 0,
      steady_anchor: 0,
      plan_flare: 0,
    };

    for (const response of responses) {
      const question = (quizConfig.questions as QuizQuestion[]).find(
        (q) => q.id === response.questionId,
      );
      if (!question) continue;

      const option = question.options.find((o) => o.id === response.answerId);
      if (!option) continue;

      for (const [persona, score] of Object.entries(option.scores)) {
        scores[persona] = (scores[persona] || 0) + score;
      }
    }

    return scores;
  },

  determinePersona(scores: Record<string, number>): QuizResult {
    const sortedPersonas = Object.entries(scores).sort(([, a], [, b]) => b - a);

    const [topPersona, topScore] = sortedPersonas[0];
    const [secondPersona, secondScore] = sortedPersonas[1];

    const scoreDifference = topScore - secondScore;
    const confidence = this.calculateConfidence(scoreDifference, topScore);

    let nearMissData: QuizResult['nearMissData'];
    if (scoreDifference <= quizConfig.scoring.near_miss_threshold) {
      nearMissData = {
        persona: secondPersona as PersonaType,
        delta: scoreDifference,
        threshold: quizConfig.scoring.near_miss_threshold,
      };
    }

    return {
      persona: topPersona as PersonaType,
      confidence,
      allScores: scores,
      nearMissData,
    };
  },

  calculateConfidence(scoreDifference: number, topScore: number): number {
    const config = quizConfig.scoring.confidence_calculation;
    const normalizedDiff = scoreDifference / config.min_score_difference;
    const scoreWeight = topScore / 20; // Assuming max possible score around 20

    const confidence = config.base_confidence + normalizedDiff * 0.2 + scoreWeight * 0.15;

    return Math.min(confidence, config.max_confidence);
  },

  getTopPersonas(scores: Record<string, number>, count: number): string[] {
    return Object.entries(scores)
      .sort(([, a], [, b]) => b - a)
      .slice(0, count)
      .map(([persona]) => persona);
  },
};
