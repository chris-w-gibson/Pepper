import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface IDVerificationData {
  userId: UserId;
  verificationType: 'drivers_license' | 'passport' | 'id_card';
  frontImageUrl: string;
  backImageUrl?: string;
  selfieImageUrl: string;
}

export interface OCRResult {
  documentNumber?: string;
  fullName?: string;
  dateOfBirth?: Date;
  expiryDate?: Date;
  confidence: number;
}

export interface FaceMatchResult {
  isMatch: boolean;
  confidence: number;
  livenessCheckPassed: boolean;
}

export class VerificationService {
  async createVerification(
    data: IDVerificationData,
    trx: KyselyDatabase = db,
  ): Promise<{ id: string; status: string }> {
    const verification = await trx
      .insertInto('id_verifications')
      .values({
        user_id: data.userId,
        verification_type: data.verificationType,
        front_image_url: data.frontImageUrl,
        back_image_url: data.backImageUrl,
        selfie_image_url: data.selfieImageUrl,
        status: 'pending',
      })
      .returning(['id', 'status'])
      .executeTakeFirstOrThrow();

    return verification;
  }

  async processOCR(
    verificationId: string,
    ocrResult: OCRResult,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('id_verifications')
      .set({
        document_number: ocrResult.documentNumber,
        full_name: ocrResult.fullName,
        date_of_birth: ocrResult.dateOfBirth,
        expiry_date: ocrResult.expiryDate,
        ocr_confidence: ocrResult.confidence,
        status: 'processing',
      })
      .where('id', '=', verificationId)
      .execute();
  }

  async processFaceMatch(
    verificationId: string,
    faceMatchResult: FaceMatchResult,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    const minFaceMatchConfidence = 0.9;

    await trx
      .updateTable('id_verifications')
      .set({
        face_match_confidence: faceMatchResult.confidence,
        liveness_check_passed: faceMatchResult.livenessCheckPassed,
        status:
          faceMatchResult.isMatch &&
          faceMatchResult.confidence >= minFaceMatchConfidence &&
          faceMatchResult.livenessCheckPassed
            ? 'approved'
            : 'manual_review',
      })
      .where('id', '=', verificationId)
      .execute();
  }

  async getVerificationStatus(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{
    id?: string;
    status?: string;
    rejectionReason?: string;
    isVerified: boolean;
  }> {
    const verification = await trx
      .selectFrom('id_verifications')
      .select(['id', 'status', 'rejection_reason'])
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    if (!verification) {
      return { isVerified: false };
    }

    return {
      id: verification.id,
      status: verification.status,
      rejectionReason: verification.rejection_reason || undefined,
      isVerified: verification.status === 'approved',
    };
  }

  async manualReview(
    verificationId: string,
    reviewerId: UserId,
    approved: boolean,
    notes: string,
    rejectionReason?: string,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('id_verifications')
      .set({
        status: approved ? 'approved' : 'rejected',
        review_notes: notes,
        reviewed_by: reviewerId,
        reviewed_at: new Date(),
        rejection_reason: rejectionReason,
      })
      .where('id', '=', verificationId)
      .execute();
  }

  async getPendingVerifications(
    limit: number = 50,
    trx: KyselyDatabase = db,
  ): Promise<
    Array<{
      id: string;
      userId: UserId;
      verificationType: string;
      createdAt: Date;
      frontImageUrl: string;
      selfieImageUrl: string;
    }>
  > {
    const verifications = await trx
      .selectFrom('id_verifications')
      .select([
        'id',
        'user_id',
        'verification_type',
        'created_at',
        'front_image_url',
        'selfie_image_url',
      ])
      .where('status', 'in', ['pending', 'manual_review'])
      .orderBy('created_at', 'asc')
      .limit(limit)
      .execute();

    return verifications.map((v) => ({
      id: v.id,
      userId: v.user_id as UserId,
      verificationType: v.verification_type,
      createdAt: v.created_at,
      frontImageUrl: v.front_image_url,
      selfieImageUrl: v.selfie_image_url,
    }));
  }

  async checkMinorStatus(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{ isMinor: boolean; age?: number }> {
    const log = await trx
      .selectFrom('age_verification_logs')
      .select(['is_minor', 'age_at_verification'])
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    if (!log) {
      return { isMinor: false };
    }

    return {
      isMinor: log.is_minor,
      age: log.age_at_verification,
    };
  }
}
