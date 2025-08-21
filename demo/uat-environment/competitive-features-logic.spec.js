import { describe, it, expect, beforeEach } from 'vitest';
import {
  WeeklyXPSprint,
  LiveTriviaDuel,
  FitnessFaceOff,
  RestaurantReviewRumble,
  DoubleDateQuests,
  SquadAdventures,
  CollaborativeStreaks,
  PepperNewlywedQuiz,
  WheelOfDares,
  RestaurantPassportLeague,
  GymAllianceProgram,
  TravelCircuitChallenges
} from './competitive-features-logic.js';

describe('WeeklyXPSprint', () => {
  describe('calculateSprintWindow', () => {
    it('should calculate Monday-Sunday sprint window', () => {
      const wednesday = new Date('2025-07-30T15:00:00Z'); // Wednesday
      const window = WeeklyXPSprint.calculateSprintWindow(wednesday);
      
      const start = new Date(window.sprint_start);
      const end = new Date(window.sprint_end);
      
      expect(start.getUTCDay()).toBe(1); // Monday
      expect(end.getUTCDay()).toBe(0); // Sunday
      expect(end.getUTCHours()).toBe(23);
      expect(end.getUTCMinutes()).toBe(59);
    });
  });
  
  describe('canWinAgain', () => {
    it('should allow winning if never won before', () => {
      expect(WeeklyXPSprint.canWinAgain(null)).toBe(true);
    });
    
    it('should prevent winning within 4 weeks', () => {
      const recentWin = new Date();
      recentWin.setDate(recentWin.getDate() - 20); // 20 days ago
      expect(WeeklyXPSprint.canWinAgain(recentWin)).toBe(false);
    });
    
    it('should allow winning after 4 weeks', () => {
      const oldWin = new Date();
      oldWin.setDate(oldWin.getDate() - 30); // 30 days ago
      expect(WeeklyXPSprint.canWinAgain(oldWin)).toBe(true);
    });
  });
  
  describe('calculateRankings', () => {
    it('should rank couples by weekly XP', () => {
      const couples = [
        { name: 'Couple A', weeklyXP: 1000, optedOut: false },
        { name: 'Couple B', weeklyXP: 2000, optedOut: false },
        { name: 'Couple C', weeklyXP: 1500, optedOut: false }
      ];
      
      const rankings = WeeklyXPSprint.calculateRankings(couples);
      
      expect(rankings).toHaveLength(3);
      expect(rankings[0].couple_name).toBe('Couple B');
      expect(rankings[0].is_winner).toBe(true);
      expect(rankings[1].couple_name).toBe('Couple C');
      expect(rankings[2].couple_name).toBe('Couple A');
    });
    
    it('should exclude opted-out couples', () => {
      const couples = [
        { name: 'Couple A', weeklyXP: 3000, optedOut: true },
        { name: 'Couple B', weeklyXP: 1000, optedOut: false }
      ];
      
      const rankings = WeeklyXPSprint.calculateRankings(couples);
      
      expect(rankings).toHaveLength(1);
      expect(rankings[0].couple_name).toBe('Couple B');
    });
  });
});

