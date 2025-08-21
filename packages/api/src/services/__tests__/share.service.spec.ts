import { describe, expect, test, vi, beforeEach } from 'vitest';
import { ShareService } from '../share.service';
import type { UserId } from '@pepper/shared';
import { db } from '../../db';

vi.mock('../../db', () => ({
  db: {
    selectFrom: vi.fn().mockReturnThis(),
    insertInto: vi.fn().mockReturnThis(),
    updateTable: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    returningAll: vi.fn().mockReturnThis(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),
    execute: vi.fn(),
  },
}));

describe('ShareService', () => {
  let shareService: ShareService;
  const mockUserId = 'user123' as UserId;

  beforeEach(() => {
    shareService = new ShareService();
    vi.clearAllMocks();
  });

  describe('getShareContent', () => {
    const mockProfile = {
      username: 'johndoe',
      dating_type: 'Active',
      bio: 'Looking for genuine connections',
      photo_urls: ['https://example.com/photo1.jpg'],
      referral_code: 'JOH12345',
    };

    beforeEach(() => {
      vi.mocked(db.executeTakeFirst).mockResolvedValue(mockProfile);
    });

    test('returns Instagram Story content with sticker', async () => {
      const content = await shareService.getShareContent(mockUserId, 'instagram_story');

      expect(content).toEqual({
        title: '@johndoe on Pepper',
        description: 'Looking for genuine connections',
        hashtags: ['#PepperApp', '#DatingApp', '#FindLove'],
        imageUrl: 'https://example.com/photo1.jpg',
        sticker: {
          type: 'profile_qr',
          username: 'johndoe',
          watermark: 'pepper_logo',
          position: 'bottom_center',
        },
      });
    });

    test('returns TikTok content with pre-filled caption', async () => {
      const content = await shareService.getShareContent(mockUserId, 'tiktok');

      expect(content).toEqual({
        title: '@johndoe on Pepper',
        description: 'Check out my Pepper profile! #PepperApp #Dating #Active',
        hashtags: ['#PepperApp', '#Dating', '#DatingAdvice', '#Single'],
        imageUrl: 'https://example.com/photo1.jpg',
        sticker: undefined,
      });
    });

    test('returns Twitter content with mention', async () => {
      const content = await shareService.getShareContent(mockUserId, 'twitter');

      expect(content).toEqual({
        title: '@johndoe on Pepper',
        description: 'Just joined @PepperDating as a Active! Find me: johndoe 🌶️',
        hashtags: ['#PepperApp', '#Dating', '#NewApp'],
        imageUrl: 'https://example.com/photo1.jpg',
        sticker: undefined,
      });
    });

    test('returns WhatsApp content with referral code', async () => {
      const content = await shareService.getShareContent(mockUserId, 'whatsapp');

      expect(content).toEqual({
        title: 'Hey! Check out my Pepper profile',
        description: "I'm @johndoe on Pepper Dating. Join using my code: JOH12345",
        hashtags: ['#PepperApp'],
        imageUrl: 'https://example.com/photo1.jpg',
        sticker: undefined,
      });
    });

    test('handles missing bio gracefully', async () => {
      vi.mocked(db.executeTakeFirst).mockResolvedValue({
        ...mockProfile,
        bio: null,
      });

      const content = await shareService.getShareContent(mockUserId, 'facebook');

      expect(content.description).toEqual("I'm a Active on Pepper Dating");
    });
  });

  describe('createShareEvent', () => {
    const mockUser = {
      username: 'johndoe',
      referral_code: 'JOH12345',
    };

    const mockShareEvent = {
      id: 'share123',
      link_id: 'link456',
      user_id: mockUserId,
      platform: 'instagram_story' as const,
      share_type: 'profile' as const,
      metadata: {},
      created_at: new Date(),
    };

    beforeEach(() => {
      vi.mocked(db.executeTakeFirstOrThrow)
        .mockResolvedValueOnce(mockUser)
        .mockResolvedValueOnce(mockShareEvent);
    });

    test('creates share event with profile deep link', async () => {
      const result = await shareService.createShareEvent({
        userId: mockUserId,
        platform: 'instagram_story',
        shareType: 'profile',
      });

      expect(result).toEqual({
        shareId: 'share123',
        linkId: 'link456',
        profileUrl: 'pepper://user/johndoe?ref=JOH12345&s=link456',
        webFallbackUrl: 'https://pepper.app/user/johndoe?ref=JOH12345&s=link456',
      });
    });

    test('creates share event with QR code link', async () => {
      const result = await shareService.createShareEvent({
        userId: mockUserId,
        platform: 'instagram_story',
        shareType: 'qr_code',
      });

      expect(result).toEqual({
        shareId: 'share123',
        linkId: 'link456',
        profileUrl: 'pepper://user/johndoe?ref=JOH12345&s=link456',
        webFallbackUrl: 'https://pepper.app/qr/johndoe?ref=JOH12345&s=link456',
      });
    });

    test('includes metadata in share event', async () => {
      const metadata = { campaign: 'summer2024' };

      await shareService.createShareEvent({
        userId: mockUserId,
        platform: 'tiktok',
        shareType: 'profile',
        metadata,
      });

      expect(vi.mocked(db.values)).toHaveBeenCalledWith({
        user_id: mockUserId,
        platform: 'tiktok',
        share_type: 'profile',
        metadata,
      });
    });
  });

  describe('trackShareConversion', () => {
    test('tracks conversion and returns referral info', async () => {
      const mockShareEvent = {
        id: 'user789',
        referral_code: 'REF123',
        share_id: 'share456',
      };

      vi.mocked(db.executeTakeFirst).mockResolvedValue(mockShareEvent);
      vi.mocked(db.execute).mockResolvedValue([]);

      const result = await shareService.trackShareConversion('link123', 'device456');

      expect(result).toEqual({
        referralCode: 'REF123',
        referrerId: 'user789' as UserId,
      });

      expect(vi.mocked(db.updateTable)).toHaveBeenCalledWith('share_events');
    });

    test('returns empty object for invalid link', async () => {
      vi.mocked(db.executeTakeFirst).mockResolvedValue(null);

      const result = await shareService.trackShareConversion('invalid', 'device456');

      expect(result).toEqual({});
    });
  });
});
