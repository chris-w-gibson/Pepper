import { db } from '../db';
import { sql } from 'kysely';
import type { QuizQuestion, QuizAnswer, QuizResult, DatingType } from '@pepper/shared';
import quizConfig from '../config/quiz-v1.json';

export class QuizService {
  private questions: QuizQuestion[];

  constructor() {
    this.questions = quizConfig.questions as QuizQuestion[];
  }

  getQuestions(): QuizQuestion[] {
    return this.questions;
  }

  calculateDatingType(answers: QuizAnswer[]): QuizResult {
    const scores: Record<DatingType, number> = {
      Active: 0,
      Sincere: 0,
      Fun: 0,
      Chill: 0,
      Undeclared: 0,
    };

    // Calculate scores based on answers
    for (const answer of answers) {
      const question = this.questions.find((q) => q.id === answer.questionId);
      if (!question) continue;

      const option = question.options.find((o) => o.id === answer.optionId);
      if (!option) continue;

      // Add weights to scores
      for (const [type, weight] of Object.entries(option.weights)) {
        scores[type as DatingType] += weight;
      }
    }

    // Find the dating type with highest score
    let maxScore = 0;
    let datingType: DatingType = 'Undeclared';

    for (const [type, score] of Object.entries(scores)) {
      if (type !== 'Undeclared' && score > maxScore) {
        maxScore = score;
        datingType = type as DatingType;
      }
    }

    // Calculate confidence (how much higher the top score is vs second highest)
    const sortedScores = Object.values(scores)
      .filter((s) => s > 0)
      .sort((a, b) => b - a);

    const confidence =
      sortedScores.length > 1 ? (sortedScores[0] - sortedScores[1]) / sortedScores[0] : 1;

    return {
      datingType,
      scores,
      confidence: Math.round(confidence * 100) / 100,
    };
  }

  async saveDatingType(userId: string, datingType: DatingType): Promise<void> {
    await db
      .updateTable('users')
      .set({
        dating_type: datingType,
        profile_completeness: sql`GREATEST(profile_completeness, 40)`, // Quiz adds 20% to profile
      })
      .where('id', '=', userId)
      .execute();
  }

  async getUserDatingType(userId: string): Promise<DatingType | null> {
    const user = await db
      .selectFrom('users')
      .select('dating_type')
      .where('id', '=', userId)
      .executeTakeFirst();

    return user?.dating_type || null;
  }
}