describe('LiveTriviaDuel', () => {
  describe('matchCouples', () => {
    it('should return null with less than 2 couples', () => {
      expect(LiveTriviaDuel.matchCouples([])).toBeNull();
      expect(LiveTriviaDuel.matchCouples([{ heatLevel: 1 }])).toBeNull();
    });
    
    it('should match couples with similar heat levels', () => {
      const couples = [
        { heatLevel: 1, joinedAt: Date.now() },
        { heatLevel: 5, joinedAt: Date.now() },
        { heatLevel: 2, joinedAt: Date.now() }
      ];
      
      const match = LiveTriviaDuel.matchCouples(couples);
      expect(match).toHaveLength(2);
      expect(Math.abs(match[0].heatLevel - match[1].heatLevel)).toBeLessThanOrEqual(1);
    });
    
    it('should force match after timeout', () => {
      const oldTime = Date.now() - 70000; // 70 seconds ago
      const couples = [
        { heatLevel: 1, joinedAt: oldTime },
        { heatLevel: 5, joinedAt: Date.now() }
      ];
      
      const match = LiveTriviaDuel.matchCouples(couples);
      expect(match).toHaveLength(2);
    });
  });
  
  describe('calculateScore', () => {
    it('should calculate score with time bonus', () => {
      const answers = [
        { correct: true, responseTime: 2000 },
        { correct: true, responseTime: 5000 },
        { correct: false, responseTime: 1000 },
        { correct: true, responseTime: 8000 }
      ];
      
      const score = LiveTriviaDuel.calculateScore(answers);
      expect(score).toBeGreaterThan(300); // 3 correct answers minimum
      expect(score).toBeLessThan(450); // Max possible with time bonuses
    });
  });
  
  describe('checkForCheating', () => {
    it('should detect too-fast answers', () => {
      const answers = [
        { responseTime: 400 },
        { responseTime: 300 },
        { responseTime: 450 },
        { responseTime: 400 }
      ];
      
      expect(LiveTriviaDuel.checkForCheating(answers)).toBe(true);
    });
    
    it('should detect identical timing patterns', () => {
      const answers = [
        { responseTime: 2000 },
        { responseTime: 2000 },
        { responseTime: 2000 },
        { responseTime: 2000 }
      ];
      
      expect(LiveTriviaDuel.checkForCheating(answers)).toBe(true);
    });
  });
});

describe('FitnessFaceOff', () => {
  describe('aggregateHealthData', () => {
    it('should combine partner data', () => {
      const partner1 = { steps: 5000, workoutMinutes: 30, avgHeartRate: 80 };
      const partner2 = { steps: 6000, workoutMinutes: 45, avgHeartRate: 75 };
      
      const aggregate = FitnessFaceOff.aggregateHealthData(partner1, partner2);
      
      expect(aggregate.totalSteps).toBe(11000);
      expect(aggregate.totalWorkoutMinutes).toBe(75);
      expect(aggregate.avgHeartRate).toBe(78);
    });
    
    it('should handle missing data', () => {
      const partner1 = { steps: 5000 };
      const partner2 = {};
      
      const aggregate = FitnessFaceOff.aggregateHealthData(partner1, partner2);
      
      expect(aggregate.totalSteps).toBe(5000);
      expect(aggregate.totalWorkoutMinutes).toBe(0);
      expect(aggregate.avgHeartRate).toBe(0);
    });
  });
  
  describe('calculateProgress', () => {
    it('should calculate on-track progress', () => {
      const progress = FitnessFaceOff.calculateProgress(50000, 100000, 5, 10);
      
      expect(progress.percentage).toBe(50);
      expect(progress.onTrack).toBe(true);
      expect(progress.projectedTotal).toBe(100000);
    });
    
    it('should detect off-track progress', () => {
      const progress = FitnessFaceOff.calculateProgress(20000, 100000, 5, 10);
      
      expect(progress.percentage).toBe(20);
      expect(progress.onTrack).toBe(false);
      expect(progress.projectedTotal).toBe(40000);
    });
  });
  
  describe('determineWinner', () => {
    it('should determine winner based on goal completion', () => {
      const couple1 = { totalSteps: 80000 };
      const couple2 = { totalSteps: 60000 };
      const goal = 100000;
      
      const result = FitnessFaceOff.determineWinner(couple1, couple2, goal);
      expect(result.winner).toBe('couple1');
      expect(result.xpReward).toBe(150);
    });
    
    it('should handle ties', () => {
      const couple1 = { totalSteps: 70000 };
      const couple2 = { totalSteps: 70000 };
      const goal = 100000;
      
      const result = FitnessFaceOff.determineWinner(couple1, couple2, goal);
      expect(result.winner).toBe('tie');
      expect(result.xpReward).toBe(75);
    });
  });
});

