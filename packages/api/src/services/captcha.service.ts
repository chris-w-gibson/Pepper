import { redisService } from './redis.service';
import crypto from 'crypto';

export interface CaptchaChallenge {
  challengeId: string;
  challengeType: 'recaptcha' | 'turnstile' | 'hcaptcha';
  siteKey: string;
  expiresAt: Date;
}

export interface CaptchaVerificationResult {
  success: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  errorCodes?: string[];
}

export class CaptchaService {
  private readonly RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET_KEY || '';
  private readonly TURNSTILE_SECRET = process.env.CLOUDFLARE_TURNSTILE_SECRET || '';
  private readonly HCAPTCHA_SECRET = process.env.HCAPTCHA_SECRET || '';

  private readonly RECAPTCHA_SITE_KEY = process.env.RECAPTCHA_SITE_KEY || '';
  private readonly TURNSTILE_SITE_KEY = process.env.CLOUDFLARE_TURNSTILE_SITE_KEY || '';
  private readonly HCAPTCHA_SITE_KEY = process.env.HCAPTCHA_SITE_KEY || '';

  private readonly CHALLENGE_TTL = 5 * 60; // 5 minutes
  private readonly VERIFICATION_CACHE_TTL = 60; // 1 minute

  async createChallenge(
    userId: string,
    action: string,
    preferredType: 'recaptcha' | 'turnstile' | 'hcaptcha' = 'turnstile',
  ): Promise<CaptchaChallenge> {
    const challengeId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + this.CHALLENGE_TTL * 1000);

    const challenge = {
      userId,
      action,
      type: preferredType,
      createdAt: new Date(),
      expiresAt,
    };

    const key = `captcha:challenge:${challengeId}`;
    await redisService.set(key, JSON.stringify(challenge), this.CHALLENGE_TTL);

    return {
      challengeId,
      challengeType: preferredType,
      siteKey: this.getSiteKey(preferredType),
      expiresAt,
    };
  }

  async verifyChallenge(
    challengeId: string,
    token: string,
    ipAddress?: string,
  ): Promise<CaptchaVerificationResult> {
    // Check if challenge exists and is valid
    const key = `captcha:challenge:${challengeId}`;
    const challengeData = await redisService.get(key);

    if (!challengeData) {
      return {
        success: false,
        errorCodes: ['challenge-expired'],
      };
    }

    const challenge = JSON.parse(challengeData);

    // Verify with appropriate service
    let result: CaptchaVerificationResult;

    switch (challenge.type) {
      case 'recaptcha':
        result = await this.verifyRecaptcha(token, ipAddress);
        break;
      case 'turnstile':
        result = await this.verifyTurnstile(token, ipAddress);
        break;
      case 'hcaptcha':
        result = await this.verifyHCaptcha(token, ipAddress);
        break;
      default:
        result = { success: false, errorCodes: ['invalid-challenge-type'] };
    }

    if (result.success) {
      // Cache successful verification
      const verificationKey = `captcha:verified:${challenge.userId}:${challenge.action}`;
      await redisService.set(verificationKey, '1', this.VERIFICATION_CACHE_TTL);

      // Delete used challenge
      await redisService.del(key);
    }

    return result;
  }

  async isVerified(userId: string, action: string): Promise<boolean> {
    const key = `captcha:verified:${userId}:${action}`;
    const verified = await redisService.get(key);
    return verified === '1';
  }

  private async verifyRecaptcha(
    token: string,
    ipAddress?: string,
  ): Promise<CaptchaVerificationResult> {
    if (!this.RECAPTCHA_SECRET) {
      console.warn('ReCAPTCHA secret not configured');
      return { success: true }; // Pass in development
    }

    try {
      const params = new URLSearchParams({
        secret: this.RECAPTCHA_SECRET,
        response: token,
      });

      if (ipAddress) {
        params.append('remoteip', ipAddress);
      }

      const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = await response.json();

      return {
        success: data.success,
        score: data.score,
        action: data.action,
        hostname: data.hostname,
        errorCodes: data['error-codes'],
      };
    } catch (error) {
      console.error('ReCAPTCHA verification failed:', error);
      return { success: false, errorCodes: ['network-error'] };
    }
  }

  private async verifyTurnstile(
    token: string,
    ipAddress?: string,
  ): Promise<CaptchaVerificationResult> {
    if (!this.TURNSTILE_SECRET) {
      console.warn('Cloudflare Turnstile secret not configured');
      return { success: true }; // Pass in development
    }

    try {
      const body = {
        secret: this.TURNSTILE_SECRET,
        response: token,
        remoteip: ipAddress,
      };

      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      return {
        success: data.success,
        hostname: data.hostname,
        errorCodes: data['error-codes'],
      };
    } catch (error) {
      console.error('Turnstile verification failed:', error);
      return { success: false, errorCodes: ['network-error'] };
    }
  }

  private async verifyHCaptcha(
    token: string,
    ipAddress?: string,
  ): Promise<CaptchaVerificationResult> {
    if (!this.HCAPTCHA_SECRET) {
      console.warn('hCaptcha secret not configured');
      return { success: true }; // Pass in development
    }

    try {
      const params = new URLSearchParams({
        secret: this.HCAPTCHA_SECRET,
        response: token,
      });

      if (ipAddress) {
        params.append('remoteip', ipAddress);
      }

      const response = await fetch('https://hcaptcha.com/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = await response.json();

      return {
        success: data.success,
        hostname: data.hostname,
        errorCodes: data['error-codes'],
      };
    } catch (error) {
      console.error('hCaptcha verification failed:', error);
      return { success: false, errorCodes: ['network-error'] };
    }
  }

  private getSiteKey(type: 'recaptcha' | 'turnstile' | 'hcaptcha'): string {
    switch (type) {
      case 'recaptcha':
        return this.RECAPTCHA_SITE_KEY;
      case 'turnstile':
        return this.TURNSTILE_SITE_KEY;
      case 'hcaptcha':
        return this.HCAPTCHA_SITE_KEY;
      default:
        return '';
    }
  }

  async clearVerification(userId: string, action?: string): Promise<void> {
    if (action) {
      const key = `captcha:verified:${userId}:${action}`;
      await redisService.del(key);
    } else {
      // Clear all verifications for user
      const pattern = `captcha:verified:${userId}:*`;
      const keys = await redisService.keys(pattern);
      if (keys.length > 0) {
        await redisService.del(...keys);
      }
    }
  }
}
