import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { PersonaMatchBoostService } from './persona-match-boost.service';
import type { PersonaType } from '../db/types';
import type { DiscoveryBoostSettings } from './persona-match-boost.service';

describe('PersonaMatchBoostService', () => {
  describe('calculateDynamicCompatibility', () => {
    test('same personas have high compatibility', () => {
      const result = PersonaMatchBoostService.calculateDynamicCompatibility(
        'thrill_chaser',
        'thrill_chaser',
      );

      expect(result.score).toBeGreaterThan(0.8);
      expect(result.boost).toBeGreaterThan(15);
    });

    test('complementary personas have good compatibility', () => {
      const result = PersonaMatchBoostService.calculateDynamicCompatibility(
        'thrill_chaser',
        'easy_breezy',
      );

      expect(result.score).toBeGreaterThan(0.6);
      expect(result.insights.complementary_bonus).toBeGreaterThan(0);
    });

    test('returns consistent results for same input', () => {
      const result1 = PersonaMatchBoostService.calculateDynamicCompatibility(
        'focus_flame',
        'steady_anchor',
      );
      const result2 = PersonaMatchBoostService.calculateDynamicCompatibility(
        'focus_flame',
        'steady_anchor',
      );

      expect(result1.score).toBe(result2.score);
      expect(result1.boost).toBe(result2.boost);
    });

    test('includes meaningful insights', () => {
      const result = PersonaMatchBoostService.calculateDynamicCompatibility(
        'spark_connector',
        'plan_flare',
      );

      expect(result.insights).toHaveProperty('trait_similarity');
      expect(result.insights).toHaveProperty('complementary_bonus');
      expect(result.insights).toHaveProperty('dominant_traits');
      expect(Array.isArray(result.insights.dominant_traits)).toBe(true);
    });
  });

  describe('calculatePersonaBoost', () => {
    const defaultSettings: DiscoveryBoostSettings = {
      enablePersonaBoost: true,
      maxBoostMultiplier: 1.5,
      distanceDecayFactor: 0.1,
      personalityWeight: 0.3,
    };

    test('higher compatibility scores yield higher boosts', () => {
      const lowBoost = PersonaMatchBoostService.calculatePersonaBoost(0.3, 10, 5, defaultSettings);
      const highBoost = PersonaMatchBoostService.calculatePersonaBoost(0.9, 10, 5, defaultSettings);

      expect(highBoost).toBeGreaterThan(lowBoost);
    });

    test('closer distance yields higher boost', () => {
      const farBoost = PersonaMatchBoostService.calculatePersonaBoost(0.8, 15, 20, defaultSettings);
      const nearBoost = PersonaMatchBoostService.calculatePersonaBoost(0.8, 15, 2, defaultSettings);

      expect(nearBoost).toBeGreaterThan(farBoost);
    });

    test('respects maximum boost multiplier', () => {
      const boost = PersonaMatchBoostService.calculatePersonaBoost(1.0, 20, 0, defaultSettings);

      expect(boost).toBeLessThanOrEqual(defaultSettings.maxBoostMultiplier - 1);
    });

    test('returns zero boost for poor compatibility', () => {
      const boost = PersonaMatchBoostService.calculatePersonaBoost(0, 5, 10, defaultSettings);

      expect(boost).toBe(0);
    });
  });

  describe('calculateSuccessScore', () => {
    test('match success contributes to score', () => {
      const withMatch = PersonaMatchBoostService.calculateSuccessScore(true, 3, undefined);
      const withoutMatch = PersonaMatchBoostService.calculateSuccessScore(false, 3, undefined);

      expect(withMatch.score).toBeGreaterThan(withoutMatch.score);
    });

    test('conversation quality affects score proportionally', () => {
      const lowQuality = PersonaMatchBoostService.calculateSuccessScore(true, 1, undefined);
      const highQuality = PersonaMatchBoostService.calculateSuccessScore(true, 5, undefined);

      expect(highQuality.score).toBeGreaterThan(lowQuality.score);
    });

    test('meeting success adds bonus when provided', () => {
      const withMeeting = PersonaMatchBoostService.calculateSuccessScore(true, 4, true);
      const withoutMeeting = PersonaMatchBoostService.calculateSuccessScore(true, 4, false);

      expect(withMeeting.score).toBeGreaterThan(withoutMeeting.score);
    });

    test('score caps at reasonable maximum', () => {
      const maxScore = PersonaMatchBoostService.calculateSuccessScore(true, 5, true);

      expect(maxScore.score).toBeLessThanOrEqual(1.0);
    });

    test('includes all input data in insights', () => {
      const result = PersonaMatchBoostService.calculateSuccessScore(true, 4, true);

      expect(result.insights.match_success).toBe(true);
      expect(result.insights.conversation_quality).toBe(4);
      expect(result.insights.meeting_success).toBe(true);
      expect(result.insights.calculated_at).toBeTruthy();
    });
  });

  describe('areComplementaryPersonas', () => {
    test('identifies known complementary pairs', () => {
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('thrill_chaser', 'easy_breezy'),
      ).toBe(true);
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('easy_breezy', 'thrill_chaser'),
      ).toBe(true);
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('focus_flame', 'steady_anchor'),
      ).toBe(true);
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('spark_connector', 'plan_flare'),
      ).toBe(true);
    });

    test('same personas are not complementary', () => {
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('thrill_chaser', 'thrill_chaser'),
      ).toBe(false);
      expect(PersonaMatchBoostService.areComplementaryPersonas('focus_flame', 'focus_flame')).toBe(
        false,
      );
    });

    test('non-complementary pairs return false', () => {
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('thrill_chaser', 'focus_flame'),
      ).toBe(false);
      expect(
        PersonaMatchBoostService.areComplementaryPersonas('spark_connector', 'steady_anchor'),
      ).toBe(false);
    });
  });

  describe('getDominantTraits', () => {
    test('identifies shared high traits', () => {
      const vectorA = { energy: 0.9, planning: 0.2, social: 0.8, consistency: 0.3, adventure: 0.9 };
      const vectorB = { energy: 0.8, planning: 0.1, social: 0.9, consistency: 0.2, adventure: 0.8 };

      const traits = PersonaMatchBoostService.getDominantTraits(vectorA, vectorB);

      expect(traits).toContain('shared_energy');
      expect(traits).toContain('shared_social');
      expect(traits).toContain('shared_adventure');
    });

    test('identifies contrasting traits', () => {
      const vectorA = { energy: 0.9, planning: 0.2, social: 0.8, consistency: 0.3, adventure: 0.9 };
      const vectorB = { energy: 0.2, planning: 0.9, social: 0.1, consistency: 0.9, adventure: 0.1 };

      const traits = PersonaMatchBoostService.getDominantTraits(vectorA, vectorB);

      expect(traits.some((t) => t.includes('contrasting'))).toBe(true);
    });

    test('returns empty array for similar mid-range traits', () => {
      const vectorA = { energy: 0.5, planning: 0.5, social: 0.5, consistency: 0.5, adventure: 0.5 };
      const vectorB = { energy: 0.4, planning: 0.6, social: 0.4, consistency: 0.6, adventure: 0.4 };

      const traits = PersonaMatchBoostService.getDominantTraits(vectorA, vectorB);

      expect(traits.length).toBe(0);
    });
  });

  describe('generateCompatibilityReason', () => {
    test('provides specific reasons for known combinations', () => {
      const reason = PersonaMatchBoostService.generateCompatibilityReason(
        'thrill_chaser',
        'thrill_chaser',
        0.9,
      );

      expect(reason).toContain('adventure');
      expect(typeof reason).toBe('string');
      expect(reason.length).toBeGreaterThan(10);
    });

    test('provides bidirectional reasons', () => {
      const reason1 = PersonaMatchBoostService.generateCompatibilityReason(
        'thrill_chaser',
        'easy_breezy',
        0.8,
      );
      const reason2 = PersonaMatchBoostService.generateCompatibilityReason(
        'easy_breezy',
        'thrill_chaser',
        0.8,
      );

      expect(reason1).toBe(reason2);
    });

    test('provides default reason for unknown combinations', () => {
      const reason = PersonaMatchBoostService.generateCompatibilityReason(
        'undeclared',
        'undeclared',
        0.5,
      );

      expect(reason).toContain('Complementary personalities');
    });
  });

  describe('generateImprovementTips', () => {
    test('provides specific tips for known challenging combinations', () => {
      const tips = PersonaMatchBoostService.generateImprovementTips(
        'thrill_chaser',
        'steady_anchor',
      );

      expect(Array.isArray(tips)).toBe(true);
      expect(tips.length).toBeGreaterThan(0);
      expect(tips.every((tip) => typeof tip === 'string')).toBe(true);
    });

    test('provides default tips for unknown combinations', () => {
      const tips = PersonaMatchBoostService.generateImprovementTips('undeclared', 'undeclared');

      expect(Array.isArray(tips)).toBe(true);
      expect(tips.length).toBeGreaterThan(0);
      expect(tips[0]).toContain('common interests');
    });

    test('all tips are actionable strings', () => {
      const tips = PersonaMatchBoostService.generateImprovementTips(
        'focus_flame',
        'spark_connector',
      );

      tips.forEach((tip) => {
        expect(typeof tip).toBe('string');
        expect(tip.length).toBeGreaterThan(5);
      });
    });
  });

  describe('properties', () => {
    test('dynamic compatibility is symmetric', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (personaA, personaB) => {
            const result1 = PersonaMatchBoostService.calculateDynamicCompatibility(
              personaA,
              personaB,
            );
            const result2 = PersonaMatchBoostService.calculateDynamicCompatibility(
              personaB,
              personaA,
            );

            expect(Math.abs(result1.score - result2.score)).toBeLessThan(0.01);
          },
        ),
      );
    });

    test('compatibility scores are always between 0 and 1', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (personaA, personaB) => {
            const result = PersonaMatchBoostService.calculateDynamicCompatibility(
              personaA,
              personaB,
            );
            expect(result.score).toBeGreaterThanOrEqual(0);
            expect(result.score).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    test('boost values are always non-negative', () => {
      fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1 }),
          fc.integer({ min: 0, max: 25 }),
          fc.float({ min: 0, max: 100 }),
          (compatibilityScore, baseBoost, distance) => {
            const settings: DiscoveryBoostSettings = {
              enablePersonaBoost: true,
              maxBoostMultiplier: 1.5,
              distanceDecayFactor: 0.1,
              personalityWeight: 0.3,
            };

            const boost = PersonaMatchBoostService.calculatePersonaBoost(
              compatibilityScore,
              baseBoost,
              distance,
              settings,
            );
            expect(boost).toBeGreaterThanOrEqual(0);
          },
        ),
      );
    });

    test('success scores are bounded correctly', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          fc.float({ min: 0, max: 5 }),
          fc.option(fc.boolean()),
          (matchSuccess, conversationQuality, meetingSuccess) => {
            const result = PersonaMatchBoostService.calculateSuccessScore(
              matchSuccess,
              conversationQuality,
              meetingSuccess,
            );
            expect(result.score).toBeGreaterThanOrEqual(0);
            expect(result.score).toBeLessThanOrEqual(1);
            expect(result.boost).toBeGreaterThanOrEqual(0);
          },
        ),
      );
    });

    test('complementary relationship is symmetric', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (personaA, personaB) => {
            const comp1 = PersonaMatchBoostService.areComplementaryPersonas(personaA, personaB);
            const comp2 = PersonaMatchBoostService.areComplementaryPersonas(personaB, personaA);
            expect(comp1).toBe(comp2);
          },
        ),
      );
    });

    test('same persona is never complementary to itself', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (persona) => {
            const isComplementary = PersonaMatchBoostService.areComplementaryPersonas(
              persona,
              persona,
            );
            expect(isComplementary).toBe(false);
          },
        ),
      );
    });
  });
});
