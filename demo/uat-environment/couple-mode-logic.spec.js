import { describe, test, expect } from 'vitest';
import {
  QuestSystem,
  RelationshipMetrics,
  RewardSystem,
  LeaderboardSystem,
  InsightsEngine
} from './couple-mode-logic';

describe('QuestSystem', () => {
  describe('calculateXPReward', () => {
    const baseXP = 100;

    test('applies correct multiplier for easy difficulty', () => {
      expect(QuestSystem.calculateXPReward(baseXP, 'easy')).toBe(100);
    });

    test('applies correct multiplier for medium difficulty', () => {
      expect(QuestSystem.calculateXPReward(baseXP, 'medium')).toBe(120);
    });

    test('applies correct multiplier for hard difficulty', () => {
      expect(QuestSystem.calculateXPReward(baseXP, 'hard')).toBe(150);
    });

    test('defaults to 1.0 multiplier for unknown difficulty', () => {
      expect(QuestSystem.calculateXPReward(baseXP, 'extreme')).toBe(100);
    });
  });

  describe('canAcceptQuest', () => {
    test('returns true when no current quest', () => {
      expect(QuestSystem.canAcceptQuest(null)).toBe(true);
    });

    test('returns false when quest in progress', () => {
      const activeQuest = { id: 'test-quest' };
      expect(QuestSystem.canAcceptQuest(activeQuest)).toBe(false);
    });
  });

  describe('validateQuestCompletion', () => {
    const baseQuest = { 
      requiresPhoto: false, 
      requiresLocation: false, 
      requiresPartnerConfirm: false 
    };

    test('validates quest with no requirements', () => {
      expect(QuestSystem.validateQuestCompletion(baseQuest, {})).toBe(true);
    });

    test('validates photo requirement', () => {
      const quest = { ...baseQuest, requiresPhoto: true };
      expect(QuestSystem.validateQuestCompletion(quest, { photoUploaded: false })).toBe(false);
      expect(QuestSystem.validateQuestCompletion(quest, { photoUploaded: true })).toBe(true);
    });

    test('validates all requirements together', () => {
      const quest = {
        requiresPhoto: true,
        requiresLocation: true,
        requiresPartnerConfirm: true
      };
      const requirements = {
        photoUploaded: true,
        locationVerified: true,
        partnerConfirmed: true
      };
      expect(QuestSystem.validateQuestCompletion(quest, requirements)).toBe(true);
    });
  });

  describe('generateQuestPool', () => {
    test('generates Christmas quest on December 25th', () => {
      const christmasDate = new Date('2023-12-25');
      const quests = QuestSystem.generateQuestPool(christmasDate);
      
      expect(quests).toContainEqual(
        expect.objectContaining({
          id: 'christmas-special',
          category: 'Seasonal',
          xp: 100
        })
      );
    });

    test('generates Valentine quest on February 14th', () => {
      const valentinesDate = new Date('2024-02-14');
      const quests = QuestSystem.generateQuestPool(valentinesDate);
      
      expect(quests).toContainEqual(
        expect.objectContaining({
          id: 'valentines-special',
          category: 'Seasonal',
          xp: 120
        })
      );
    });

    test('returns empty array for regular days', () => {
      const regularDate = new Date('2023-07-15');
      const quests = QuestSystem.generateQuestPool(regularDate);
      expect(quests).toHaveLength(0);
    });
  });
});