describe('RestaurantReviewRumble', () => {
  describe('validateReceipt', () => {
    it('should validate recent receipts', () => {
      const ocrData = {
        venueName: 'Test Restaurant',
        date: new Date().toISOString()
      };
      
      expect(RestaurantReviewRumble.validateReceipt(ocrData)).toBe(true);
    });
    
    it('should reject old receipts', () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);
      
      const ocrData = {
        venueName: 'Test Restaurant',
        date: oldDate.toISOString()
      };
      
      expect(RestaurantReviewRumble.validateReceipt(ocrData)).toBe(false);
    });
  });
  
  describe('getBadgeTier', () => {
    it('should return correct badge tiers', () => {
      expect(RestaurantReviewRumble.getBadgeTier(35)).toEqual({ tier: 'Gold', icon: '🥇' });
      expect(RestaurantReviewRumble.getBadgeTier(20)).toEqual({ tier: 'Silver', icon: '🥈' });
      expect(RestaurantReviewRumble.getBadgeTier(8)).toEqual({ tier: 'Bronze', icon: '🥉' });
      expect(RestaurantReviewRumble.getBadgeTier(3)).toBeNull();
    });
  });
});

describe('DoubleDateQuests', () => {
  describe('createInvite', () => {
    it('should create invite with 24-hour expiry', () => {
      const invite = DoubleDateQuests.createInvite('couple1', 'couple2');
      
      expect(invite.inviteCode).toMatch(/^[A-Z0-9]{6}$/);
      expect(invite.status).toBe('pending');
      
      const expiresAt = new Date(invite.expiresAt);
      const now = new Date();
      const hoursDiff = (expiresAt - now) / (1000 * 60 * 60);
      expect(hoursDiff).toBeCloseTo(24, 0);
    });
  });
  
  describe('validateCompletion', () => {
    it('should require all 4 partners', () => {
      const submissions = [
        { completed: true, quest: { requiresPhoto: false } },
        { completed: true, quest: { requiresPhoto: false } },
        { completed: true, quest: { requiresPhoto: false } }
      ];
      
      expect(DoubleDateQuests.validateCompletion(submissions)).toBe(false);
    });
    
    it('should require photos when needed', () => {
      const submissions = [
        { completed: true, photoUrl: 'photo1.jpg', quest: { requiresPhoto: true } },
        { completed: true, photoUrl: null, quest: { requiresPhoto: true } },
        { completed: true, photoUrl: 'photo3.jpg', quest: { requiresPhoto: true } },
        { completed: true, photoUrl: 'photo4.jpg', quest: { requiresPhoto: true } }
      ];
      
      expect(DoubleDateQuests.validateCompletion(submissions)).toBe(false);
    });
  });
});

describe('SquadAdventures', () => {
  describe('createSquad', () => {
    it('should create squad with captain', () => {
      const squad = SquadAdventures.createSquad('captain123', 'Adventure Squad');
      
      expect(squad.name).toBe('Adventure Squad');
      expect(squad.captainCoupleId).toBe('captain123');
      expect(squad.members).toContain('captain123');
      expect(squad.maxMembers).toBe(4);
    });
  });
  
  describe('generateMonthlyTheme', () => {
    it('should return correct monthly themes', () => {
      expect(SquadAdventures.generateMonthlyTheme(0, 2025)).toEqual({ name: 'Winter Wonderland', icon: '❄️' });
      expect(SquadAdventures.generateMonthlyTheme(6, 2025)).toEqual({ name: 'Independence Day', icon: '🎆' });
      expect(SquadAdventures.generateMonthlyTheme(11, 2025)).toEqual({ name: 'Holiday Magic', icon: '🎄' });
    });
  });
  
  describe('calculateSquadScore', () => {
    it('should sum member XP', () => {
      const members = [
        { monthlyXP: 1000 },
        { monthlyXP: 1500 },
        { monthlyXP: 800 },
        { monthlyXP: 1200 }
      ];
      
      expect(SquadAdventures.calculateSquadScore(members)).toBe(4500);
    });
  });
});

