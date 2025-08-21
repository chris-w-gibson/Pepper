import { describe, it, expect, beforeEach } from 'vitest';
import { QuizService } from '../quiz.service';
import type { QuizAnswer } from '@pepper/shared';

describe('QuizService', () => {
  let quizService: QuizService;

  beforeEach(() => {
    quizService = new QuizService();
  });

  describe('getQuestions', () => {
    it('should return quiz questions', () => {
      const questions = quizService.getQuestions();

      expect(questions).toHaveLength(8);
      expect(questions[0]).toHaveProperty('id');
      expect(questions[0]).toHaveProperty('text');
      expect(questions[0]).toHaveProperty('options');
      expect(questions[0].options.length).toBeGreaterThan(0);
    });
  });

  describe('calculateDatingType', () => {
    it('should calculate Active dating type for active-focused answers', () => {
      const answers: QuizAnswer[] = [
        { questionId: 'q1', optionId: 'q1_a' },
        { questionId: 'q2', optionId: 'q2_a' },
        { questionId: 'q3', optionId: 'q3_a' },
        { questionId: 'q4', optionId: 'q4_a' },
        { questionId: 'q5', optionId: 'q5_a' },
        { questionId: 'q6', optionId: 'q6_a' },
        { questionId: 'q7', optionId: 'q7_a' },
        { questionId: 'q8', optionId: 'q8_a' },
      ];

      const result = quizService.calculateDatingType(answers);

      expect(result.datingType).toBe('Active');
      expect(result.scores.Active).toBeGreaterThan(0);
      expect(result.confidence).toBeGreaterThan(0);
    });

    it('should calculate Sincere dating type for sincere-focused answers', () => {
      const answers: QuizAnswer[] = [
        { questionId: 'q1', optionId: 'q1_b' },
        { questionId: 'q2', optionId: 'q2_b' },
        { questionId: 'q3', optionId: 'q3_b' },
        { questionId: 'q4', optionId: 'q4_b' },
        { questionId: 'q5', optionId: 'q5_b' },
        { questionId: 'q6', optionId: 'q6_b' },
        { questionId: 'q7', optionId: 'q7_b' },
        { questionId: 'q8', optionId: 'q8_b' },
      ];

      const result = quizService.calculateDatingType(answers);

      expect(result.datingType).toBe('Sincere');
      expect(result.scores.Sincere).toBeGreaterThan(result.scores.Active);
    });

    it('should handle missing answers gracefully', () => {
      const answers: QuizAnswer[] = [
        { questionId: 'q1', optionId: 'q1_a' },
        { questionId: 'invalid', optionId: 'invalid' },
      ];

      const result = quizService.calculateDatingType(answers);

      expect(result).toHaveProperty('datingType');
      expect(result).toHaveProperty('scores');
      expect(result).toHaveProperty('confidence');
    });

    it('should return Undeclared for empty answers', () => {
      const answers: QuizAnswer[] = [];

      const result = quizService.calculateDatingType(answers);

      expect(result.datingType).toBe('Undeclared');
    });
  });
});
