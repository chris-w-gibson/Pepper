import { z } from 'zod';
import { bioSchema, interestsSchema } from '@pepper/shared';
import type { Profile, DatingType } from '@pepper/shared';

// Get profile
export interface GetProfileResponse {
  profile: Profile & {
    username: string;
    datingType: DatingType;
    profileCompleteness: number;
    pepperBalance: number;
    isVerified: boolean;
  };
}

// Update profile
export const updateProfileSchema = z.object({
  bio: bioSchema.optional(),
  interests: interestsSchema.optional(),
  photoUrls: z.array(z.string().url()).max(6).optional(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().optional(),
    })
    .optional(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileSchema>;

export interface UpdateProfileResponse {
  success: boolean;
  profileCompleteness: number;
}

// Upload photo
export interface UploadPhotoResponse {
  photoUrl: string;
  photoUrls: string[];
}

// Delete photo
export const deletePhotoSchema = z.object({
  photoUrl: z.string().url(),
});

export type DeletePhotoRequest = z.infer<typeof deletePhotoSchema>;

export interface DeletePhotoResponse {
  success: boolean;
  photoUrls: string[];
}