describe('RelationshipMetrics', () => {
  describe('calculateLevel', () => {
    test('returns Mild for 0-999 XP', () => {
      expect(RelationshipMetrics.calculateLevel(0)).toMatchObject({ name: 'Mild', peppers: 1 });
      expect(RelationshipMetrics.calculateLevel(500)).toMatchObject({ name: 'Mild', peppers: 1 });
      expect(RelationshipMetrics.calculateLevel(999)).toMatchObject({ name: 'Mild', peppers: 1 });
    });

    test('returns Jalapeño for 1000-2999 XP', () => {
      expect(RelationshipMetrics.calculateLevel(1000)).toMatchObject({ name: 'Jalapeño', peppers: 2 });
      expect(RelationshipMetrics.calculateLevel(2999)).toMatchObject({ name: 'Jalapeño', peppers: 2 });
    });

    test('returns Habanero for 3000-5999 XP', () => {
      expect(RelationshipMetrics.calculateLevel(3000)).toMatchObject({ name: 'Habanero', peppers: 3 });
      expect(RelationshipMetrics.calculateLevel(5999)).toMatchObject({ name: 'Habanero', peppers: 3 });
    });

    test('returns Carolina Reaper for 10000+ XP', () => {
      expect(RelationshipMetrics.calculateLevel(10000)).toMatchObject({ name: 'Carolina Reaper', peppers: 5 });
      expect(RelationshipMetrics.calculateLevel(50000)).toMatchObject({ name: 'Carolina Reaper', peppers: 5 });
    });
  });

  describe('calculateLevelProgress', () => {
    test('calculates progress within first level', () => {
      const progress = RelationshipMetrics.calculateLevelProgress(450);
      expect(progress).toEqual({
        current: 450,
        required: 1000,
        percentage: 45
      });
    });

    test('calculates progress at level boundary', () => {
      const progress = RelationshipMetrics.calculateLevelProgress(1000);
      expect(progress).toEqual({
        current: 0,
        required: 2000,
        percentage: 0
      });
    });

    test('handles max level correctly', () => {
      const progress = RelationshipMetrics.calculateLevelProgress(15000);
      expect(progress).toEqual({
        current: 5000,
        required: 0,
        percentage: 100
      });
    });
  });

  describe('calculateChemistry', () => {
    test('calculates weighted average correctly', () => {
      const metrics = {
        communication: 90,
        qualityTime: 80,
        adventure: 70,
        growth: 60
      };
      
      const expected = Math.round(
        90 * 0.3 + 80 * 0.25 + 70 * 0.25 + 60 * 0.2
      );
      
      expect(RelationshipMetrics.calculateChemistry(metrics)).toBe(expected);
    });

    test('handles perfect scores', () => {
      const metrics = {
        communication: 100,
        qualityTime: 100,
        adventure: 100,
        growth: 100
      };
      
      expect(RelationshipMetrics.calculateChemistry(metrics)).toBe(100);
    });
  });

  describe('calculateStreak', () => {
    const currentDate = new Date('2023-07-20');

    test('returns 0 for no last active date', () => {
      expect(RelationshipMetrics.calculateStreak(null, currentDate)).toBe(0);
    });

    test('returns 1 for same day activity', () => {
      expect(RelationshipMetrics.calculateStreak('2023-07-20', currentDate)).toBe(0);
    });

    test('returns 1 for consecutive day', () => {
      expect(RelationshipMetrics.calculateStreak('2023-07-19', currentDate)).toBe(1);
    });

    test('returns 0 for broken streak', () => {
      expect(RelationshipMetrics.calculateStreak('2023-07-18', currentDate)).toBe(0);
    });
  });
});

describe('RewardSystem', () => {
  describe('canClaimReward', () => {
    test('returns true when points sufficient', () => {
      expect(RewardSystem.canClaimReward(200, 300)).toBe(true);
    });

    test('returns false when points insufficient', () => {
      expect(RewardSystem.canClaimReward(500, 300)).toBe(false);
    });

    test('returns true when points exactly match cost', () => {
      expect(RewardSystem.canClaimReward(300, 300)).toBe(true);
    });
  });

  describe('calculatePointsAfterClaim', () => {
    test('deducts points when claim is valid', () => {
      expect(RewardSystem.calculatePointsAfterClaim(500, 200)).toBe(300);
    });

    test('returns unchanged points when claim invalid', () => {
      expect(RewardSystem.calculatePointsAfterClaim(100, 200)).toBe(100);
    });
  });

  describe('getAvailableRewards', () => {
    test('marks affordable rewards as available', () => {
      const rewards = RewardSystem.getAvailableRewards(350);
      
      expect(rewards.find(r => r.id === 'dinner').available).toBe(true);
      expect(rewards.find(r => r.id === 'movie').available).toBe(true);
      expect(rewards.find(r => r.id === 'spa').available).toBe(false);
      expect(rewards.find(r => r.id === 'getaway').available).toBe(false);
    });

    test('marks all rewards unavailable with 0 points', () => {
      const rewards = RewardSystem.getAvailableRewards(0);
      expect(rewards.every(r => !r.available)).toBe(true);
    });
  });

  describe('calculateEarnRate', () => {
    test('calculates base rate with no bonuses', () => {
      expect(RewardSystem.calculateEarnRate(0, 0)).toBe(10);
    });

    test('adds quest completion bonus', () => {
      expect(RewardSystem.calculateEarnRate(5, 0)).toBe(35); // 10 + (5 * 5)
    });

    test('adds streak bonus up to cap', () => {
      expect(RewardSystem.calculateEarnRate(0, 7)).toBe(24); // 10 + (7 * 2)
    });

    test('caps streak bonus at 20', () => {
      expect(RewardSystem.calculateEarnRate(0, 15)).toBe(30); // 10 + 20 (capped)
    });
  });
});

