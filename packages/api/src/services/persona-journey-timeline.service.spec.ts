import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { PersonaJourneyTimelineService } from './persona-journey-timeline.service';
import type { PersonaType } from '../db/types';

describe('PersonaJourneyTimelineService', () => {
  describe('generateEvolutionDescription', () => {
    const testCases = [
      {
        trigger: 'quiz_retake',
        expected: 'Your answers revealed new insights about your dating style',
      },
      { trigger: 'behavior_analysis', expected: 'Your dating patterns showed a natural evolution' },
      { trigger: 'streak_achievement', expected: 'Consistency unlocked a deeper understanding' },
      { trigger: 'badge_earned', expected: 'Your achievements revealed your true persona' },
      { trigger: 'review_pattern', expected: 'Your reviews painted a clear picture' },
      { trigger: 'manual_change', expected: 'You chose to embrace a new identity' },
      { trigger: 'weekly_review', expected: 'Weekly reflection brought clarity' },
    ];

    test.each(testCases)('generates correct description for $trigger', ({ trigger, expected }) => {
      const description = PersonaJourneyTimelineService.generateEvolutionDescription(
        'thrill_chaser',
        'focus_flame',
        trigger,
      );

      expect(description).toBe(expected);
    });

    test('returns default description for unknown trigger', () => {
      const description = PersonaJourneyTimelineService.generateEvolutionDescription(
        'thrill_chaser',
        'focus_flame',
        'unknown_trigger',
      );

      expect(description).toBe('Your journey continues to evolve');
    });
  });

  describe('generateStreakDescription', () => {
    test('returns appropriate description for conversation streaks', () => {
      const short = PersonaJourneyTimelineService.generateStreakDescription('conversation', 5);
      const medium = PersonaJourneyTimelineService.generateStreakDescription('conversation', 14);
      const long = PersonaJourneyTimelineService.generateStreakDescription('conversation', 45);

      expect(short).toBe('Keep the conversations flowing!');
      expect(medium).toBe("You're a communication champion!");
      expect(long).toBe('Master of meaningful connections!');
    });

    test('returns appropriate description for dating streaks', () => {
      const short = PersonaJourneyTimelineService.generateStreakDescription('dating', 3);
      const medium = PersonaJourneyTimelineService.generateStreakDescription('dating', 21);
      const long = PersonaJourneyTimelineService.generateStreakDescription('dating', 60);

      expect(short).toBe('Putting yourself out there consistently!');
      expect(medium).toBe('Dating game strong!');
      expect(long).toBe('Love the dedication to meeting new people!');
    });

    test('returns default description for unknown streak type', () => {
      const description = PersonaJourneyTimelineService.generateStreakDescription('unknown', 10);

      expect(description).toBe('Amazing streak!');
    });
  });

  describe('calculateCurrentStreak', () => {
    test('returns 0 for empty dates array', () => {
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak([]);

      expect(streak).toBe(0);
    });

    test('calculates consecutive days from today', () => {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const twoDaysAgo = new Date(today);
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

      const dates = [today, yesterday, twoDaysAgo];
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(3);
    });

    test('breaks streak on missing day', () => {
      const today = new Date();
      const twoDaysAgo = new Date(today);
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

      const dates = [today, twoDaysAgo];
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(1);
    });

    test('handles streak starting yesterday', () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const twoDaysAgo = new Date();
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

      const dates = [yesterday, twoDaysAgo];
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(2);
    });

    test('returns 0 if no activity today or yesterday', () => {
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

      const dates = [threeDaysAgo];
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(0);
    });

    test('handles multiple activities on same day', () => {
      const today = new Date();
      const todayMorning = new Date(today);
      todayMorning.setHours(10, 0, 0, 0);
      const todayEvening = new Date(today);
      todayEvening.setHours(20, 0, 0, 0);

      const dates = [todayMorning, todayEvening];
      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(1);
    });

    test('caps streak calculation at 30 days', () => {
      const dates: Date[] = [];
      for (let i = 0; i < 50; i++) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        dates.push(date);
      }

      const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);

      expect(streak).toBe(30);
    });
  });

  describe('properties', () => {
    test('streak calculation is deterministic', () => {
      fc.assert(
        fc.property(
          fc.array(fc.date({ min: new Date('2024-01-01'), max: new Date() })),
          (dates) => {
            const streak1 = PersonaJourneyTimelineService.calculateCurrentStreak(dates);
            const streak2 = PersonaJourneyTimelineService.calculateCurrentStreak(dates);
            expect(streak1).toBe(streak2);
          },
        ),
      );
    });

    test('streak is never negative', () => {
      fc.assert(
        fc.property(
          fc.array(fc.date({ min: new Date('2024-01-01'), max: new Date() })),
          (dates) => {
            const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);
            expect(streak).toBeGreaterThanOrEqual(0);
          },
        ),
      );
    });

    test('streak never exceeds 30', () => {
      fc.assert(
        fc.property(
          fc.array(fc.date({ min: new Date('2024-01-01'), max: new Date() }), {
            minLength: 0,
            maxLength: 100,
          }),
          (dates) => {
            const streak = PersonaJourneyTimelineService.calculateCurrentStreak(dates);
            expect(streak).toBeLessThanOrEqual(30);
          },
        ),
      );
    });

    test('description generation always returns a string', () => {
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
          fc.string(),
          (from, to, trigger) => {
            const description = PersonaJourneyTimelineService.generateEvolutionDescription(
              from,
              to,
              trigger,
            );
            expect(typeof description).toBe('string');
            expect(description.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });
});
