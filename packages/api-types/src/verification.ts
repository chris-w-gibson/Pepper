import { z } from 'zod';

// Request schemas
export const startVerificationSchema = z.object({
  verificationType: z.enum(['drivers_license', 'passport', 'id_card']),
  frontImageUrl: z.string().url(),
  backImageUrl: z.string().url().optional(),
  selfieImageUrl: z.string().url(),
});

export const processOCRSchema = z.object({
  verificationId: z.string().uuid(),
  documentNumber: z.string().optional(),
  fullName: z.string().optional(),
  dateOfBirth: z.string().optional(), // ISO date string
  expiryDate: z.string().optional(), // ISO date string
  confidence: z.number().min(0).max(1),
});

export const processFaceMatchSchema = z.object({
  verificationId: z.string().uuid(),
  isMatch: z.boolean(),
  confidence: z.number().min(0).max(1),
  livenessCheckPassed: z.boolean(),
});

export const manualReviewSchema = z.object({
  verificationId: z.string().uuid(),
  approved: z.boolean(),
  notes: z.string().min(1).max(500),
  rejectionReason: z.string().optional(),
});

// Response schemas
export const verificationStatusSchema = z.object({
  id: z.string().uuid().optional(),
  status: z.enum(['pending', 'processing', 'approved', 'rejected', 'manual_review']).optional(),
  rejectionReason: z.string().optional(),
  isVerified: z.boolean(),
});

export const pendingVerificationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(),
  verificationType: z.string(),
  createdAt: z.string(),
  frontImageUrl: z.string().url(),
  selfieImageUrl: z.string().url(),
});

// Type exports
export type StartVerificationRequest = z.infer<typeof startVerificationSchema>;
export type ProcessOCRRequest = z.infer<typeof processOCRSchema>;
export type ProcessFaceMatchRequest = z.infer<typeof processFaceMatchSchema>;
export type ManualReviewRequest = z.infer<typeof manualReviewSchema>;
export type VerificationStatusResponse = z.infer<typeof verificationStatusSchema>;
export type PendingVerificationResponse = z.infer<typeof pendingVerificationSchema>;
