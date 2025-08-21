import { describe, it, expect, beforeEach } from 'vitest';
import { DiscoveryService } from '../discovery.service';

describe('DiscoveryService', () => {
  let discoveryService: DiscoveryService;

  beforeEach(() => {
    discoveryService = new DiscoveryService();
  });

  describe('calculateDistance', () => {
    it('should calculate distance between two coordinates', () => {
      // Test with known coordinates (San Francisco to Oakland)
      const distance = (discoveryService as any).calculateDistance(
        37.7749,
        -122.4194, // San Francisco
        37.8044,
        -122.2712, // Oakland
      );

      // Distance should be approximately 13km
      expect(distance).toBeGreaterThan(12);
      expect(distance).toBeLessThan(14);
    });

    it('should return 0 for same coordinates', () => {
      const distance = (discoveryService as any).calculateDistance(
        37.7749,
        -122.4194,
        37.7749,
        -122.4194,
      );

      expect(distance).toBe(0);
    });
  });

  describe('calculateDiscoveryScore', () => {
    it('should prioritize proximity', () => {
      const lastActive = new Date();

      const nearScore = (discoveryService as any).calculateDiscoveryScore(
        10, // 10km away
        50, // 50km max
        lastActive,
        false,
        0,
      );

      const farScore = (discoveryService as any).calculateDiscoveryScore(
        40, // 40km away
        50, // 50km max
        lastActive,
        false,
        0,
      );

      expect(nearScore).toBeGreaterThan(farScore);
    });

    it('should boost score for same dating type', () => {
      const lastActive = new Date();

      const sameTypeScore = (discoveryService as any).calculateDiscoveryScore(
        25,
        50,
        lastActive,
        true,
        0,
      );

      const differentTypeScore = (discoveryService as any).calculateDiscoveryScore(
        25,
        50,
        lastActive,
        false,
        0,
      );

      expect(sameTypeScore).toBeGreaterThan(differentTypeScore);
    });

    it('should consider recent activity', () => {
      const recentActive = new Date();
      const oldActive = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago

      const recentScore = (discoveryService as any).calculateDiscoveryScore(
        25,
        50,
        recentActive,
        false,
        0,
      );

      const oldScore = (discoveryService as any).calculateDiscoveryScore(
        25,
        50,
        oldActive,
        false,
        0,
      );

      expect(recentScore).toBeGreaterThan(oldScore);
    });
  });

  describe('calculateAge', () => {
    it('should calculate age correctly', () => {
      const today = new Date();
      const birthDate = new Date(today.getFullYear() - 25, today.getMonth(), today.getDate());

      const age = (discoveryService as any).calculateAge(birthDate);

      expect(age).toBe(25);
    });

    it("should handle birthdays that haven't occurred this year", () => {
      const today = new Date();
      const birthDate = new Date(today.getFullYear() - 25, today.getMonth() + 1, today.getDate());

      const age = (discoveryService as any).calculateAge(birthDate);

      expect(age).toBe(24);
    });
  });
});