describe('CollaborativeStreaks', () => {
  describe('checkStreakIntegrity', () => {
    it('should validate complete streaks', () => {
      const submissions = [
        { coupleId: 'couple1', timestamp: '2025-07-01T10:00:00Z' },
        { coupleId: 'couple2', timestamp: '2025-07-01T11:00:00Z' },
        { coupleId: 'couple1', timestamp: '2025-07-02T10:00:00Z' },
        { coupleId: 'couple2', timestamp: '2025-07-02T11:00:00Z' }
      ];
      
      expect(CollaborativeStreaks.checkStreakIntegrity(submissions, 4)).toBe(true);
    });
    
    it('should detect incomplete days', () => {
      const submissions = [
        { coupleId: 'couple1', timestamp: '2025-07-01T10:00:00Z' },
        { coupleId: 'couple2', timestamp: '2025-07-01T11:00:00Z' },
        { coupleId: 'couple1', timestamp: '2025-07-02T10:00:00Z' }
        // Missing couple2 on day 2
      ];
      
      expect(CollaborativeStreaks.checkStreakIntegrity(submissions, 3)).toBe(false);
    });
  });
  
  describe('calculateStreakXP', () => {
    it('should calculate XP based on streak days', () => {
      expect(CollaborativeStreaks.calculateStreakXP(7)).toBe(350);
      expect(CollaborativeStreaks.calculateStreakXP(30)).toBe(1500);
    });
  });
});

describe('PepperNewlywedQuiz', () => {
  describe('calculateCompatibility', () => {
    it('should calculate match percentage', () => {
      const partner1 = [
        { response: 'A' },
        { response: 'B' },
        { response: 'A' },
        { response: 'C' },
        { response: 'B' },
        { response: 'A' },
        { response: 'D' },
        { response: 'C' },
        { response: 'A' },
        { response: 'B' }
      ];
      
      const partner2 = [
        { response: 'A' }, // Match
        { response: 'C' }, // No match
        { response: 'A' }, // Match
        { response: 'C' }, // Match
        { response: 'B' }, // Match
        { response: 'B' }, // No match
        { response: 'D' }, // Match
        { response: 'C' }, // Match
        { response: 'A' }, // Match
        { response: 'A' }  // No match
      ];
      
      const result = PepperNewlywedQuiz.calculateCompatibility(partner1, partner2);
      expect(result.matches).toBe(7);
      expect(result.percentage).toBe(70);
      expect(result.qualifiesForBadge).toBe(false);
    });
    
    it('should qualify for badge with 8+ matches', () => {
      const partner1 = Array(10).fill({ response: 'A' });
      const partner2 = Array(10).fill({ response: 'A' });
      
      const result = PepperNewlywedQuiz.calculateCompatibility(partner1, partner2);
      expect(result.qualifiesForBadge).toBe(true);
    });
  });
  
  describe('generateShareCard', () => {
    it('should generate appropriate share messages', () => {
      const highScore = PepperNewlywedQuiz.generateShareCard(85, 'Jake & Emma');
      expect(highScore.subtitle).toContain('Mind-Meld Masters');
      
      const lowScore = PepperNewlywedQuiz.generateShareCard(65, 'Tom & Sarah');
      expect(lowScore.subtitle).toContain('Getting to know each other');
    });
  });
});

describe('WheelOfDares', () => {
  describe('filterDaresByAge', () => {
    it('should filter mature content for younger users', () => {
      const dares = [
        { name: 'Dare 1', rating: 'PG' },
        { name: 'Dare 2', rating: 'Mature' },
        { name: 'Dare 3', rating: 'PG-13' }
      ];
      
      const filtered = WheelOfDares.filterDaresByAge(dares, 18);
      expect(filtered).toHaveLength(2);
      expect(filtered.every(d => d.rating !== 'Mature')).toBe(true);
    });
    
    it('should allow all content for 21+', () => {
      const dares = [
        { name: 'Dare 1', rating: 'PG' },
        { name: 'Dare 2', rating: 'Mature' },
        { name: 'Dare 3', rating: 'PG-13' }
      ];
      
      const filtered = WheelOfDares.filterDaresByAge(dares, 25);
      expect(filtered).toHaveLength(3);
    });
  });
  
  describe('calculateRerollCost', () => {
    it('should increase cost with each reroll', () => {
      expect(WheelOfDares.calculateRerollCost(0)).toBe(1);
      expect(WheelOfDares.calculateRerollCost(2)).toBe(3);
      expect(WheelOfDares.calculateRerollCost(10)).toBe(5); // Max 5
    });
  });
});

