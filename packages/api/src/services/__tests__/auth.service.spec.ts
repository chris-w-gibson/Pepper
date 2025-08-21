import { describe, it, expect, beforeEach } from 'vitest';
import { AuthService } from '../auth.service';
import { OTP_LENGTH } from '@pepper/shared';

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(() => {
    authService = new AuthService();
  });

  describe('generateOTP', () => {
    it('should generate OTP with correct length', async () => {
      const otp = await authService.generateOTP();
      expect(otp).toHaveLength(OTP_LENGTH);
    });

    it('should generate OTP with only digits', async () => {
      const otp = await authService.generateOTP();
      expect(/^\d+$/.test(otp)).toBe(true);
    });

    it('should generate different OTPs on subsequent calls', async () => {
      const otp1 = await authService.generateOTP();
      const otp2 = await authService.generateOTP();
      const otp3 = await authService.generateOTP();

      // At least one should be different
      expect(otp1 === otp2 && otp2 === otp3).toBe(false);
    });
  });
});
