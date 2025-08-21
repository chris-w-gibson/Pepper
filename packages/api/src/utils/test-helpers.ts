import jwt from 'jsonwebtoken';

export function generateAuthToken(payload: {
  id: string;
  isVerified?: boolean;
  pepper_plus?: boolean;
}): string {
  return jwt.sign(
    {
      id: payload.id,
      isVerified: payload.isVerified || false,
      pepper_plus: payload.pepper_plus || false,
    },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1d' },
  );
}
