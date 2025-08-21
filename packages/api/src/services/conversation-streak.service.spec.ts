import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConversationStreakService } from './conversation-streak.service';
import { NotificationService } from './notification.service';
import { BadgeService } from './badge.service';
import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

vi.mock('./notification.service');
vi.mock('./badge.service');
vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

describe('ConversationStreakService', () => {
  let service: ConversationStreakService;
  let mockNotificationService: any;
  let mockBadgeService: any;

  beforeEach(() => {
    service = new ConversationStreakService();
    mockNotificationService = (service as any).notificationService;
    mockBadgeService = (service as any).badgeService;
    vi.clearAllMocks();
  });

  describe('getStreak', () => {
    it('returns cached streak if available', async () => {
      const cachedStreak = {
        matchId: 'match123',
        userAId: 'userA',
        userBId: 'userB',
        currentStreak: 7,
        longestStreak: 7,
        lastMessageAt: new Date('2024-01-15T10:00:00Z'),
        streakStartedAt: new Date('2024-01-08T10:00:00Z'),
        isActive: true,
      };

      vi.mocked(redisService.get).mockResolvedValue(JSON.stringify(cachedStreak));

      const result = await service.getStreak('match123');

      expect(result).toBeTruthy();
      expect(result?.currentStreak).toBe(7);
      expect(redisService.get).toHaveBeenCalledWith('streak:match123');
    });

    it('fetches from database and detects broken streak', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          id: 'match123',
          user_a_id: 'userA',
          user_b_id: 'userB',
          streak_count: 7,
          last_message_at: new Date(Date.now() - 25 * 60 * 60 * 1000), // 25 hours ago
          conversation_started_at: new Date('2024-01-08'),
        }),
      };

      const result = await service.getStreak('match123', mockDb as any);

      expect(result?.currentStreak).toBe(0); // Streak broken
      expect(result?.isActive).toBe(false);
      expect(redisService.set).toHaveBeenCalled();
    });
  });

  describe('updateStreak', () => {
    const matchId = 'match123';
    const senderId = 'userA' as UserId;
    const otherUserId = 'userB' as UserId;

    it('increments streak when both users have messaged', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          id: matchId,
          user_a_id: senderId,
          user_b_id: otherUserId,
          streak_count: 6,
          last_message_at: new Date(Date.now() - 20 * 60 * 60 * 1000), // 20 hours ago
        }),
        execute: vi.fn().mockResolvedValue([
          { sender_id: senderId, count: 3 },
          { sender_id: otherUserId, count: 2 },
        ]),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      mockBadgeService.evaluateAndAwardBadges = vi.fn().mockResolvedValue([]);

      const result = await service.updateStreak(matchId, senderId, mockDb as any);

      expect(result.previousStreak).toBe(6);
      expect(result.newStreak).toBe(7);
      expect(result.milestone).toBe(7);
    });

    it('resets streak when 24h window is exceeded', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          id: matchId,
          user_a_id: senderId,
          user_b_id: otherUserId,
          streak_count: 7,
          last_message_at: new Date(Date.now() - 26 * 60 * 60 * 1000), // 26 hours ago
        }),
        execute: vi.fn().mockResolvedValue([
          { sender_id: senderId, count: 1 },
          { sender_id: otherUserId, count: 1 },
        ]),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      const result = await service.updateStreak(matchId, senderId, mockDb as any);

      expect(result.previousStreak).toBe(7);
      expect(result.newStreak).toBe(1); // Reset to 1
      expect(result.milestone).toBeUndefined();
    });

    it('awards badge and sends notification at milestone', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          id: matchId,
          user_a_id: senderId,
          user_b_id: otherUserId,
          streak_count: 13,
          last_message_at: new Date(Date.now() - 20 * 60 * 60 * 1000),
        }),
        execute: vi
          .fn()
          .mockResolvedValueOnce([
            { sender_id: senderId, count: 1 },
            { sender_id: otherUserId, count: 1 },
          ])
          .mockResolvedValueOnce([
            { id: senderId, username: 'UserA' },
            { id: otherUserId, username: 'UserB' },
          ]),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      mockBadgeService.evaluateAndAwardBadges = vi.fn().mockResolvedValue(['badge123']);
      mockNotificationService.sendNotification = vi.fn();

      const result = await service.updateStreak(matchId, senderId, mockDb as any);

      expect(result.milestone).toBe(14);
      expect(result.badgeAwarded).toBeDefined();
      expect(mockNotificationService.sendNotification).toHaveBeenCalledTimes(2);
    });
  });

  describe('checkStreaksForNotifications', () => {
    it('schedules notifications for streaks at risk', async () => {
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([
          {
            id: 'match1',
            user_a_id: 'userA',
            user_b_id: 'userB',
            streak_count: 10,
            last_message_at: new Date(Date.now() - 22.5 * 60 * 60 * 1000),
          },
        ]),
        executeTakeFirst: vi.fn().mockResolvedValue({
          user_a_id: 'userA',
          user_b_id: 'userB',
        }),
      };

      vi.mocked(redisService.get).mockResolvedValue(null);

      await service.checkStreaksForNotifications(mockDb as any);

      expect(redisService.set).toHaveBeenCalledWith('streak_notification:match1', '1', 86400);
    });
  });

  describe('getUserStreaks', () => {
    it('returns active streaks for user', async () => {
      const userId = 'user123' as UserId;

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([
          {
            id: 'match1',
            user_a_id: userId,
            user_b_id: 'userB',
            streak_count: 7,
            last_message_at: new Date(Date.now() - 10 * 60 * 60 * 1000), // 10 hours ago
            conversation_started_at: new Date('2024-01-08'),
          },
          {
            id: 'match2',
            user_a_id: 'userC',
            user_b_id: userId,
            streak_count: 3,
            last_message_at: new Date(Date.now() - 30 * 60 * 60 * 1000), // 30 hours ago
            conversation_started_at: new Date('2024-01-12'),
          },
        ]),
      };

      const streaks = await service.getUserStreaks(userId, mockDb as any);

      expect(streaks).toHaveLength(2);
      expect(streaks[0].currentStreak).toBe(7); // Active
      expect(streaks[0].isActive).toBe(true);
      expect(streaks[1].currentStreak).toBe(0); // Broken
      expect(streaks[1].isActive).toBe(false);
    });
  });
});
