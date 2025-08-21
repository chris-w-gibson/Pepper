import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';
import QRCode from 'qrcode';
import crypto from 'crypto';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface QRCodeData {
  qrCodeUrl: string;
  profileUrl: string;
  shareableUrl: string;
  expiresAt?: Date;
}

export class QRCodeService {
  private readonly BASE_URL = process.env.APP_BASE_URL || 'https://pepper.app';
  private readonly CDN_URL = process.env.CDN_URL || 'https://cdn.pepper.app';
  private readonly QR_CACHE_DURATION_DAYS = 30;

  async generateProfileQRCode(userId: UserId, trx: KyselyDatabase = db): Promise<QRCodeData> {
    // Get user details
    const user = await trx
      .selectFrom('users')
      .select(['username'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    // AC1: URL scheme pepper://user/{username}
    const profileUrl = `pepper://user/${user.username}`;
    const webFallbackUrl = `${this.BASE_URL}/user/${user.username}`;

    // Check if we have a cached QR code
    const cachedQR = await this.getCachedQRCode(userId, user.username, trx);
    if (cachedQR) {
      return cachedQR;
    }

    // Generate new QR code
    const qrData = await this.createQRCode(profileUrl, webFallbackUrl);

    // Store in CDN
    const qrCodeUrl = await this.uploadToCDN(userId, qrData);

    // Cache the QR code URL
    await this.cacheQRCode(userId, user.username, qrCodeUrl, trx);

    return {
      qrCodeUrl,
      profileUrl,
      shareableUrl: webFallbackUrl,
    };
  }

  private async createQRCode(profileUrl: string, fallbackUrl: string): Promise<Buffer> {
    // Create QR code with custom options
    const qrOptions: QRCode.QRCodeToBufferOptions = {
      type: 'png',
      width: 500,
      margin: 2,
      color: {
        dark: '#FF6B6B', // Pepper red
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H', // High error correction for logo overlay
    };

    // Generate QR code that includes both native and web URLs
    const qrData = JSON.stringify({
      native: profileUrl,
      web: fallbackUrl,
    });

    return await QRCode.toBuffer(qrData, qrOptions);
  }

  private async uploadToCDN(userId: UserId, qrData: Buffer): Promise<string> {
    // TODO: Implement actual CDN upload (S3, Cloudinary, etc.)
    // For now, return a mock URL
    const hash = crypto.createHash('md5').update(qrData).digest('hex');
    return `${this.CDN_URL}/qr-codes/${userId}/${hash}.png`;
  }

  private async getCachedQRCode(
    userId: UserId,
    username: string,
    trx: KyselyDatabase = db,
  ): Promise<QRCodeData | null> {
    const cached = await trx
      .selectFrom('user_qr_codes')
      .select(['qr_code_url', 'username', 'created_at'])
      .where('user_id', '=', userId)
      .where('username', '=', username)
      .where(
        'created_at',
        '>',
        new Date(Date.now() - this.QR_CACHE_DURATION_DAYS * 24 * 60 * 60 * 1000),
      )
      .executeTakeFirst();

    if (!cached) {
      return null;
    }

    return {
      qrCodeUrl: cached.qr_code_url,
      profileUrl: `pepper://user/${username}`,
      shareableUrl: `${this.BASE_URL}/user/${username}`,
    };
  }

  private async cacheQRCode(
    userId: UserId,
    username: string,
    qrCodeUrl: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .insertInto('user_qr_codes')
      .values({
        user_id: userId,
        username,
        qr_code_url: qrCodeUrl,
      })
      .onConflict((oc) =>
        oc.column('user_id').doUpdateSet({
          username,
          qr_code_url: qrCodeUrl,
          created_at: new Date(),
        }),
      )
      .execute();
  }

  async handleUsernameChange(
    userId: UserId,
    _oldUsername: string,
    _newUsername: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // AC3: QR regenerates on username change
    // Mark old QR codes as invalid
    await trx
      .updateTable('user_qr_codes')
      .set({
        is_valid: false,
      })
      .where('user_id', '=', userId)
      .where('username', '=', _oldUsername)
      .execute();

    // Old codes will redirect to 404 as per AC3
  }

  async getQRCodeAsBase64(userId: UserId): Promise<string> {
    await this.generateProfileQRCode(userId);

    // Fetch the image from CDN and convert to base64
    // TODO: Implement actual image fetching
    // For now, generate on-the-fly
    const user = await db
      .selectFrom('users')
      .select(['username'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    const profileUrl = `pepper://user/${user.username}`;
    const webFallbackUrl = `${this.BASE_URL}/user/${user.username}`;

    const buffer = await this.createQRCode(profileUrl, webFallbackUrl);
    return `data:image/png;base64,${buffer.toString('base64')}`;
  }

  async getProfileShareData(userId: UserId): Promise<{
    qrCode: QRCodeData;
    shareText: string;
    deepLink: string;
  }> {
    const [qrCode, user] = await Promise.all([
      this.generateProfileQRCode(userId),
      db
        .selectFrom('users')
        .leftJoin('profiles', 'users.id', 'profiles.user_id')
        .select(['users.username', 'users.dating_type', 'profiles.bio'])
        .where('users.id', '=', userId)
        .executeTakeFirstOrThrow(),
    ]);

    const shareText = `Check out my profile on Pepper 🌶️ @${user.username}`;
    const deepLink = `pepper://user/${user.username}`;

    return {
      qrCode,
      shareText,
      deepLink,
    };
  }
}