describe('RestaurantPassportLeague', () => {
  describe('canStampVenue', () => {
    it('should allow first stamp', () => {
      expect(RestaurantPassportLeague.canStampVenue(null)).toBe(true);
    });
    
    it('should prevent stamps within 30 days', () => {
      const recentStamp = new Date();
      recentStamp.setDate(recentStamp.getDate() - 20);
      expect(RestaurantPassportLeague.canStampVenue(recentStamp)).toBe(false);
    });
    
    it('should allow stamps after 30 days', () => {
      const oldStamp = new Date();
      oldStamp.setDate(oldStamp.getDate() - 35);
      expect(RestaurantPassportLeague.canStampVenue(oldStamp)).toBe(true);
    });
  });
  
  describe('getPassportProgress', () => {
    it('should calculate badge progress', () => {
      const stamps = Array(12).fill({ venue: 'Test' });
      const progress = RestaurantPassportLeague.getPassportProgress(stamps);
      
      expect(progress.total).toBe(12);
      expect(progress.bronze).toBe(true);
      expect(progress.silver).toBe(true);
      expect(progress.gold).toBe(false);
      expect(progress.nextMilestone).toBe(25);
    });
  });
});

describe('GymAllianceProgram', () => {
  describe('validateCheckIn', () => {
    it('should validate proper check-in data', () => {
      const scanData = { gymId: 'gym123', timestamp: Date.now() };
      expect(GymAllianceProgram.validateCheckIn(scanData, null)).toBe(true);
    });
    
    it('should prevent duplicate check-ins within 1 hour', () => {
      const scanData = { gymId: 'gym123', timestamp: Date.now() };
      const lastCheckIn = Date.now() - (30 * 60 * 1000); // 30 minutes ago
      expect(GymAllianceProgram.validateCheckIn(scanData, lastCheckIn)).toBe(false);
    });
  });
  
  describe('calculateStreakTier', () => {
    it('should return correct streak tiers', () => {
      expect(GymAllianceProgram.calculateStreakTier(25)).toEqual({ tier: 3, name: 'Elite', icon: '🏆' });
      expect(GymAllianceProgram.calculateStreakTier(15)).toEqual({ tier: 2, name: 'Dedicated', icon: '💪' });
      expect(GymAllianceProgram.calculateStreakTier(7)).toEqual({ tier: 1, name: 'Starter', icon: '🌟' });
      expect(GymAllianceProgram.calculateStreakTier(3)).toEqual({ tier: 0, name: 'None', icon: '' });
    });
  });
  
  describe('checkStreakBreak', () => {
    it('should detect broken streaks after 7 days', () => {
      const oldCheckIn = new Date();
      oldCheckIn.setDate(oldCheckIn.getDate() - 10);
      expect(GymAllianceProgram.checkStreakBreak(oldCheckIn)).toBe(true);
    });
    
    it('should maintain streaks within 7 days', () => {
      const recentCheckIn = new Date();
      recentCheckIn.setDate(recentCheckIn.getDate() - 5);
      expect(GymAllianceProgram.checkStreakBreak(recentCheckIn)).toBe(false);
    });
  });
});

describe('TravelCircuitChallenges', () => {
  describe('calculateTravelPoints', () => {
    it('should calculate points from landmarks and cities', () => {
      const landmarks = Array(5).fill({ name: 'Landmark' });
      const cities = new Set(['NYC', 'LA', 'Chicago']);
      
      const points = TravelCircuitChallenges.calculateTravelPoints(landmarks, cities);
      expect(points).toBe(110); // 5*10 + 3*20
    });
  });
  
  describe('getTravelBadgeTier', () => {
    it('should return correct travel tiers with discounts', () => {
      expect(TravelCircuitChallenges.getTravelBadgeTier(15)).toEqual({ tier: 'Gold', icon: '🏅', discount: 15 });
      expect(TravelCircuitChallenges.getTravelBadgeTier(8)).toEqual({ tier: 'Silver', icon: '🥈', discount: 10 });
      expect(TravelCircuitChallenges.getTravelBadgeTier(4)).toEqual({ tier: 'Bronze', icon: '🥉', discount: 5 });
      expect(TravelCircuitChallenges.getTravelBadgeTier(2)).toBeNull();
    });
  });
});