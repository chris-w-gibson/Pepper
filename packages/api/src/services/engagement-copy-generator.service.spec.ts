import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { EngagementCopyGeneratorService } from './engagement-copy-generator.service';
import type { PersonaType, PersonaContentType } from '../db/types';
import type { CopyVariant } from './engagement-copy-generator.service';

describe('EngagementCopyGeneratorService', () => {
  describe('getPersonaDisplayName', () => {
    const testCases: Array<{ persona: PersonaType; expected: string }> = [
      { persona: 'thrill_chaser', expected: 'Thrill Chaser' },
      { persona: 'focus_flame', expected: 'Focus Flame' },
      { persona: 'spark_connector', expected: 'Spark Connector' },
      { persona: 'easy_breezy', expected: 'Easy Breezy' },
      { persona: 'steady_anchor', expected: 'Steady Anchor' },
      { persona: 'plan_flare', expected: 'Plan Flare' },
      { persona: 'undeclared', expected: 'Undeclared' },
    ];

    test.each(testCases)('returns correct name for $persona', ({ persona, expected }) => {
      const name = EngagementCopyGeneratorService.getPersonaDisplayName(persona);
      expect(name).toBe(expected);
    });
  });

  describe('getPersonaEmoji', () => {
    const testCases: Array<{ persona: PersonaType; expected: string }> = [
      { persona: 'thrill_chaser', expected: '🎢' },
      { persona: 'focus_flame', expected: '🎯' },
      { persona: 'spark_connector', expected: '🔥' },
      { persona: 'easy_breezy', expected: '🌊' },
      { persona: 'steady_anchor', expected: '🧱' },
      { persona: 'plan_flare', expected: '📍' },
      { persona: 'undeclared', expected: '❓' },
    ];

    test.each(testCases)('returns correct emoji for $persona', ({ persona, expected }) => {
      const emoji = EngagementCopyGeneratorService.getPersonaEmoji(persona);
      expect(emoji).toBe(expected);
    });
  });

  describe('interpolateVariables', () => {
    test('replaces single variable', () => {
      const text = 'Hello {{user_name}}!';
      const variables = { user_name: 'John' };

      const result = EngagementCopyGeneratorService.interpolateVariables(text, variables);

      expect(result).toBe('Hello John!');
    });

    test('replaces multiple variables', () => {
      const text = '{{user_name}} is a {{persona_name}} {{persona_emoji}}';
      const variables = {
        user_name: 'Sarah',
        persona_name: 'Thrill Chaser',
        persona_emoji: '🎢',
      };

      const result = EngagementCopyGeneratorService.interpolateVariables(text, variables);

      expect(result).toBe('Sarah is a Thrill Chaser 🎢');
    });

    test('preserves unmatched variables', () => {
      const text = 'Hello {{user_name}}, your score is {{score}}';
      const variables = { user_name: 'Alex' };

      const result = EngagementCopyGeneratorService.interpolateVariables(text, variables);

      expect(result).toBe('Hello Alex, your score is {{score}}');
    });

    test('handles empty variables', () => {
      const text = 'Welcome {{user_name}}!';
      const variables = {};

      const result = EngagementCopyGeneratorService.interpolateVariables(text, variables);

      expect(result).toBe('Welcome {{user_name}}!');
    });
  });

  describe('populateVariables', () => {
    test('populates persona-related variables', () => {
      const variant: CopyVariant = {
        id: 'test-1',
        text: 'test',
        variables: [
          { name: 'persona_name', description: 'Persona display name' },
          { name: 'persona_emoji', description: 'Persona emoji' },
        ],
        effectivenessScore: null,
        usageCount: 0,
      };

      const context = { personaType: 'thrill_chaser' as PersonaType };
      const result = EngagementCopyGeneratorService.populateVariables(variant, context);

      expect(result).toEqual({
        persona_name: 'Thrill Chaser',
        persona_emoji: '🎢',
      });
    });

    test('uses fallback for missing user name', () => {
      const variant: CopyVariant = {
        id: 'test-1',
        text: 'test',
        variables: [{ name: 'user_name', description: 'User name' }],
        effectivenessScore: null,
        usageCount: 0,
      };

      const context = {};
      const result = EngagementCopyGeneratorService.populateVariables(variant, context);

      expect(result).toEqual({ user_name: 'there' });
    });

    test('populates context-specific variables', () => {
      const variant: CopyVariant = {
        id: 'test-1',
        text: 'test',
        variables: [
          { name: 'streak_count', description: 'Current streak' },
          { name: 'badge_name', description: 'Badge name' },
        ],
        effectivenessScore: null,
        usageCount: 0,
      };

      const context = {
        streakCount: 7,
        badgeName: 'Conversation Master',
      };
      const result = EngagementCopyGeneratorService.populateVariables(variant, context);

      expect(result).toEqual({
        streak_count: '7',
        badge_name: 'Conversation Master',
      });
    });
  });

  describe('selectVariantByEffectiveness', () => {
    test('returns null for empty variants', () => {
      const result = EngagementCopyGeneratorService.selectVariantByEffectiveness([]);
      expect(result).toBeNull();
    });

    test('returns single variant when only one exists', () => {
      const variant: CopyVariant = {
        id: 'single',
        text: 'test',
        variables: [],
        effectivenessScore: 0.8,
        usageCount: 10,
      };

      const result = EngagementCopyGeneratorService.selectVariantByEffectiveness([variant]);
      expect(result).toBe(variant);
    });

    test('selects variant using Thompson sampling', () => {
      const variants: CopyVariant[] = [
        {
          id: 'high-performer',
          text: 'test1',
          variables: [],
          effectivenessScore: 0.9,
          usageCount: 100,
        },
        {
          id: 'low-performer',
          text: 'test2',
          variables: [],
          effectivenessScore: 0.3,
          usageCount: 100,
        },
      ];

      // Run multiple times to check distribution
      const selections: Record<string, number> = {};
      for (let i = 0; i < 1000; i++) {
        const selected = EngagementCopyGeneratorService.selectVariantByEffectiveness(variants);
        if (selected) {
          selections[selected.id] = (selections[selected.id] || 0) + 1;
        }
      }

      // High performer should be selected more often
      expect(selections['high-performer']).toBeGreaterThan(selections['low-performer'] || 0);
    });
  });

  describe('getDefaultCopy', () => {
    const contentTypes: PersonaContentType[] = [
      'reveal_animation',
      'reveal_copy',
      'near_miss_teaser',
      'push_notification',
      'share_tagline',
      'journey_milestone',
      'weekly_nudge',
    ];

    test.each(contentTypes)('returns default copy for %s', (contentType) => {
      const result = EngagementCopyGeneratorService.getDefaultCopy(contentType, 'thrill_chaser');

      expect(result.contentType).toBe(contentType);
      expect(result.personaType).toBe('thrill_chaser');
      expect(result.variantId).toBe('default');
      expect(result.text).toBeTruthy();
    });

    test('includes persona name in appropriate content types', () => {
      const revealCopy = EngagementCopyGeneratorService.getDefaultCopy(
        'reveal_copy',
        'focus_flame',
      );
      const shareTagline = EngagementCopyGeneratorService.getDefaultCopy(
        'share_tagline',
        'focus_flame',
      );

      expect(revealCopy.text).toContain('Focus Flame');
      expect(shareTagline.text).toContain('Focus Flame');
    });
  });

  describe('generateContentKey', () => {
    test('generates unique keys', () => {
      const key1 = EngagementCopyGeneratorService.generateContentKey(
        'reveal_copy',
        'thrill_chaser',
      );
      const key2 = EngagementCopyGeneratorService.generateContentKey(
        'reveal_copy',
        'thrill_chaser',
      );

      expect(key1).not.toBe(key2);
    });

    test('includes content type and persona in key', () => {
      const key = EngagementCopyGeneratorService.generateContentKey('reveal_copy', 'thrill_chaser');

      expect(key).toContain('reveal_copy');
      expect(key).toContain('thrill_chaser');
    });

    test('handles null persona', () => {
      const key = EngagementCopyGeneratorService.generateContentKey('push_notification', null);

      expect(key).toContain('push_notification');
      expect(key).toContain('generic');
    });
  });

  describe('properties', () => {
    test('beta random always returns value between 0 and 1', () => {
      fc.assert(
        fc.property(
          fc.float({ min: 0.1, max: 100 }),
          fc.float({ min: 0.1, max: 100 }),
          (alpha, beta) => {
            const value = EngagementCopyGeneratorService.betaRandom(alpha, beta);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    test('interpolation is idempotent when no variables match', () => {
      fc.assert(
        fc.property(fc.string(), fc.dictionary(fc.string(), fc.string()), (text, variables) => {
          const textWithoutVariables = text.replace(/\{\{[^}]+\}\}/g, '');
          const result1 = EngagementCopyGeneratorService.interpolateVariables(
            textWithoutVariables,
            variables,
          );
          const result2 = EngagementCopyGeneratorService.interpolateVariables(result1, variables);
          expect(result1).toBe(result2);
        }),
      );
    });

    test('content key generation includes all required parts', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'reveal_animation',
            'reveal_copy',
            'near_miss_teaser',
            'push_notification',
            'share_tagline',
            'journey_milestone',
            'weekly_nudge',
          ) as fc.Arbitrary<PersonaContentType>,
          fc.oneof(
            fc.constantFrom(
              'thrill_chaser',
              'focus_flame',
              'spark_connector',
              'easy_breezy',
              'steady_anchor',
              'plan_flare',
              'undeclared',
            ) as fc.Arbitrary<PersonaType>,
            fc.constant(null),
          ),
          (contentType, personaType) => {
            const key = EngagementCopyGeneratorService.generateContentKey(contentType, personaType);
            const parts = key.split('_');
            expect(parts.length).toBeGreaterThanOrEqual(4);
            expect(parts[0]).toBe(contentType.split('_')[0]);
          },
        ),
      );
    });
  });
});
