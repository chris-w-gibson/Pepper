import { describe, expect, test, beforeEach } from 'vitest';
import fc from 'fast-check';
import { AdaptiveQuizBuilderService } from './adaptive-quiz-builder.service';
import type { QuizSession } from './adaptive-quiz-builder.service';

describe('AdaptiveQuizBuilderService', () => {
  describe('getNextQuestion', () => {
    test('returns starter question when session has no responses', () => {
      const session: QuizSession = {
        sessionId: 'session-1',
        userId: 'user-1',
        responses: [],
        currentScores: {},
        questionPath: [],
      };

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      expect(question).toBeTruthy();
      expect(question?.is_starter).toBe(true);
    });

    test('returns null when max questions reached', () => {
      const session: QuizSession = {
        sessionId: 'session-1',
        userId: 'user-1',
        responses: [],
        currentScores: {},
        questionPath: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'],
      };

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      expect(question).toBeNull();
    });

    test('returns final question when approaching max questions', () => {
      const session: QuizSession = {
        sessionId: 'session-1',
        userId: 'user-1',
        responses: [],
        currentScores: {},
        questionPath: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9'],
      };

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      expect(question?.id).toBe('q10');
      expect(question?.is_final).toBe(true);
    });

    test('adapts questions based on persona tendency', () => {
      const session: QuizSession = {
        sessionId: 'session-1',
        userId: 'user-1',
        responses: [],
        currentScores: { focus_flame: 6, steady_anchor: 4, thrill_chaser: 1 },
        questionPath: ['q1', 'q2'],
      };

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      // Should get q3 which shows for focus_flame/steady_anchor tendency
      expect(['q3', 'q4', 'q5', 'q6', 'q7', 'q9', 'q10']).toContain(question?.id);
    });

    test('skips questions already in path', () => {
      const session: QuizSession = {
        sessionId: 'session-1',
        userId: 'user-1',
        responses: [],
        currentScores: {},
        questionPath: ['q1', 'q2', 'q3', 'q4', 'q5'],
      };

      const question = AdaptiveQuizBuilderService.getNextQuestion(session);

      expect(question).toBeTruthy();
      expect(session.questionPath).not.toContain(question?.id);
    });
  });

  describe('calculateScores', () => {
    test('calculates scores correctly from responses', () => {
      const responses = [
        { questionId: 'q1', answerId: 'q1_a' }, // thrill_chaser: 2
        { questionId: 'q2', answerId: 'q2_b' }, // focus_flame: 2
        { questionId: 'q4', answerId: 'q4_e' }, // steady_anchor: 1, plan_flare: 2
      ];

      const scores = AdaptiveQuizBuilderService.calculateScores(responses);

      expect(scores).toEqual({
        thrill_chaser: 2,
        focus_flame: 2,
        spark_connector: 0,
        easy_breezy: 0,
        steady_anchor: 1,
        plan_flare: 2,
      });
    });

    test('handles invalid question IDs gracefully', () => {
      const responses = [
        { questionId: 'invalid', answerId: 'q1_a' },
        { questionId: 'q1', answerId: 'q1_a' },
      ];

      const scores = AdaptiveQuizBuilderService.calculateScores(responses);

      expect(scores.thrill_chaser).toBe(2); // Only valid response counted
    });

    test('handles invalid answer IDs gracefully', () => {
      const responses = [
        { questionId: 'q1', answerId: 'invalid' },
        { questionId: 'q1', answerId: 'q1_a' },
      ];

      const scores = AdaptiveQuizBuilderService.calculateScores(responses);

      expect(scores.thrill_chaser).toBe(2); // Only valid response counted
    });
  });

  describe('determinePersona', () => {
    test('determines persona with high confidence when clear winner', () => {
      const scores = {
        thrill_chaser: 15,
        focus_flame: 5,
        spark_connector: 3,
        easy_breezy: 2,
        steady_anchor: 1,
        plan_flare: 0,
      };

      const result = AdaptiveQuizBuilderService.determinePersona(scores);

      expect(result.persona).toBe('thrill_chaser');
      expect(result.confidence).toBeGreaterThan(0.8);
      expect(result.nearMissData).toBeUndefined();
    });

    test('detects near miss when scores are close', () => {
      const scores = {
        thrill_chaser: 10,
        focus_flame: 8,
        spark_connector: 3,
        easy_breezy: 2,
        steady_anchor: 1,
        plan_flare: 0,
      };

      const result = AdaptiveQuizBuilderService.determinePersona(scores);

      expect(result.persona).toBe('thrill_chaser');
      expect(result.nearMissData).toEqual({
        persona: 'focus_flame',
        delta: 2,
        threshold: 3,
      });
    });

    test('calculates lower confidence for close scores', () => {
      const closeScores = {
        thrill_chaser: 10,
        focus_flame: 9,
        spark_connector: 8,
        easy_breezy: 7,
        steady_anchor: 6,
        plan_flare: 5,
      };

      const clearScores = {
        thrill_chaser: 20,
        focus_flame: 5,
        spark_connector: 3,
        easy_breezy: 2,
        steady_anchor: 1,
        plan_flare: 0,
      };

      const closeResult = AdaptiveQuizBuilderService.determinePersona(closeScores);
      const clearResult = AdaptiveQuizBuilderService.determinePersona(clearScores);

      expect(closeResult.confidence).toBeLessThan(clearResult.confidence);
    });
  });

  describe('getTopPersonas', () => {
    test('returns top N personas sorted by score', () => {
      const scores = {
        thrill_chaser: 5,
        focus_flame: 10,
        spark_connector: 3,
        easy_breezy: 8,
        steady_anchor: 1,
        plan_flare: 12,
      };

      const top3 = AdaptiveQuizBuilderService.getTopPersonas(scores, 3);

      expect(top3).toEqual(['plan_flare', 'focus_flame', 'easy_breezy']);
    });

    test('handles request for more personas than available', () => {
      const scores = {
        thrill_chaser: 5,
        focus_flame: 10,
      };

      const top5 = AdaptiveQuizBuilderService.getTopPersonas(scores, 5);

      expect(top5).toEqual(['focus_flame', 'thrill_chaser']);
    });
  });

  describe('properties', () => {
    test('score calculation is additive', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              questionId: fc.constantFrom('q1', 'q2', 'q3', 'q4', 'q5'),
              answerId: fc.constantFrom('q1_a', 'q2_a', 'q3_a', 'q4_a', 'q5_a'),
            }),
            { minLength: 1, maxLength: 10 },
          ),
          (responses) => {
            const scores1 = AdaptiveQuizBuilderService.calculateScores(responses);
            const firstHalf = responses.slice(0, Math.floor(responses.length / 2));
            const secondHalf = responses.slice(Math.floor(responses.length / 2));

            const scoresFirstHalf = AdaptiveQuizBuilderService.calculateScores(firstHalf);
            const scoresSecondHalf = AdaptiveQuizBuilderService.calculateScores(secondHalf);

            // Manually add the scores
            const combinedScores: Record<string, number> = {};
            for (const persona of Object.keys(scores1)) {
              combinedScores[persona] =
                (scoresFirstHalf[persona] || 0) + (scoresSecondHalf[persona] || 0);
            }

            expect(scores1).toEqual(combinedScores);
          },
        ),
      );
    });

    test('confidence is always between base and max', () => {
      fc.assert(
        fc.property(
          fc.record({
            thrill_chaser: fc.integer({ min: 0, max: 30 }),
            focus_flame: fc.integer({ min: 0, max: 30 }),
            spark_connector: fc.integer({ min: 0, max: 30 }),
            easy_breezy: fc.integer({ min: 0, max: 30 }),
            steady_anchor: fc.integer({ min: 0, max: 30 }),
            plan_flare: fc.integer({ min: 0, max: 30 }),
          }),
          (scores) => {
            const result = AdaptiveQuizBuilderService.determinePersona(scores);
            expect(result.confidence).toBeGreaterThanOrEqual(0.6);
            expect(result.confidence).toBeLessThanOrEqual(0.95);
          },
        ),
      );
    });

    test('persona with highest score always wins', () => {
      fc.assert(
        fc.property(
          fc.record({
            thrill_chaser: fc.integer({ min: 0, max: 30 }),
            focus_flame: fc.integer({ min: 0, max: 30 }),
            spark_connector: fc.integer({ min: 0, max: 30 }),
            easy_breezy: fc.integer({ min: 0, max: 30 }),
            steady_anchor: fc.integer({ min: 0, max: 30 }),
            plan_flare: fc.integer({ min: 0, max: 30 }),
          }),
          (scores) => {
            const result = AdaptiveQuizBuilderService.determinePersona(scores);
            const maxScore = Math.max(...Object.values(scores));
            expect(scores[result.persona]).toBe(maxScore);
          },
        ),
      );
    });
  });
});
