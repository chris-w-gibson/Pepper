import { z } from 'zod';
import {
  phoneNumberSchema,
  emailSchema,
  usernameSchema,
  dateOfBirthSchema,
  otpSchema,
} from '@pepper/shared';

// Request OTP
export const requestOTPSchema = z.object({
  identifier: z.union([phoneNumberSchema, emailSchema]),
  type: z.enum(['phone', 'email']),
});

export type RequestOTPRequest = z.infer<typeof requestOTPSchema>;

export interface RequestOTPResponse {
  sessionId: string;
  expiresAt: string;
}

// Verify OTP
export const verifyOTPSchema = z.object({
  sessionId: z.string(),
  otp: otpSchema,
});

export type VerifyOTPRequest = z.infer<typeof verifyOTPSchema>;

export interface VerifyOTPResponse {
  isNewUser: boolean;
  token?: string; // JWT token if existing user
  registrationToken?: string; // Temporary token for new user registration
}

// Complete Registration
export const completeRegistrationSchema = z.object({
  registrationToken: z.string(),
  username: usernameSchema,
  dateOfBirth: dateOfBirthSchema,
});

export type CompleteRegistrationRequest = z.infer<typeof completeRegistrationSchema>;

export interface CompleteRegistrationResponse {
  token: string; // JWT token
  user: {
    id: string;
    username: string;
    datingType: 'Undeclared';
    profileCompleteness: number;
  };
}

// Refresh Token
export interface RefreshTokenResponse {
  token: string;
}
