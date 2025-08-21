import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfileCompletenessService } from './profile-completeness.service';
import { BadgeService } from './badge.service';
import type { UserId } from '@pepper/shared';

vi.mock('./badge.service');

describe('ProfileCompletenessService', () => {
  let service: ProfileCompletenessService;
  let mockBadgeService: any;

  beforeEach(() => {
    service = new ProfileCompletenessService();
    mockBadgeService = (service as any).badgeService;
    vi.clearAllMocks();
  });

  describe('getProfileCompleteness', () => {
    const userId = 'user123' as UserId;
    const mockDb = {
      selectFrom: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      updateTable: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      execute: vi.fn(),
    };

    it('calculates completeness for empty profile', async () => {
      mockDb.executeTakeFirst.mockResolvedValue({
        dating_type: 'Undeclared',
        profile_completeness: 10,
        bio: null,
        photo_urls: null,
        interests: null,
        location_lat: null,
        location_lng: null,
      });

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue([]);

      const result = await service.getProfileCompleteness(userId, mockDb as any);

      expect(result.percentage).toBe(10); // Only account bonus
      expect(result.sections.account.completed).toBe(true);
      expect(result.sections.datingType.completed).toBe(false);
      expect(result.sections.bio.completed).toBe(false);
      expect(result.sections.photos.completed).toBe(false);
      expect(result.sections.interests.completed).toBe(false);
      expect(result.sections.location.completed).toBe(false);
    });

    it('calculates completeness for partially complete profile', async () => {
      mockDb.executeTakeFirst.mockResolvedValue({
        dating_type: 'Active',
        profile_completeness: 50,
        bio: 'I love hiking and outdoor adventures!',
        photo_urls: ['photo1.jpg', 'photo2.jpg'],
        interests: ['hiking', 'travel'],
        location_lat: null,
        location_lng: null,
      });

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue([]);

      const result = await service.getProfileCompleteness(userId, mockDb as any);

      expect(result.percentage).toBe(30); // account(10) + datingType(20)
      expect(result.sections.datingType.completed).toBe(true);
      expect(result.sections.bio.completed).toBe(false); // Less than 50 chars
      expect(result.sections.photos.completed).toBe(false); // Only 2 photos
      expect(result.sections.interests.completed).toBe(false); // Only 2 interests
    });

    it('calculates 100% completeness', async () => {
      mockDb.executeTakeFirst.mockResolvedValue({
        dating_type: 'Active',
        profile_completeness: 100,
        bio: 'I am an adventurous person who loves hiking, traveling, and meeting new people!',
        photo_urls: ['photo1.jpg', 'photo2.jpg', 'photo3.jpg'],
        interests: ['hiking', 'travel', 'cooking'],
        location_lat: 37.7749,
        location_lng: -122.4194,
      });

      mockBadgeService.getUserBadges = vi
        .fn()
        .mockResolvedValue([{ badge: { name: 'Profile Completer' } }]);

      const result = await service.getProfileCompleteness(userId, mockDb as any);

      expect(result.percentage).toBe(100);
      expect(result.hasProfileCompleterBadge).toBe(true);
      expect(result.nextTips).toHaveLength(0);
    });

    it('generates appropriate tips for incomplete profile', async () => {
      mockDb.executeTakeFirst.mockResolvedValue({
        dating_type: 'Undeclared',
        bio: 'Short bio',
        photo_urls: ['photo1.jpg'],
        interests: ['hiking'],
        location_lat: null,
        location_lng: null,
      });

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue([]);

      const result = await service.getProfileCompleteness(userId, mockDb as any);

      expect(result.nextTips).toContain(
        'Take the dating type quiz to find compatible matches (+20%)',
      );
      expect(result.nextTips).toContain('Add 2 more photos to complete your gallery (+17%)');
      expect(result.nextTips).toContain(
        'Write a bio of at least 50 characters to stand out (+20%)',
      );
    });
  });

  describe('updateProfileCompleteness', () => {
    it('awards badge when reaching 100%', async () => {
      const userId = 'user123' as UserId;
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          dating_type: 'Active',
          bio: 'I am an adventurous person who loves hiking, traveling, and meeting new people!',
          photo_urls: ['photo1.jpg', 'photo2.jpg', 'photo3.jpg'],
          interests: ['hiking', 'travel', 'cooking'],
          location_lat: 37.7749,
          location_lng: -122.4194,
        }),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        execute: vi.fn(),
      };

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue([]);
      mockBadgeService.evaluateAndAwardBadges = vi.fn().mockResolvedValue(['profile_completer']);

      const result = await service.updateProfileCompleteness(userId, mockDb as any);

      expect(result.percentage).toBe(100);
      expect(mockBadgeService.evaluateAndAwardBadges).toHaveBeenCalledWith(userId, mockDb);
      expect(mockDb.updateTable).toHaveBeenCalledWith('users');
      expect(mockDb.set).toHaveBeenCalledWith({ profile_completeness: 100 });
    });
  });

  describe('getCompletionStats', () => {
    it('calculates completion statistics', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        execute: vi.fn(),
      };

      // Mock users data
      mockDb.execute.mockResolvedValueOnce([
        { profile_completeness: 100 },
        { profile_completeness: 85 },
        { profile_completeness: 70 },
        { profile_completeness: 45 },
        { profile_completeness: 30 },
        { profile_completeness: 10 },
      ]);

      // Mock profiles data
      mockDb.execute.mockResolvedValueOnce([
        {
          dating_type: 'Active',
          bio: 'Long bio text here...',
          photo_urls: ['1', '2', '3'],
          interests: ['a', 'b', 'c'],
          location_lat: 1,
        },
        {
          dating_type: 'Moderate',
          bio: 'Another long bio...',
          photo_urls: ['1', '2'],
          interests: ['a', 'b'],
          location_lat: null,
        },
        {
          dating_type: 'Undeclared',
          bio: null,
          photo_urls: ['1'],
          interests: ['a'],
          location_lat: null,
        },
      ]);

      const result = await service.getCompletionStats(mockDb as any);

      expect(result.averageCompleteness).toBe(57); // (100+85+70+45+30+10)/6
      expect(result.completionDistribution['100']).toBe(1);
      expect(result.completionDistribution['81-99']).toBe(1);
      expect(result.completionDistribution['61-80']).toBe(1);
      expect(result.sectionsCompletion.datingType).toBe(67); // 2/3
    });
  });
});
