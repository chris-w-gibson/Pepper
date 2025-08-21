import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadgeShowcaseService } from './badge-showcase.service';
import { BadgeService } from './badge.service';
import { redisService } from './redis.service';
import type { UserId, BadgeId } from '@pepper/shared';

vi.mock('./badge.service');
vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

describe('BadgeShowcaseService', () => {
  let service: BadgeShowcaseService;
  let mockBadgeService: any;

  beforeEach(() => {
    service = new BadgeShowcaseService();
    mockBadgeService = (service as any).badgeService;
    vi.clearAllMocks();
  });

  describe('getUserBadgeShowcase', () => {
    const userId = 'user123' as UserId;
    const mockBadges = [
      {
        badgeId: 'badge1' as BadgeId,
        badge: {
          id: 'badge1' as BadgeId,
          name: 'Top Reviewer',
          description: '5+ reviews with 4+ stars',
          iconUrl: '/badges/top-reviewer.png',
        },
        awardedAt: new Date('2024-01-15'),
      },
      {
        badgeId: 'badge2' as BadgeId,
        badge: {
          id: 'badge2' as BadgeId,
          name: 'Conversation Starter',
          description: '7-day streak',
          iconUrl: '/badges/streak-7.png',
        },
        awardedAt: new Date('2024-01-10'),
      },
      {
        badgeId: 'badge3' as BadgeId,
        badge: {
          id: 'badge3' as BadgeId,
          name: 'Profile Complete',
          description: '100% profile completion',
          iconUrl: '/badges/profile-complete.png',
        },
        awardedAt: new Date('2024-01-05'),
      },
    ];

    it('returns cached showcase if available', async () => {
      const cachedShowcase = {
        displayedBadges: mockBadges.slice(0, 2).map((badge) => ({
          badgeId: badge.badgeId,
          name: badge.badge.name,
          description: badge.badge.description,
          iconUrl: badge.badge.iconUrl,
          awardedAt: badge.awardedAt.toISOString(), // Store as string in cache
        })),
        totalBadges: 2,
        hasMore: false,
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(cachedShowcase));

      const result = await service.getUserBadgeShowcase(userId, {} as any);

      // Service should convert date strings back to Date objects
      expect(result).toEqual({
        ...cachedShowcase,
        displayedBadges: cachedShowcase.displayedBadges.map((badge) => ({
          ...badge,
          awardedAt: new Date(badge.awardedAt), // Should be Date object again
        })),
      });
      expect(redisService.get).toHaveBeenCalledWith('badge_showcase:user123');
    });

    it('limits displayed badges to 5 most recent', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const manyBadges = Array.from({ length: 8 }, (_, i) => ({
        badgeId: `badge${i}` as BadgeId,
        badge: {
          id: `badge${i}` as BadgeId,
          name: `Badge ${i}`,
          description: `Description ${i}`,
          iconUrl: `/badges/badge${i}.png`,
        },
        awardedAt: new Date(2024, 0, 20 - i), // Newer badges have later dates
      }));

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue(manyBadges);

      const result = await service.getUserBadgeShowcase(userId, {} as any);

      expect(result.displayedBadges).toHaveLength(5);
      expect(result.totalBadges).toBe(8);
      expect(result.hasMore).toBe(true);
    });

    it('caches the showcase result', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);
      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue(mockBadges);

      await service.getUserBadgeShowcase(userId, {} as any);

      expect(redisService.set).toHaveBeenCalledWith(
        'badge_showcase:user123',
        expect.any(String),
        300, // 5 minutes TTL
      );
    });
  });

  describe('getBadgeCriteria', () => {
    it('returns criteria for review count badge', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          name: 'Popular',
          criteria_type: 'review_count',
          criteria_threshold: 10,
          review_type: null,
        }),
      };

      const result = await service.getBadgeCriteria('badge1' as BadgeId, mockDb as any);

      expect(result.criteria).toBe('Receive 10 positive reviews');
    });

    it('returns criteria for review rating badge', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          name: 'Top Rated',
          criteria_type: 'review_rating',
          criteria_threshold: 4.5,
          min_reviews: 5,
          min_average_rating: 4.5,
        }),
      };

      const result = await service.getBadgeCriteria('badge2' as BadgeId, mockDb as any);

      expect(result.criteria).toBe('Maintain 4.5+ star average with at least 5 reviews');
    });

    it('returns criteria for streak badge', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          name: 'Week Streak',
          criteria_type: 'streak_days',
          criteria_threshold: 7,
        }),
      };

      const result = await service.getBadgeCriteria('badge3' as BadgeId, mockDb as any);

      expect(result.criteria).toBe('Reach a 7-day conversation streak');
    });

    it('includes verified-only note for verified review badges', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          name: 'Verified Popular',
          criteria_type: 'review_count',
          criteria_threshold: 5,
          review_type: 'verified_only',
        }),
      };

      const result = await service.getBadgeCriteria('badge4' as BadgeId, mockDb as any);

      expect(result.criteria).toBe('Receive 5 positive reviews (verified in-person only)');
    });
  });

  describe('invalidateBadgeShowcase', () => {
    it('deletes the cache key', async () => {
      await service.invalidateBadgeShowcase('user123' as UserId);

      expect(redisService.del).toHaveBeenCalledWith('badge_showcase:user123');
    });
  });

  describe('handleBadgeRevocation', () => {
    it('invalidates cache and updates database', async () => {
      const mockDb = {
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue({}),
      };

      await service.handleBadgeRevocation('user123' as UserId, 'badge1' as BadgeId, mockDb as any);

      expect(redisService.del).toHaveBeenCalledWith('badge_showcase:user123');
      expect(mockDb.updateTable).toHaveBeenCalledWith('user_badges');
      expect(mockDb.set).toHaveBeenCalledWith({
        revoked_at: expect.any(Date),
      });
    });
  });

  describe('getAllUserBadges', () => {
    it('returns paginated badges with criteria', async () => {
      const mockBadges = Array.from({ length: 12 }, (_, i) => ({
        badgeId: `badge${i}` as BadgeId,
        badge: {
          id: `badge${i}` as BadgeId,
          name: `Badge ${i}`,
          description: `Description ${i}`,
        },
        awardedAt: new Date(2024, 0, i + 1),
      }));

      mockBadgeService.getUserBadges = vi.fn().mockResolvedValue(mockBadges);

      // Mock getBadgeCriteria
      service.getBadgeCriteria = vi.fn().mockResolvedValue({
        criteria: 'Test criteria',
      });

      const result = await service.getAllUserBadges(
        'user123' as UserId,
        2, // page 2
        5, // 5 per page
        {} as any,
      );

      expect(result.badges).toHaveLength(5);
      expect(result.total).toBe(12);
      expect(result.hasMore).toBe(true);
      expect(result.badges[0].badgeId).toBe('badge5');
    });
  });
});
