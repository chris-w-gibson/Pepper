import { Type, Static } from '@sinclair/typebox';

// Auth request schemas
export const SendOTPSchema = Type.Object({
  phoneNumber: Type.String({ pattern: '^\\+[1-9]\\d{1,14}$' }),
  type: Type.Union([Type.Literal('sms'), Type.Literal('voice')], { default: 'sms' })
});

export const VerifyOTPSchema = Type.Object({
  phoneNumber: Type.String({ pattern: '^\\+[1-9]\\d{1,14}$' }),
  code: Type.String({ minLength: 4, maxLength: 8 }),
  deviceInfo: Type.Optional(Type.Object({
    platform: Type.String(),
    version: Type.String(),
    deviceId: Type.String()
  }))
});

export const RefreshTokenSchema = Type.Object({
  refreshToken: Type.String({ minLength: 1 })
});

// Auth response schemas
export const OTPResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  expiresAt: Type.String({ format: 'date-time' }),
  remainingAttempts: Type.Number({ minimum: 0, maximum: 5 })
});

export const AuthResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
  expiresIn: Type.Number({ minimum: 1 }),
  user: Type.Object({
    id: Type.String(),
    phoneNumber: Type.String(),
    isNewUser: Type.Boolean(),
    profileComplete: Type.Boolean(),
    verificationStatus: Type.Union([
      Type.Literal('pending'),
      Type.Literal('verified'),
      Type.Literal('rejected')
    ])
  })
});

export const LogoutResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String()
});

// Error schemas
export const AuthErrorSchema = Type.Object({
  error: Type.String(),
  message: Type.String(),
  code: Type.Union([
    Type.Literal('INVALID_PHONE'),
    Type.Literal('INVALID_OTP'),
    Type.Literal('OTP_EXPIRED'),
    Type.Literal('TOO_MANY_ATTEMPTS'),
    Type.Literal('ACCOUNT_LOCKED'),
    Type.Literal('INVALID_TOKEN')
  ]),
  details: Type.Optional(Type.Record(Type.String(), Type.Any()))
});

// Type exports
export type SendOTPRequest = Static<typeof SendOTPSchema>;
export type VerifyOTPRequest = Static<typeof VerifyOTPSchema>;
export type RefreshTokenRequest = Static<typeof RefreshTokenSchema>;
export type OTPResponse = Static<typeof OTPResponseSchema>;
export type AuthResponse = Static<typeof AuthResponseSchema>;
export type LogoutResponse = Static<typeof LogoutResponseSchema>;
export type AuthError = Static<typeof AuthErrorSchema>;