import { z } from 'zod';
import type { UserId, DatingType } from '@pepper/shared';

// Discovery filters
export const discoveryFiltersSchema = z.object({
  radiusKm: z.number().min(10).max(200).optional(),
  datingTypes: z.array(z.enum(['Active', 'Sincere', 'Fun', 'Chill', 'Undeclared'])).optional(),
  ageRange: z
    .object({
      min: z.number().min(18).max(100),
      max: z.number().min(18).max(100),
    })
    .optional(),
});

export type DiscoveryFiltersRequest = z.infer<typeof discoveryFiltersSchema>;

// Discovery profile
export interface DiscoveryProfile {
  id: UserId;
  username: string;
  datingType: DatingType;
  age: number;
  bio?: string;
  photoUrls: string[];
  interests: string[];
  distance?: number;
  discoveryScore: number;
  isVerified: boolean;
  badges: Array<{ name: string; iconUrl?: string }>;
}

// Get discovery feed
export interface GetDiscoveryFeedResponse {
  profiles: DiscoveryProfile[];
  hasMore: boolean;
  filtersApplied: {
    radiusKm: number;
    datingTypes?: DatingType[];
    ageRange?: { min: number; max: number };
  };
}

// Update location
export const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().optional(),
});

export type UpdateLocationRequest = z.infer<typeof updateLocationSchema>;

export interface UpdateLocationResponse {
  success: boolean;
  lastUpdated: string;
}

// Boost profile (Pepper+ feature)
export const boostProfileSchema = z.object({
  hours: z.number().min(1).max(24).optional(),
});

export type BoostProfileRequest = z.infer<typeof boostProfileSchema>;

export interface BoostProfileResponse {
  success: boolean;
  boostEndTime: string;
}