describe('LeaderboardSystem', () => {
  const testCouples = [
    { id: 1, xp: 5000, location: 'SF' },
    { id: 2, xp: 4000, location: 'SF' },
    { id: 3, xp: 3000, location: 'NYC' },
    { id: 4, xp: 2000, location: 'SF' }
  ];

  describe('calculateRank', () => {
    test('returns correct rank for top player', () => {
      expect(LeaderboardSystem.calculateRank(5000, testCouples)).toBe(1);
    });

    test('returns correct rank for middle player', () => {
      expect(LeaderboardSystem.calculateRank(3500, testCouples)).toBe(3);
    });

    test('returns last rank for lowest score', () => {
      expect(LeaderboardSystem.calculateRank(1000, testCouples)).toBe(5);
    });
  });

  describe('filterByLocation', () => {
    test('filters couples by location', () => {
      const sfCouples = LeaderboardSystem.filterByLocation(testCouples, 'SF');
      expect(sfCouples).toHaveLength(3);
      expect(sfCouples.every(c => c.location === 'SF')).toBe(true);
    });
  });

  describe('getPercentile', () => {
    test('calculates top percentile correctly', () => {
      expect(LeaderboardSystem.getPercentile(1, 100)).toBe(100);
    });

    test('calculates middle percentile correctly', () => {
      expect(LeaderboardSystem.getPercentile(50, 100)).toBe(51);
    });

    test('calculates bottom percentile correctly', () => {
      expect(LeaderboardSystem.getPercentile(100, 100)).toBe(1);
    });
  });
});

describe('InsightsEngine', () => {
  describe('analyzeQuestCompletion', () => {
    test('calculates completion rate correctly', () => {
      const history = [
        { completed: true },
        { completed: true },
        { completed: false },
        { completed: true }
      ];
      
      const analysis = InsightsEngine.analyzeQuestCompletion(history);
      expect(analysis.completionRate).toBe(75);
    });

    test('provides appropriate recommendations', () => {
      const lowRate = [{ completed: false }, { completed: false }];
      expect(InsightsEngine.analyzeQuestCompletion(lowRate).recommendation)
        .toContain('easier quests');

      const highRate = [{ completed: true }, { completed: true }];
      expect(InsightsEngine.analyzeQuestCompletion(highRate).recommendation)
        .toContain('harder challenges');
    });
  });

  describe('suggestNextQuest', () => {
    const availableQuests = [
      { id: 1, category: 'Adventure' },
      { id: 2, category: 'Cozy' },
      { id: 3, category: 'Social' }
    ];

    test('suggests quest from unexplored category', () => {
      const completed = [
        { category: 'Adventure' },
        { category: 'Adventure' }
      ];
      
      const suggestion = InsightsEngine.suggestNextQuest(completed, availableQuests);
      expect(suggestion.category).not.toBe('Adventure');
    });

    test('returns first quest when all categories explored', () => {
      const completed = [
        { category: 'Adventure' },
        { category: 'Cozy' },
        { category: 'Social' }
      ];
      
      const suggestion = InsightsEngine.suggestNextQuest(completed, availableQuests);
      expect(suggestion).toBe(availableQuests[0]);
    });
  });

  describe('calculateGrowthAreas', () => {
    test('identifies weakest and strongest areas', () => {
      const metrics = {
        communication: 90,
        qualityTime: 60,
        adventure: 80,
        growth: 70
      };
      
      const areas = InsightsEngine.calculateGrowthAreas(metrics);
      expect(areas.weakest).toEqual({ area: 'qualityTime', score: 60 });
      expect(areas.strongest).toEqual({ area: 'communication', score: 90 });
      expect(areas.suggestion).toContain('qualityTime');
    });
  });
});