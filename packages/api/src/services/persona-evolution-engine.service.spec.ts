import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { PersonaEvolutionEngineService } from './persona-evolution-engine.service';
import type { PersonaType } from '../db/types';
import type { BehaviorMetrics } from './persona-evolution-engine.service';

describe('PersonaEvolutionEngineService', () => {
  describe('calculatePersonaScores', () => {
    test('high frequency messaging favors active personas', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 25,
        averageResponseTime: 600,
        conversationInitiation: 0.8,
        dateFrequency: 0.6,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const scores = PersonaEvolutionEngineService.calculatePersonaScores(metrics);

      expect(scores.thrill_chaser).toBeGreaterThan(scores.easy_breezy);
      expect(scores.spark_connector).toBeGreaterThan(scores.steady_anchor);
    });

    test('low activity favors chill personas', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 3,
        averageResponseTime: 7200,
        conversationInitiation: 0.2,
        dateFrequency: 0.1,
        profileCompleteness: 0.5,
        reviewPattern: 3.0,
      };

      const scores = PersonaEvolutionEngineService.calculatePersonaScores(metrics);

      expect(scores.easy_breezy).toBeGreaterThan(scores.thrill_chaser);
    });

    test('high profile completeness favors intentional personas', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 1800,
        conversationInitiation: 0.5,
        dateFrequency: 0.3,
        profileCompleteness: 0.9,
        reviewPattern: 4.2,
      };

      const scores = PersonaEvolutionEngineService.calculatePersonaScores(metrics);

      expect(scores.focus_flame).toBeGreaterThan(scores.spark_connector);
      expect(scores.plan_flare).toBeGreaterThan(scores.thrill_chaser);
    });

    test('balanced activity suggests balanced persona', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 12,
        averageResponseTime: 2400,
        conversationInitiation: 0.5,
        dateFrequency: 0.25,
        profileCompleteness: 0.75,
        reviewPattern: 3.8,
      };

      const scores = PersonaEvolutionEngineService.calculatePersonaScores(metrics);

      // Should have relatively balanced scores
      const sortedScores = Object.values(scores).sort((a, b) => b - a);
      const topScore = sortedScores[0];
      const secondScore = sortedScores[1];

      expect(topScore - secondScore).toBeLessThan(3); // Not too dominant
    });
  });

  describe('getTopPersona', () => {
    test('returns persona with highest score', () => {
      const scores: Record<PersonaType, number> = {
        thrill_chaser: 8,
        focus_flame: 12,
        spark_connector: 6,
        easy_breezy: 4,
        steady_anchor: 10,
        plan_flare: 7,
        undeclared: 2,
      };

      const top = PersonaEvolutionEngineService.getTopPersona(scores);

      expect(top).toBe('focus_flame');
    });

    test('excludes undeclared from consideration', () => {
      const scores: Record<PersonaType, number> = {
        thrill_chaser: 5,
        focus_flame: 3,
        spark_connector: 4,
        easy_breezy: 2,
        steady_anchor: 1,
        plan_flare: 6,
        undeclared: 15,
      };

      const top = PersonaEvolutionEngineService.getTopPersona(scores);

      expect(top).toBe('plan_flare');
      expect(top).not.toBe('undeclared');
    });

    test('handles tied scores consistently', () => {
      const scores: Record<PersonaType, number> = {
        thrill_chaser: 10,
        focus_flame: 10,
        spark_connector: 5,
        easy_breezy: 5,
        steady_anchor: 8,
        plan_flare: 8,
        undeclared: 0,
      };

      const top = PersonaEvolutionEngineService.getTopPersona(scores);

      // Should return one of the tied personas (deterministic based on object iteration)
      expect([10]).toContain(scores[top]);
    });
  });

  describe('identifySignificantChanges', () => {
    test('detects significant increases', () => {
      const historical: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 3600,
        conversationInitiation: 0.3,
        dateFrequency: 0.2,
        profileCompleteness: 0.6,
        reviewPattern: 3.5,
      };

      const current: BehaviorMetrics = {
        messageFrequency: 20, // 100% increase
        averageResponseTime: 1800, // 50% decrease
        conversationInitiation: 0.7, // 133% increase
        dateFrequency: 0.4, // 100% increase
        profileCompleteness: 0.9, // 50% increase
        reviewPattern: 4.5, // 28% increase (below threshold)
      };

      const changes = PersonaEvolutionEngineService.identifySignificantChanges(current, historical);

      expect(changes.length).toBe(4); // All except reviewPattern
      expect(changes[0].impact).toBeGreaterThan(changes[1].impact); // Sorted by impact

      const messageChange = changes.find((c) => c.metric === 'messageFrequency');
      expect(messageChange?.newValue).toBe(20);
      expect(messageChange?.oldValue).toBe(10);
    });

    test('ignores changes below threshold', () => {
      const historical: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 3600,
        conversationInitiation: 0.5,
        dateFrequency: 0.3,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const current: BehaviorMetrics = {
        messageFrequency: 11, // 10% increase (below 30% threshold)
        averageResponseTime: 3800, // 5.5% increase
        conversationInitiation: 0.55, // 10% increase
        dateFrequency: 0.32, // 6.7% increase
        profileCompleteness: 0.75, // 7% increase
        reviewPattern: 3.7, // 5.7% increase
      };

      const changes = PersonaEvolutionEngineService.identifySignificantChanges(current, historical);

      expect(changes.length).toBe(0);
    });

    test('handles zero historical values gracefully', () => {
      const historical: BehaviorMetrics = {
        messageFrequency: 0,
        averageResponseTime: 0,
        conversationInitiation: 0,
        dateFrequency: 0,
        profileCompleteness: 0,
        reviewPattern: 0,
      };

      const current: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 3600,
        conversationInitiation: 0.5,
        dateFrequency: 0.3,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const changes = PersonaEvolutionEngineService.identifySignificantChanges(current, historical);

      // Should not crash on division by zero
      expect(changes.length).toBe(0);
    });
  });

  describe('calculateEvolutionConfidence', () => {
    test('returns higher confidence for clear winner', () => {
      const clearScores: Record<PersonaType, number> = {
        thrill_chaser: 15,
        focus_flame: 5,
        spark_connector: 3,
        easy_breezy: 2,
        steady_anchor: 1,
        plan_flare: 1,
        undeclared: 0,
      };

      const confusedScores: Record<PersonaType, number> = {
        thrill_chaser: 8,
        focus_flame: 7,
        spark_connector: 7,
        easy_breezy: 6,
        steady_anchor: 6,
        plan_flare: 5,
        undeclared: 0,
      };

      const clearChanges = [{ metric: 'messageFrequency', oldValue: 5, newValue: 15, impact: 2.0 }];
      const minorChanges = [
        { metric: 'messageFrequency', oldValue: 10, newValue: 11, impact: 0.1 },
      ];

      const clearConfidence = PersonaEvolutionEngineService.calculateEvolutionConfidence(
        clearScores,
        clearChanges,
      );
      const confusedConfidence = PersonaEvolutionEngineService.calculateEvolutionConfidence(
        confusedScores,
        minorChanges,
      );

      expect(clearConfidence).toBeGreaterThan(confusedConfidence);
    });

    test('caps confidence at maximum value', () => {
      const extremeScores: Record<PersonaType, number> = {
        thrill_chaser: 100,
        focus_flame: 0,
        spark_connector: 0,
        easy_breezy: 0,
        steady_anchor: 0,
        plan_flare: 0,
        undeclared: 0,
      };

      const extremeChanges = Array(10)
        .fill(0)
        .map((_, i) => ({
          metric: `metric${i}`,
          oldValue: 1,
          newValue: 10,
          impact: 5.0,
        }));

      const confidence = PersonaEvolutionEngineService.calculateEvolutionConfidence(
        extremeScores,
        extremeChanges,
      );

      expect(confidence).toBeLessThanOrEqual(0.95);
    });

    test('returns minimum confidence for no clear winner', () => {
      const tiedScores: Record<PersonaType, number> = {
        thrill_chaser: 5,
        focus_flame: 5,
        spark_connector: 5,
        easy_breezy: 5,
        steady_anchor: 5,
        plan_flare: 5,
        undeclared: 0,
      };

      const noChanges: any[] = [];

      const confidence = PersonaEvolutionEngineService.calculateEvolutionConfidence(
        tiedScores,
        noChanges,
      );

      expect(confidence).toBeLessThan(0.3);
    });
  });

  describe('generateEvolutionReasons', () => {
    test('includes reason for high message frequency', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 20,
        averageResponseTime: 3600,
        conversationInitiation: 0.5,
        dateFrequency: 0.2,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'thrill_chaser',
      );

      expect(reasons).toContain('Your messaging activity has significantly increased');
    });

    test('includes reason for fast responses', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 900,
        conversationInitiation: 0.5,
        dateFrequency: 0.2,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'spark_connector',
      );

      expect(reasons).toContain("You're responding to messages much faster");
    });

    test('includes reason for high dating frequency', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 3600,
        conversationInitiation: 0.5,
        dateFrequency: 0.4,
        profileCompleteness: 0.7,
        reviewPattern: 3.5,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'thrill_chaser',
      );

      expect(reasons).toContain("You're going on dates more frequently");
    });

    test('includes reason for profile completeness', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 10,
        averageResponseTime: 3600,
        conversationInitiation: 0.5,
        dateFrequency: 0.2,
        profileCompleteness: 0.85,
        reviewPattern: 3.5,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'focus_flame',
      );

      expect(reasons).toContain('Your thoughtful profile shows intentional dating');
    });

    test('provides default reason when no specific patterns detected', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 8,
        averageResponseTime: 3600,
        conversationInitiation: 0.3,
        dateFrequency: 0.15,
        profileCompleteness: 0.6,
        reviewPattern: 3.5,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'easy_breezy',
      );

      expect(reasons).toContain('Your overall dating patterns have shifted');
    });

    test('always returns at least one reason', () => {
      const metrics: BehaviorMetrics = {
        messageFrequency: 0,
        averageResponseTime: 0,
        conversationInitiation: 0,
        dateFrequency: 0,
        profileCompleteness: 0,
        reviewPattern: 0,
      };

      const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
        metrics,
        [],
        'undeclared',
      );

      expect(reasons.length).toBeGreaterThan(0);
    });
  });

  describe('properties', () => {
    test('persona scores are always non-negative', () => {
      fc.assert(
        fc.property(
          fc.record({
            messageFrequency: fc.float({ min: 0, max: 100 }),
            averageResponseTime: fc.float({ min: 0, max: 86400 }),
            conversationInitiation: fc.float({ min: 0, max: 1 }),
            dateFrequency: fc.float({ min: 0, max: 5 }),
            profileCompleteness: fc.float({ min: 0, max: 1 }),
            reviewPattern: fc.float({ min: 0, max: 5 }),
          }),
          (metrics: BehaviorMetrics) => {
            const scores = PersonaEvolutionEngineService.calculatePersonaScores(metrics);
            Object.values(scores).forEach((score) => {
              expect(score).toBeGreaterThanOrEqual(0);
            });
          },
        ),
      );
    });

    test('confidence is always between 0 and 1', () => {
      fc.assert(
        fc.property(
          fc.record({
            thrill_chaser: fc.integer({ min: 0, max: 50 }),
            focus_flame: fc.integer({ min: 0, max: 50 }),
            spark_connector: fc.integer({ min: 0, max: 50 }),
            easy_breezy: fc.integer({ min: 0, max: 50 }),
            steady_anchor: fc.integer({ min: 0, max: 50 }),
            plan_flare: fc.integer({ min: 0, max: 50 }),
            undeclared: fc.integer({ min: 0, max: 50 }),
          }),
          fc.array(
            fc.record({
              metric: fc.string(),
              oldValue: fc.float({ min: 0, max: 100 }),
              newValue: fc.float({ min: 0, max: 100 }),
              impact: fc.float({ min: 0, max: 10 }),
            }),
            { maxLength: 10 },
          ),
          (scores: Record<PersonaType, number>, changes) => {
            const confidence = PersonaEvolutionEngineService.calculateEvolutionConfidence(
              scores,
              changes,
            );
            expect(confidence).toBeGreaterThanOrEqual(0);
            expect(confidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    test('reasons array is never empty', () => {
      fc.assert(
        fc.property(
          fc.record({
            messageFrequency: fc.float({ min: 0, max: 100 }),
            averageResponseTime: fc.float({ min: 0, max: 86400 }),
            conversationInitiation: fc.float({ min: 0, max: 1 }),
            dateFrequency: fc.float({ min: 0, max: 5 }),
            profileCompleteness: fc.float({ min: 0, max: 1 }),
            reviewPattern: fc.float({ min: 0, max: 5 }),
          }),
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (metrics: BehaviorMetrics, persona: PersonaType) => {
            const reasons = PersonaEvolutionEngineService.generateEvolutionReasons(
              metrics,
              [],
              persona,
            );
            expect(reasons.length).toBeGreaterThan(0);
            reasons.forEach((reason) => {
              expect(typeof reason).toBe('string');
              expect(reason.length).toBeGreaterThan(0);
            });
          },
        ),
      );
    });
  });
});
