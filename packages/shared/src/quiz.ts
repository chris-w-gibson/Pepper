import type { DatingType } from './types';

export interface QuizQuestion {
  id: string;
  text: string;
  options: QuizOption[];
}

export interface QuizOption {
  id: string;
  text: string;
  weights: Partial<Record<DatingType, number>>;
}

export interface QuizAnswer {
  questionId: string;
  optionId: string;
}

export interface QuizResult {
  datingType: DatingType;
  scores: Record<DatingType, number>;
  confidence: number;
}
