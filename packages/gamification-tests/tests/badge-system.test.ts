import { describe, test, expect, beforeEach } from 'vitest';
import { GamificationTestClient } from '../src/test-client';
import { BadgeType, BadgeTier, UserProgress } from '../src/types';

describe('Badge System Testing', () => {
  let client: GamificationTestClient;
  let testUserId: string;

  beforeEach(async () => {
    client = new GamificationTestClient();
    testUserId = await client.createTestUser({
      firstName: 'BadgeTest',
      age: 26,
      bio: 'Testing badge system'
    });
  });

  describe('Badge Progression System', () => {
    test('should award Bronze Conversation Starter badge', async () => {
      // Start with no badges
      const initialBadges = await client.getUserBadges(testUserId);
      expect(initialBadges.filter(b => b.type === 'conversation-starter')).toHaveLength(0);

      // Send first messages to trigger badge
      for (let i = 0; i < 5; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, 'Hello! How are you?');
      }

      // Should earn Bronze Conversation Starter
      const updatedBadges = await client.getUserBadges(testUserId);
      const conversationBadge = updatedBadges.find(b => b.type === 'conversation-starter');
      
      expect(conversationBadge).toBeDefined();
      expect(conversationBadge?.tier).toBe('bronze');
      expect(conversationBadge?.earnedAt).toBeDefined();
      expect(conversationBadge?.progress).toEqual({ current: 5, required: 5 });
    });

    test('should progress through badge tiers', async () => {
      // Earn Bronze (5 conversations)
      for (let i = 0; i < 5; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, `Message ${i + 1}`);
      }

      let badges = await client.getUserBadges(testUserId);
      let conversationBadge = badges.find(b => b.type === 'conversation-starter');
      expect(conversationBadge?.tier).toBe('bronze');

      // Continue to Silver (20 conversations)
      for (let i = 5; i < 20; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, `Message ${i + 1}`);
      }

      badges = await client.getUserBadges(testUserId);
      conversationBadge = badges.find(b => b.type === 'conversation-starter');
      expect(conversationBadge?.tier).toBe('silver');

      // Continue to Gold (50 conversations)
      for (let i = 20; i < 50; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, `Message ${i + 1}`);
      }

      badges = await client.getUserBadges(testUserId);
      conversationBadge = badges.find(b => b.type === 'conversation-starter');
      expect(conversationBadge?.tier).toBe('gold');

      // Continue to Platinum (100 conversations)
      for (let i = 50; i < 100; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, `Message ${i + 1}`);
      }

      badges = await client.getUserBadges(testUserId);
      conversationBadge = badges.find(b => b.type === 'conversation-starter');
      expect(conversationBadge?.tier).toBe('platinum');
    });

    test('should track First Match badge', async () => {
      // Create mutual like to generate match
      const otherUserId = await client.createTestUser({ firstName: 'Other', age: 25 });
      
      await client.likeUser(testUserId, otherUserId);
      await client.likeUser(otherUserId, testUserId); // Creates match

      // Should earn First Match badge
      const badges = await client.getUserBadges(testUserId);
      const firstMatchBadge = badges.find(b => b.type === 'first-match');
      
      expect(firstMatchBadge).toBeDefined();
      expect(firstMatchBadge?.tier).toBe('bronze');
      expect(firstMatchBadge?.description).toContain('first match');
    });

    test('should award Profile Perfectionist badge', async () => {
      // Complete profile requirements
      await client.updateUserProfile(testUserId, {
        bio: 'Detailed bio with lots of information about myself and interests',
        photos: ['photo1.jpg', 'photo2.jpg', 'photo3.jpg', 'photo4.jpg'],
        interests: ['hiking', 'cooking', 'music', 'travel', 'art', 'fitness'],
        datingTypes: ['serious-relationship'],
        verificationStatus: 'verified'
      });

      // Should earn Profile Perfectionist badge
      const badges = await client.getUserBadges(testUserId);
      const perfectionist = badges.find(b => b.type === 'profile-perfectionist');
      
      expect(perfectionist).toBeDefined();
      expect(perfectionist?.tier).toBe('gold');
    });

    test('should track Pepper Saver badge progression', async () => {
      // Set initial pepper balance
      await client.setPepperBalance(testUserId, 0);

      // Earn peppers through tasks
      for (let i = 0; i < 10; i++) {
        await client.completeDailyTasks(testUserId);
      }

      // Should earn Pepper Saver Bronze (save 5 peppers)
      const badges = await client.getUserBadges(testUserId);
      const saverBadge = badges.find(b => b.type === 'pepper-saver');
      
      expect(saverBadge?.tier).toBe('bronze');

      // Continue earning without spending
      for (let i = 0; i < 20; i++) {
        await client.completeDailyTasks(testUserId);
      }

      const updatedBadges = await client.getUserBadges(testUserId);
      const updatedSaver = updatedBadges.find(b => b.type === 'pepper-saver');
      
      expect(updatedSaver?.tier).toBe('platinum'); // 30 peppers saved
    });
  });

  describe('Special Event Badges', () => {
    test('should award seasonal badges', async () => {
      // Mock Valentine's Day event
      await client.mockSeasonalEvent('valentines-day', {
        startDate: new Date('2024-02-01'),
        endDate: new Date('2024-02-28'),
        badgeRequirement: 'send-love-message'
      });

      // Send special Valentine's message
      const matchId = await client.createTestMatch(testUserId);
      await client.sendMessage(testUserId, matchId, 'Happy Valentine\'s Day! ❤️', {
        messageType: 'special-valentine'
      });

      // Should earn Valentine's Day badge
      const badges = await client.getUserBadges(testUserId);
      const valentinesBadge = badges.find(b => b.type === 'valentines-2024');
      
      expect(valentinesBadge).toBeDefined();
      expect(valentinesBadge?.isLimited).toBe(true);
      expect(valentinesBadge?.eventPeriod).toEqual({
        start: '2024-02-01',
        end: '2024-02-28'
      });
    });

    test('should award community challenge badges', async () => {
      // Mock community challenge
      await client.mockCommunityChallenge('kindness-week', {
        goal: 'Spread kindness in conversations',
        requirement: 'receive-compliment-reactions',
        duration: '7-days'
      });

      // Send kind messages and receive positive reactions
      const matchId = await client.createTestMatch(testUserId);
      await client.sendMessage(testUserId, matchId, 'You have such a beautiful smile!');
      
      // Mock receiving positive reaction
      await client.mockMessageReaction(matchId, 'heart', 'from-match');

      // Should earn Kindness Ambassador badge
      const badges = await client.getUserBadges(testUserId);
      const kindnessBadge = badges.find(b => b.type === 'kindness-ambassador');
      
      expect(kindnessBadge).toBeDefined();
      expect(kindnessBadge?.challengeType).toBe('community');
    });
  });

  describe('Badge Display and Social Features', () => {
    test('should allow badge showcase on profile', async () => {
      // Earn multiple badges
      await client.earnBadge(testUserId, 'conversation-starter', 'gold');
      await client.earnBadge(testUserId, 'profile-perfectionist', 'gold');
      await client.earnBadge(testUserId, 'first-match', 'bronze');
      await client.earnBadge(testUserId, 'pepper-saver', 'silver');

      // Select badges to showcase
      await client.updateProfileBadgeShowcase(testUserId, [
        'conversation-starter',
        'profile-perfectionist',
        'pepper-saver'
      ]);

      // Get public profile view
      const profile = await client.getPublicProfile(testUserId);
      
      expect(profile.showcasedBadges).toHaveLength(3);
      expect(profile.showcasedBadges.map(b => b.type)).toEqual([
        'conversation-starter',
        'profile-perfectionist', 
        'pepper-saver'
      ]);
    });

    test('should track badge rarity and value', async () => {
      // Get badge statistics
      const badgeStats = await client.getBadgeStatistics();
      
      // Common badges should have high earn rates
      const firstMatchStats = badgeStats.find(s => s.type === 'first-match');
      expect(firstMatchStats?.earnRate).toBeGreaterThan(0.8); // 80% of users
      
      // Rare badges should have low earn rates
      const platinumSaverStats = badgeStats.find(
        s => s.type === 'pepper-saver' && s.tier === 'platinum'
      );
      expect(platinumSaverStats?.earnRate).toBeLessThan(0.05); // Less than 5%
      
      // Limited badges should show scarcity
      const valentinesStats = badgeStats.find(s => s.type === 'valentines-2024');
      expect(valentinesStats?.isLimited).toBe(true);
      expect(valentinesStats?.totalEarned).toBeDefined();
    });

    test('should provide badge achievement notifications', async () => {
      // Earn a badge
      await client.earnBadge(testUserId, 'conversation-starter', 'bronze');

      // Should generate notification
      const notifications = await client.getUserNotifications(testUserId);
      const badgeNotification = notifications.find(
        n => n.type === 'badge-earned' && n.badgeType === 'conversation-starter'
      );
      
      expect(badgeNotification).toBeDefined();
      expect(badgeNotification?.title).toContain('Badge Earned!');
      expect(badgeNotification?.message).toContain('Conversation Starter');
      expect(badgeNotification?.message).toContain('Bronze');
    });
  });

  describe('Badge System Edge Cases', () => {
    test('should handle concurrent badge earning', async () => {
      // Perform actions that could trigger multiple badges simultaneously
      const matchId = await client.createTestMatch(testUserId);
      
      // This action might trigger both First Match and Conversation Starter
      await Promise.all([
        client.sendMessage(testUserId, matchId, 'Hello!'),
        client.sendMessage(testUserId, matchId, 'How are you?'),
        client.sendMessage(testUserId, matchId, 'What do you like to do?')
      ]);

      const badges = await client.getUserBadges(testUserId);
      
      // Should handle both badges correctly
      expect(badges.find(b => b.type === 'first-match')).toBeDefined();
      expect(badges.find(b => b.type === 'conversation-starter')).toBeDefined();
    });

    test('should handle badge requirement changes', async () => {
      // Mock badge requirement update
      await client.mockBadgeRequirementChange('conversation-starter', {
        bronze: { old: 5, new: 3 },
        retroactive: true
      });

      // User with 4 messages should now have bronze badge
      for (let i = 0; i < 4; i++) {
        const matchId = await client.createTestMatch(testUserId);
        await client.sendMessage(testUserId, matchId, `Message ${i + 1}`);
      }

      // Should recalculate and award badge
      const badges = await client.getUserBadges(testUserId);
      const conversationBadge = badges.find(b => b.type === 'conversation-starter');
      
      expect(conversationBadge?.tier).toBe('bronze');
    });

    test('should prevent badge gaming/exploitation', async () => {
      // Try to game the system by rapidly creating and deleting messages
      const matchId = await client.createTestMatch(testUserId);
      
      for (let i = 0; i < 10; i++) {
        const messageId = await client.sendMessage(testUserId, matchId, `Spam ${i}`);
        await client.deleteMessage(messageId);
      }

      // Badge progress should not count deleted messages
      const badges = await client.getUserBadges(testUserId);
      const conversationBadge = badges.find(b => b.type === 'conversation-starter');
      
      expect(conversationBadge?.progress.current).toBe(0);
    });

    test('should handle badge data corruption gracefully', async () => {
      // Corrupt badge data
      await client.corruptBadgeData(testUserId, 'conversation-starter');

      // System should recover and recalculate
      const matchId = await client.createTestMatch(testUserId);
      await client.sendMessage(testUserId, matchId, 'Recovery test');

      // Should trigger badge recalculation
      const badges = await client.getUserBadges(testUserId);
      expect(badges).toBeDefined();
      expect(Array.isArray(badges)).toBe(true);
    });
  });
});