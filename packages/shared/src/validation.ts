import { z } from 'zod';

// Phone number validation (basic international format)
export const phoneNumberSchema = z
  .string()
  .regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number format');

// Email validation
export const emailSchema = z.string().email('Invalid email address');

// Username validation
export const usernameSchema = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores');

// Date of birth validation (must be 18+)
export const dateOfBirthSchema = z
  .string()
  .or(z.date())
  .transform((val) => (typeof val === 'string' ? new Date(val) : val))
  .refine((date) => {
    const age = Math.floor((Date.now() - date.getTime()) / 31536000000);
    return age >= 18;
  }, 'Must be at least 18 years old');

// OTP validation
export const otpSchema = z
  .string()
  .length(6, 'OTP must be 6 digits')
  .regex(/^\d+$/, 'OTP must contain only digits');

// Bio validation
export const bioSchema = z.string().max(300, 'Bio must be at most 300 characters').optional();

// Interests validation
export const interestsSchema = z
  .array(z.string().min(1).max(50))
  .max(10, 'Maximum 10 interests allowed');
