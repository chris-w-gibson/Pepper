import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
// import sharp from 'sharp'; // TODO: Implement image processing
import crypto from 'crypto';
import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface PhotoUploadConfig {
  bucket: string;
  region: string;
  cloudfront?: string;
  maxFileSize: number;
  allowedMimeTypes: string[];
}

export interface PhotoProcessingOptions {
  width: number;
  height: number;
  quality: number;
  format: 'jpeg' | 'webp';
}

export interface UploadResult {
  photoId: string;
  url: string;
  thumbnailUrl: string;
  moderationStatus: 'pending' | 'approved' | 'rejected';
}

export interface PresignedUploadData {
  uploadUrl: string;
  photoId: string;
  expiresAt: Date;
}

export class PhotoUploadService {
  private s3Client: S3Client;
  private config: PhotoUploadConfig;

  private readonly PHOTO_SIZES = {
    original: { width: 1920, height: 1920, quality: 90 },
    large: { width: 800, height: 800, quality: 85 },
    medium: { width: 400, height: 400, quality: 80 },
    thumbnail: { width: 150, height: 150, quality: 75 },
  };

  constructor(config?: Partial<PhotoUploadConfig>) {
    this.config = {
      bucket: process.env.S3_BUCKET || 'pepper-photos',
      region: process.env.AWS_REGION || 'us-east-1',
      cloudfront: process.env.CLOUDFRONT_URL,
      maxFileSize: 10 * 1024 * 1024, // 10MB
      allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
      ...config,
    };

    this.s3Client = new S3Client({
      region: this.config.region,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }

  async createPresignedUpload(
    userId: UserId,
    photoSlot: number,
    trx: KyselyDatabase = db,
  ): Promise<PresignedUploadData> {
    const photoId = this.generatePhotoId(userId);
    const key = this.getPhotoKey(userId, photoId, 'original');

    // Create photo record in pending state
    await trx
      .insertInto('user_photos')
      .values({
        id: photoId,
        user_id: userId,
        photo_slot: photoSlot,
        status: 'uploading',
        moderation_status: 'pending',
      })
      .execute();

    // Generate presigned URL for direct upload
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: key,
      ContentType: 'image/jpeg',
      Metadata: {
        userId,
        photoId,
        uploadedAt: new Date().toISOString(),
      },
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 3600, // 1 hour
    });

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1);

    return {
      uploadUrl,
      photoId,
      expiresAt,
    };
  }

  async processUploadedPhoto(
    userId: UserId,
    photoId: string,
    trx: KyselyDatabase = db,
  ): Promise<UploadResult> {
    try {
      // Download original from S3
      const originalKey = this.getPhotoKey(userId, photoId, 'original');
      const originalUrl = this.getPhotoUrl(originalKey);

      // Process different sizes
      const processedUrls = await this.processPhotoSizes(userId, photoId);

      // Update photo record
      await trx
        .updateTable('user_photos')
        .set({
          status: 'active',
          original_url: originalUrl,
          large_url: processedUrls.large,
          medium_url: processedUrls.medium,
          thumbnail_url: processedUrls.thumbnail,
          processed_at: new Date(),
        })
        .where('id', '=', photoId)
        .execute();

      // Queue for moderation
      await this.queueForModeration(photoId, originalUrl, trx);

      return {
        photoId,
        url: processedUrls.large,
        thumbnailUrl: processedUrls.thumbnail,
        moderationStatus: 'pending',
      };
    } catch (error) {
      // Mark upload as failed
      await trx
        .updateTable('user_photos')
        .set({
          status: 'failed',
          metadata: { error: error.message },
        })
        .where('id', '=', photoId)
        .execute();

      throw error;
    }
  }

  private async processPhotoSizes(
    userId: UserId,
    photoId: string,
  ): Promise<Record<string, string>> {
    const urls: Record<string, string> = {};

    // TODO: Implement actual image processing with sharp
    // For now, return mock URLs
    for (const [size] of Object.entries(this.PHOTO_SIZES)) {
      if (size === 'original') continue;

      const key = this.getPhotoKey(userId, photoId, size);
      urls[size] = this.getPhotoUrl(key);

      // In production, you would:
      // 1. Download original from S3
      // 2. Process with sharp according to options
      // 3. Upload processed version to S3
    }

    return urls;
  }

  async deletePhoto(userId: UserId, photoId: string, trx: KyselyDatabase = db): Promise<void> {
    // Get photo details
    const photo = await trx
      .selectFrom('user_photos')
      .select(['photo_slot'])
      .where('id', '=', photoId)
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!photo) {
      throw new Error('Photo not found');
    }

    // Delete from S3
    const deletePromises = ['original', 'large', 'medium', 'thumbnail'].map((size) => {
      const key = this.getPhotoKey(userId, photoId, size);
      return this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
        }),
      );
    });

    await Promise.all(deletePromises);

    // Mark as deleted in database
    await trx
      .updateTable('user_photos')
      .set({
        status: 'deleted',
        deleted_at: new Date(),
      })
      .where('id', '=', photoId)
      .execute();
  }

  async reorderPhotos(
    userId: UserId,
    photoOrder: string[],
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Validate all photos belong to user
    const userPhotos = await trx
      .selectFrom('user_photos')
      .select('id')
      .where('user_id', '=', userId)
      .where('status', '=', 'active')
      .execute();

    const userPhotoIds = userPhotos.map((p) => p.id);
    const invalidIds = photoOrder.filter((id) => !userPhotoIds.includes(id));

    if (invalidIds.length > 0) {
      throw new Error('Invalid photo IDs');
    }

    // Update photo slots
    const updates = photoOrder.map((photoId, index) =>
      trx
        .updateTable('user_photos')
        .set({ photo_slot: index + 1 })
        .where('id', '=', photoId)
        .execute(),
    );

    await Promise.all(updates);
  }

  private async queueForModeration(
    photoId: string,
    photoUrl: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .insertInto('moderation_queue')
      .values({
        photo_id: photoId,
        photo_url: photoUrl,
        queued_at: new Date(),
        status: 'pending',
      })
      .execute();
  }

  private generatePhotoId(userId: UserId): string {
    const timestamp = Date.now();
    const random = crypto.randomBytes(4).toString('hex');
    return `${userId}-${timestamp}-${random}`;
  }

  private getPhotoKey(userId: UserId, photoId: string, size: string): string {
    return `users/${userId}/photos/${photoId}/${size}.jpg`;
  }

  private getPhotoUrl(key: string): string {
    if (this.config.cloudfront) {
      return `${this.config.cloudfront}/${key}`;
    }
    return `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${key}`;
  }

  async getUserPhotos(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<
    Array<{
      id: string;
      slot: number;
      url: string;
      thumbnailUrl: string;
      moderationStatus: string;
    }>
  > {
    const photos = await trx
      .selectFrom('user_photos')
      .select(['id', 'photo_slot', 'large_url', 'thumbnail_url', 'moderation_status'])
      .where('user_id', '=', userId)
      .where('status', '=', 'active')
      .orderBy('photo_slot', 'asc')
      .execute();

    return photos.map((photo) => ({
      id: photo.id,
      slot: photo.photo_slot,
      url: photo.large_url,
      thumbnailUrl: photo.thumbnail_url,
      moderationStatus: photo.moderation_status,
    }));
  }
}
