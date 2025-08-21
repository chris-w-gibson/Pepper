import { db } from '../db';
import bcrypt from 'bcryptjs';
import { OTP_LENGTH, OTP_EXPIRY_MINUTES, MAX_OTP_ATTEMPTS } from '@pepper/shared';
import type { UserId, OTPSessionId } from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export class AuthService {
  async generateOTP(): Promise<string> {
    const digits = '0123456789';
    let otp = '';
    for (let i = 0; i < OTP_LENGTH; i++) {
      otp += digits[Math.floor(Math.random() * 10)];
    }
    return otp;
  }

  async createOTPSession(
    identifier: string,
    trx: KyselyDatabase = db,
  ): Promise<{ sessionId: OTPSessionId; otp: string; expiresAt: Date }> {
    const otp = await this.generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    const session = await trx
      .insertInto('otp_sessions')
      .values({
        identifier,
        otp: await bcrypt.hash(otp, 10),
        expires_at: expiresAt,
      })
      .returning(['id', 'expires_at'])
      .executeTakeFirstOrThrow();

    return {
      sessionId: session.id as OTPSessionId,
      otp, // Return plain OTP for sending
      expiresAt: session.expires_at,
    };
  }

  async verifyOTP(
    sessionId: OTPSessionId,
    otp: string,
    trx: KyselyDatabase = db,
  ): Promise<{ isValid: boolean; identifier?: string }> {
    const session = await trx
      .selectFrom('otp_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .where('expires_at', '>', new Date())
      .executeTakeFirst();

    if (!session) {
      return { isValid: false };
    }

    if (session.attempts >= MAX_OTP_ATTEMPTS) {
      return { isValid: false };
    }

    const isValidOTP = await bcrypt.compare(otp, session.otp);

    if (!isValidOTP) {
      await trx
        .updateTable('otp_sessions')
        .set({ attempts: session.attempts + 1 })
        .where('id', '=', sessionId)
        .execute();
      return { isValid: false };
    }

    // Delete the session after successful verification
    await trx.deleteFrom('otp_sessions').where('id', '=', sessionId).execute();

    return { isValid: true, identifier: session.identifier };
  }

  async findUserByIdentifier(
    identifier: string,
    trx: KyselyDatabase = db,
  ): Promise<{ id: UserId; username: string } | null> {
    const user = await trx
      .selectFrom('users')
      .select(['id', 'username'])
      .where((eb) => eb.or([eb('phone_number', '=', identifier), eb('email', '=', identifier)]))
      .executeTakeFirst();

    return user ? { id: user.id as UserId, username: user.username } : null;
  }

  async createUser(
    data: {
      identifier: string;
      identifierType: 'phone' | 'email';
      username: string;
      dateOfBirth: Date;
    },
    trx: KyselyDatabase = db,
  ): Promise<{ id: UserId; username: string }> {
    // Generate unique referral code
    const referralCode = `${data.username.toUpperCase()}${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const userData = {
      username: data.username,
      date_of_birth: data.dateOfBirth,
      referral_code: referralCode,
      ...(data.identifierType === 'phone'
        ? { phone_number: data.identifier }
        : { email: data.identifier }),
    };

    const user = await trx
      .insertInto('users')
      .values(userData)
      .returning(['id', 'username'])
      .executeTakeFirstOrThrow();

    // Create empty profile
    await trx.insertInto('profiles').values({ user_id: user.id }).execute();

    return { id: user.id as UserId, username: user.username };
  }
}
