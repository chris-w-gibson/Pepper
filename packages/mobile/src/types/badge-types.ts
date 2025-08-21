import type { BadgeSeriesId, UserId, BadgeId } from '@pepper/shared';

export interface BadgeSeries {
  id: BadgeSeriesId;
  slug: string;
  name: string;
  description: string;
  is_mystery: boolean;
  icon_url: string;
  animated_icon_url: string | null;
  fx_config: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface BadgeSeriesDefinition {
  series_id: BadgeSeriesId;
  season_id: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  max_supply: number;
  allocation_method: 'fixed' | 'dynamic' | 'booster' | 'mixed';
  seasonal_theme: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface UserBadge {
  id: BadgeId;
  user_id: UserId;
  series_id: BadgeSeriesId;
  season_id: string;
  tier: number;
  progress_value: number;
  is_decayed: boolean;
  obtained_at: Date;
  last_activity_at: Date;
  created_at: Date;
  updated_at: Date;
}
