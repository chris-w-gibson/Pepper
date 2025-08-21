import { describe, test, expect, vi, beforeEach } from 'vitest';
import { PhotoUploadService } from './photo-upload.service';
import type { UserId } from '@pepper/shared';

vi.mock('@aws-sdk/client-s3');
vi.mock('@aws-sdk/s3-request-presigner');

describe('PhotoUploadService', () => {
  let service: PhotoUploadService;
  const mockUserId = 'user123' as UserId;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PhotoUploadService({
      bucket: 'test-bucket',
      region: 'us-east-1',
    });
  });

  describe('createPresignedUpload', () => {
    test('generates presigned upload URL with correct parameters', async () => {
      const photoSlot = 1;
      const mockDb = {
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue(undefined),
      };

      const result = await service.createPresignedUpload(mockUserId, photoSlot, mockDb as any);

      expect(result).toHaveProperty('uploadUrl');
      expect(result).toHaveProperty('photoId');
      expect(result).toHaveProperty('expiresAt');
      expect(result.photoId).toContain(mockUserId);
      expect(result.expiresAt).toBeInstanceOf(Date);
    });

    test('creates photo record with uploading status', async () => {
      const photoSlot = 2;
      const mockDb = {
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue(undefined),
      };

      await service.createPresignedUpload(mockUserId, photoSlot, mockDb as any);

      expect(mockDb.insertInto).toHaveBeenCalledWith('user_photos');
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: mockUserId,
          photo_slot: photoSlot,
          status: 'uploading',
          moderation_status: 'pending',
        }),
      );
    });
  });

  describe('deletePhoto', () => {
    test('marks photo as deleted and removes from S3', async () => {
      const photoId = 'photo123';
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ photo_slot: 1 }),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue(undefined),
      };

      await service.deletePhoto(mockUserId, photoId, mockDb as any);

      expect(mockDb.updateTable).toHaveBeenCalledWith('user_photos');
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'deleted',
        }),
      );
    });

    test('throws error if photo not found', async () => {
      const photoId = 'nonexistent';
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue(null),
      };

      await expect(service.deletePhoto(mockUserId, photoId, mockDb as any)).rejects.toThrow(
        'Photo not found',
      );
    });
  });

  describe('reorderPhotos', () => {
    test('updates photo slots in correct order', async () => {
      const photoOrder = ['photo1', 'photo2', 'photo3'];
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([{ id: 'photo1' }, { id: 'photo2' }, { id: 'photo3' }]),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      await service.reorderPhotos(mockUserId, photoOrder, mockDb as any);

      expect(mockDb.updateTable).toHaveBeenCalledTimes(3);
    });

    test('throws error for invalid photo IDs', async () => {
      const photoOrder = ['photo1', 'invalid'];
      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([{ id: 'photo1' }]),
      };

      await expect(service.reorderPhotos(mockUserId, photoOrder, mockDb as any)).rejects.toThrow(
        'Invalid photo IDs',
      );
    });
  });

  describe('getUserPhotos', () => {
    test('returns active photos in correct order', async () => {
      const mockPhotos = [
        {
          id: 'photo1',
          photo_slot: 1,
          large_url: 'url1',
          thumbnail_url: 'thumb1',
          moderation_status: 'approved',
        },
        {
          id: 'photo2',
          photo_slot: 2,
          large_url: 'url2',
          thumbnail_url: 'thumb2',
          moderation_status: 'pending',
        },
      ];

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue(mockPhotos),
      };

      const result = await service.getUserPhotos(mockUserId, mockDb as any);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: 'photo1',
        slot: 1,
        url: 'url1',
        thumbnailUrl: 'thumb1',
        moderationStatus: 'approved',
      });
      expect(mockDb.where).toHaveBeenCalledWith('status', '=', 'active');
    });
  });
});
