import type { ColumnType } from 'kysely';

export type Generated<T> =
  T extends ColumnType<infer S, infer I, infer U>
    ? ColumnType<S, I | undefined, U>
    : ColumnType<T, T | undefined, T>;

export type Timestamp = ColumnType<Date, Date | string, Date | string>;

export type DatingType = 'Active' | 'Sincere' | 'Fun' | 'Chill' | 'Undeclared';

export interface Database {
  users: UsersTable;
  otp_sessions: OtpSessionsTable;
  profiles: ProfilesTable;
  badges: BadgesTable;
  user_badges: UserBadgesTable;
  pepper_transactions: PepperTransactionsTable;
  follows: FollowsTable;
  matches: MatchesTable;
  conversations: ConversationsTable;
  messages: MessagesTable;
  spice_messages: SpiceMessagesTable;
  message_reactions: MessageReactionsTable;
  id_verifications: IdVerificationsTable;
  age_verification_logs: AgeVerificationLogsTable;
  reviews: ReviewsTable;
  review_flags: ReviewFlagsTable;
  review_badges: ReviewBadgesTable;
  moderation_queue: ModerationQueueTable;
  user_reports: UserReportsTable;
  user_sanctions: UserSanctionsTable;
  photo_moderation: PhotoModerationTable;
  user_blocks: UserBlocksTable;
  pepper_plus_subscriptions: PepperPlusSubscriptionsTable;
  profile_views: ProfileViewsTable;
  user_qr_codes: UserQRCodesTable;
  share_events: ShareEventsTable;
  referrals: ReferralsTable;
  referral_monthly_stats: ReferralMonthlyStatsTable;
  analytics_events: AnalyticsEventsTable;
  push_tokens: PushTokensTable;
  user_photos: UserPhotosTable;
  purchase_receipts: PurchaseReceiptsTable;
  feature_usage: FeatureUsageTable;
  profile_boosts: ProfileBoostsTable;
  // Badge V2 tables
  badge_series: BadgeSeriesTable;
  badge_tiers: BadgeTiersTable;
  badge_seasons: BadgeSeasonsTable;
  seasonal_badges: SeasonalBadgesTable;
  user_badge_progress: UserBadgeProgressTable;
  mystery_boosters: MysteryBoostersTable;
  badge_decay_logs: BadgeDecayLogsTable;
  badge_criteria: BadgeCriteriaTable;
  // Personality Engine V2 tables
  user_personas: UserPersonasTable;
  quiz_versions: QuizVersionsTable;
  adaptive_quiz_sessions: AdaptiveQuizSessionsTable;
  persona_evolution_history: PersonaEvolutionHistoryTable;
  persona_journey_milestones: PersonaJourneyMilestonesTable;
  persona_content: PersonaContentTable;
  persona_cards: PersonaCardsTable;
  persona_review_schedule: PersonaReviewScheduleTable;
  persona_compatibility: PersonaCompatibilityTable;
}

export interface UsersTable {
  id: Generated<string>;
  phone_number: string | null;
  email: string | null;
  username: string;
  date_of_birth: Timestamp;
  is_verified: Generated<boolean>;
  dating_type: Generated<DatingType>;
  profile_completeness: Generated<number>;
  pepper_balance: Generated<number>;
  follower_count: Generated<number>;
  following_count: Generated<number>;
  notification_preferences: Generated<Record<string, boolean>>;
  average_rating: Generated<number>;
  total_reviews: Generated<number>;
  is_suspended: Generated<boolean>;
  suspended_until: Timestamp | null;
  suspension_count: Generated<number>;
  last_active_at: Generated<Timestamp>;
  trust_score: Generated<number>;
  is_pepper_plus: Generated<boolean>;
  pepper_plus_expires_at: Timestamp | null;
  discovery_boost_until: Timestamp | null;
  referral_code: string;
  referred_by: string | null;
  referral_link_clicked_at: Timestamp | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface OtpSessionsTable {
  id: Generated<string>;
  identifier: string;
  otp: string;
  attempts: Generated<number>;
  expires_at: Timestamp;
  created_at: Generated<Timestamp>;
}

export interface ProfilesTable {
  user_id: string;
  bio: string | null;
  photo_urls: string[] | null;
  interests: string[] | null;
  location_lat: number | null;
  location_lng: number | null;
  location_accuracy: number | null;
  location_source: string | null;
  location_updated_at: Timestamp | null;
  discovery_filters: string | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface BadgesTable {
  id: Generated<string>;
  name: string;
  description: string;
  icon_url: string | null;
  criteria_type: string;
  criteria_threshold: number;
  created_at: Generated<Timestamp>;
}

export interface UserBadgesTable {
  user_id: string;
  badge_id: string;
  awarded_at: Generated<Timestamp>;
  revoked_at: Timestamp | null;
}

// Badge V2 tables
export interface BadgeSeriesTable {
  id: Generated<string>;
  series_key: string;
  display_name: string;
  description: string;
  category: string;
  base_icon_url: string | null;
  created_at: Generated<Timestamp>;
}

export interface BadgeTiersTable {
  id: Generated<string>;
  series_id: string;
  tier_level: number;
  tier_name: string;
  display_name: string;
  criteria_threshold: number;
  icon_url: string | null;
  animation_url: string | null;
  color_hex: string;
  created_at: Generated<Timestamp>;
}

export interface BadgeSeasonsTable {
  id: Generated<string>;
  season_code: string;
  display_name: string;
  description: string | null;
  start_date: Timestamp;
  end_date: Timestamp;
  is_active: Generated<boolean>;
  created_at: Generated<Timestamp>;
}

export interface SeasonalBadgesTable {
  series_id: string;
  season_id: string;
  bonus_multiplier: Generated<string>; // Decimal as string
}

export interface UserBadgeProgressTable {
  user_id: string;
  series_id: string;
  current_tier: Generated<number>;
  current_progress: Generated<number>;
  tier_achieved_at: Timestamp[] | null;
  last_activity_at: Generated<Timestamp>;
  decay_warning_sent_at: Timestamp | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface MysteryBoostersTable {
  id: Generated<string>;
  user_id: string;
  booster_type: string;
  boost_value: string; // Decimal as string
  granted_at: Generated<Timestamp>;
  expires_at: Timestamp;
  consumed_at: Timestamp | null;
  source: string | null;
}

export interface BadgeDecayLogsTable {
  id: Generated<string>;
  user_id: string;
  series_id: string;
  from_tier: number;
  to_tier: number;
  decay_reason: string;
  decayed_at: Generated<Timestamp>;
}

export interface BadgeCriteriaTable {
  id: Generated<string>;
  series_id: string;
  criteria_type: string;
  criteria_key: string;
  criteria_operator: string;
  decay_trigger: Generated<boolean>;
  created_at: Generated<Timestamp>;
}

export interface PepperTransactionsTable {
  id: Generated<string>;
  user_id: string;
  type: 'credit' | 'debit';
  amount: number;
  category: 'daily_task' | 'spice_up' | 'refund' | 'referral' | 'milestone' | 'purchase';
  description: string;
  metadata: string | null;
  balance_after: number;
  created_at: Generated<Timestamp>;
}

export interface FollowsTable {
  follower_id: string;
  following_id: string;
  created_at: Generated<Timestamp>;
  unfollowed_at: Timestamp | null;
  is_super_like: Generated<boolean>;
}

export interface MatchesTable {
  id: Generated<string>;
  user_a_id: string;
  user_b_id: string;
  matched_at: Generated<Timestamp>;
  unmatched_at: Timestamp | null;
  conversation_started_at: Timestamp | null;
  streak_count: Generated<number>;
  last_message_at: Timestamp | null;
}

export interface ConversationsTable {
  id: Generated<string>;
  match_id: string;
  created_at: Generated<Timestamp>;
  last_message_at: Timestamp | null;
  message_count: Generated<number>;
}

export interface MessagesTable {
  id: Generated<string>;
  conversation_id: string | null;
  sender_id: string;
  content: string;
  created_at: Generated<Timestamp>;
  read_at: Timestamp | null;
  edited_at: Timestamp | null;
  deleted_at: Timestamp | null;
}

export interface SpiceMessagesTable {
  id: Generated<string>;
  sender_id: string;
  recipient_id: string;
  content: string;
  pepper_cost: Generated<number>;
  created_at: Generated<Timestamp>;
  expires_at: Timestamp;
  responded_at: Timestamp | null;
  refunded_at: Timestamp | null;
  transaction_id: string | null;
}

export interface MessageReactionsTable {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: Generated<Timestamp>;
}

export type VerificationStatus =
  | 'pending'
  | 'processing'
  | 'approved'
  | 'rejected'
  | 'manual_review';
export type VerificationType = 'drivers_license' | 'passport' | 'id_card';

export interface IdVerificationsTable {
  id: Generated<string>;
  user_id: string;
  status: Generated<VerificationStatus>;
  verification_type: VerificationType;
  document_number: string | null;
  full_name: string | null;
  date_of_birth: Timestamp | null;
  expiry_date: Timestamp | null;
  front_image_url: string;
  back_image_url: string | null;
  selfie_image_url: string;
  ocr_confidence: number | null;
  face_match_confidence: number | null;
  liveness_check_passed: Generated<boolean>;
  review_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: Timestamp | null;
  rejection_reason: string | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface AgeVerificationLogsTable {
  id: Generated<string>;
  user_id: string;
  verification_id: string | null;
  age_at_verification: number;
  is_minor: boolean;
  blocked_reason: string | null;
  created_at: Generated<Timestamp>;
}

export type ReviewStatus = 'active' | 'flagged' | 'removed' | 'hidden';

export interface ReviewsTable {
  id: Generated<string>;
  reviewer_id: string;
  reviewed_user_id: string;
  match_id: string;
  conversation_id: string;
  rating: number;
  comment: string | null;
  total_messages_exchanged: Generated<number>;
  conversation_duration_days: Generated<number>;
  had_in_person_meeting: Generated<boolean>;
  is_verified_interaction: Generated<boolean>;
  proximity_verified_at: Timestamp | null;
  status: Generated<ReviewStatus>;
  flagged_reason: string | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export type ReviewFlagReason =
  | 'harassment'
  | 'false_information'
  | 'spam'
  | 'inappropriate'
  | 'other';

export interface ReviewFlagsTable {
  id: Generated<string>;
  review_id: string;
  flagger_id: string;
  reason: ReviewFlagReason;
  details: string | null;
  created_at: Generated<Timestamp>;
}

export interface ReviewBadgesTable {
  badge_id: string;
  min_reviews: Generated<number>;
  min_average_rating: Generated<number>;
  review_type: string | null;
}

export type ModerationContentType = 'review' | 'profile_photo' | 'message' | 'user_report';
export type ModerationStatus = 'pending' | 'in_review' | 'resolved' | 'escalated';
export type ModerationPriority = 'low' | 'normal' | 'high' | 'urgent';
export type ModerationResolution =
  | 'no_action'
  | 'warning_issued'
  | 'content_removed'
  | 'user_suspended'
  | 'user_banned';

export interface ModerationQueueTable {
  id: Generated<string>;
  content_type: ModerationContentType;
  content_id: string;
  reporter_id: string | null;
  reason: string;
  details: string | null;
  severity_score: Generated<number>;
  status: Generated<ModerationStatus>;
  priority: Generated<ModerationPriority>;
  resolution: ModerationResolution | null;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: Timestamp | null;
  ai_flagged: Generated<boolean>;
  ai_confidence: number | null;
  ai_categories: Record<string, number> | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export type ReportType =
  | 'harassment'
  | 'fake_profile'
  | 'inappropriate_content'
  | 'spam'
  | 'underage'
  | 'other';
export type ReportContextType = 'message' | 'profile' | 'review' | 'spice_message';
export type ReportStatus = 'pending' | 'investigating' | 'resolved' | 'dismissed';

export interface UserReportsTable {
  id: Generated<string>;
  reporter_id: string;
  reported_user_id: string;
  report_type: ReportType;
  context_type: ReportContextType | null;
  context_id: string | null;
  description: string;
  screenshot_urls: string[] | null;
  message_ids: string[] | null;
  device_info: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  status: Generated<ReportStatus>;
  created_at: Generated<Timestamp>;
}

export type SanctionType =
  | 'warning'
  | 'temporary_suspension'
  | 'permanent_ban'
  | 'feature_restriction';
export type AppealStatus = 'not_appealed' | 'pending' | 'granted' | 'denied';

export interface UserSanctionsTable {
  id: Generated<string>;
  user_id: string;
  sanction_type: SanctionType;
  reason: string;
  related_report_ids: string[] | null;
  starts_at: Generated<Timestamp>;
  ends_at: Timestamp | null;
  restricted_features: Record<string, boolean> | null;
  issued_by: string;
  issued_at: Generated<Timestamp>;
  appeal_notes: string | null;
  appeal_status: AppealStatus | null;
  appeal_reviewed_by: string | null;
  appeal_reviewed_at: Timestamp | null;
}

export type ManualReviewStatus = 'pending' | 'approved' | 'rejected';

export interface PhotoModerationTable {
  id: Generated<string>;
  user_id: string;
  photo_url: string;
  ai_provider: string | null;
  nudity_score: number | null;
  violence_score: number | null;
  explicit_score: number | null;
  face_count: number | null;
  manual_review_required: Generated<boolean>;
  manual_review_status: ManualReviewStatus | null;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: Timestamp | null;
  created_at: Generated<Timestamp>;
}

export interface UserBlocksTable {
  id: Generated<string>;
  blocker_id: string;
  blocked_id: string;
  reason: string | null;
  created_at: Generated<Timestamp>;
  unblocked_at: Timestamp | null;
}

export type SubscriptionStatus = 'active' | 'cancelled' | 'expired' | 'trial' | 'refunded';
export type SubscriptionPlatform = 'apple' | 'google';
export type SubscriptionPlanType = 'monthly' | 'annual';

export interface PepperPlusSubscriptionsTable {
  id: Generated<string>;
  user_id: string;
  plan_type: SubscriptionPlanType;
  status: Generated<SubscriptionStatus>;
  start_date: Generated<Timestamp>;
  end_date: Timestamp;
  current_period_end: Timestamp | null;
  price: number;
  currency: Generated<string>;
  is_trial: Generated<boolean>;
  platform: SubscriptionPlatform;
  purchase_token: string | null;
  transaction_id: string;
  original_transaction_id: string | null;
  cancelled_at: Timestamp | null;
  refunded_at: Timestamp | null;
  expired_at: Timestamp | null;
  renewal_failed: Generated<boolean>;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface ProfileViewsTable {
  id: Generated<string>;
  viewer_id: string;
  viewed_user_id: string;
  viewed_at: Generated<Timestamp>;
}

export interface UserQRCodesTable {
  id: Generated<string>;
  user_id: string;
  username: string;
  qr_code_url: string;
  is_valid: Generated<boolean>;
  created_at: Generated<Timestamp>;
}

export type SharePlatform =
  | 'instagram_story'
  | 'tiktok'
  | 'twitter'
  | 'whatsapp'
  | 'facebook'
  | 'snapchat'
  | 'linkedin'
  | 'sms'
  | 'email'
  | 'other';

export type ShareType = 'profile' | 'qr_code' | 'deep_link';

export interface ShareEventsTable {
  id: Generated<string>;
  user_id: string;
  platform: SharePlatform;
  share_type: ShareType;
  link_id: Generated<string>;
  metadata: Generated<Record<string, any>>;
  created_at: Generated<Timestamp>;
}

export type ReferralStatus = 'pending' | 'completed' | 'expired' | 'fraudulent';

export interface ReferralsTable {
  id: Generated<string>;
  referrer_id: string;
  referee_id: string;
  referral_code: string;
  share_link_id: string | null;
  status: Generated<ReferralStatus>;
  pepper_bonus_awarded: Generated<boolean>;
  referee_registered_at: Timestamp | null;
  bonus_awarded_at: Timestamp | null;
  device_fingerprint: string | null;
  ip_address: string | null;
  created_at: Generated<Timestamp>;
}

export interface ReferralMonthlyStatsTable {
  user_id: string;
  month: Timestamp;
  referral_count: Generated<number>;
  peppers_earned: Generated<number>;
  last_referral_at: Timestamp | null;
}

export interface AnalyticsEventsTable {
  id: Generated<string>;
  user_id: string | null;
  event_name: string;
  event_properties: Generated<Record<string, any>>;
  device_id: string | null;
  session_id: string | null;
  platform: string | null;
  app_version: string | null;
  created_at: Generated<Timestamp>;
}

export interface PushTokensTable {
  id: Generated<string>;
  user_id: string;
  device_id: string;
  token: string;
  platform: 'ios' | 'android';
  is_active: Generated<boolean>;
  error_count: Generated<number>;
  error_message: string | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface UserPhotosTable {
  id: string;
  user_id: string;
  photo_slot: number;
  status: 'uploading' | 'active' | 'failed' | 'deleted';
  moderation_status: 'pending' | 'approved' | 'rejected';
  original_url: string | null;
  large_url: string | null;
  medium_url: string | null;
  thumbnail_url: string | null;
  metadata: Generated<Record<string, any>>;
  processed_at: Timestamp | null;
  deleted_at: Timestamp | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface PurchaseReceiptsTable {
  id: Generated<string>;
  user_id: string;
  platform: 'apple' | 'google';
  transaction_id: string;
  original_transaction_id: string;
  product_id: string;
  purchase_date: Timestamp;
  expires_date: Timestamp | null;
  is_trial: boolean;
  auto_renew_status: boolean;
  validation_status: 'valid' | 'invalid';
  validated_at: Timestamp;
  created_at: Generated<Timestamp>;
}

export interface FeatureUsageTable {
  id: Generated<string>;
  user_id: string;
  feature: string;
  used_at: Timestamp;
  metadata: Generated<Record<string, any>>;
}

export interface ProfileBoostsTable {
  id: Generated<string>;
  user_id: string;
  boost_start: Timestamp;
  boost_end: Timestamp;
  is_active: Generated<boolean>;
  created_at: Generated<Timestamp>;
}

// Personality Engine V2 Types
export type PersonaType = 
  | 'thrill_chaser'
  | 'focus_flame' 
  | 'spark_connector'
  | 'easy_breezy'
  | 'steady_anchor'
  | 'plan_flare'
  | 'undeclared';

export type EvolutionTriggerType =
  | 'quiz_retake'
  | 'behavior_analysis'
  | 'streak_achievement'
  | 'badge_earned'
  | 'review_pattern'
  | 'manual_change'
  | 'weekly_review';

export type PersonaContentType =
  | 'reveal_animation'
  | 'reveal_copy'
  | 'near_miss_teaser'
  | 'push_notification'
  | 'share_tagline'
  | 'journey_milestone'
  | 'weekly_nudge';

export interface UserPersonasTable {
  id: Generated<string>;
  user_id: string;
  persona_type: PersonaType;
  confidence_score: Generated<number>;
  primary_scores: Generated<Record<string, number>>;
  secondary_persona: PersonaType | null;
  delta_score: Generated<number>;
  evolved_from: PersonaType | null;
  evolved_at: Timestamp | null;
  is_locked: Generated<boolean>;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface QuizVersionsTable {
  id: Generated<string>;
  version_number: string;
  name: string;
  description: string | null;
  question_pool: Record<string, any>;
  scoring_weights: Record<string, any>;
  is_active: Generated<boolean>;
  min_questions: Generated<number>;
  max_questions: Generated<number>;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface AdaptiveQuizSessionsTable {
  id: Generated<string>;
  user_id: string;
  quiz_version_id: string;
  responses: Generated<Array<any>>;
  question_path: Generated<Array<string>>;
  completion_time_seconds: number | null;
  resulted_persona: PersonaType | null;
  all_scores: Record<string, number> | null;
  near_miss_data: Record<string, any> | null;
  completed_at: Timestamp | null;
  created_at: Generated<Timestamp>;
}

export interface PersonaEvolutionHistoryTable {
  id: Generated<string>;
  user_id: string;
  from_persona: PersonaType | null;
  to_persona: PersonaType;
  trigger_type: EvolutionTriggerType;
  trigger_metadata: Generated<Record<string, any>>;
  confidence_before: number | null;
  confidence_after: number | null;
  created_at: Generated<Timestamp>;
}

export interface PersonaJourneyMilestonesTable {
  id: Generated<string>;
  user_id: string;
  milestone_type: string;
  milestone_data: Record<string, any>;
  display_title: string;
  display_description: string | null;
  icon_key: string | null;
  occurred_at: Timestamp;
  created_at: Generated<Timestamp>;
}

export interface PersonaContentTable {
  id: Generated<string>;
  content_type: PersonaContentType;
  persona_type: PersonaType | null;
  content_key: string;
  content_text: string;
  variables: Generated<Array<any>>;
  variant_group: string | null;
  is_active: Generated<boolean>;
  usage_count: Generated<number>;
  effectiveness_score: number | null;
  created_by: string | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface PersonaCardsTable {
  id: Generated<string>;
  user_id: string;
  persona_type: PersonaType;
  card_theme: Generated<string>;
  share_code: string;
  qr_data: string | null;
  image_url: string | null;
  share_count: Generated<number>;
  referral_count: Generated<number>;
  created_at: Generated<Timestamp>;
  expires_at: Timestamp | null;
}

export interface PersonaReviewScheduleTable {
  id: Generated<string>;
  user_id: string;
  next_review_at: Timestamp;
  last_review_at: Timestamp | null;
  review_count: Generated<number>;
  opt_out: Generated<boolean>;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}

export interface PersonaCompatibilityTable {
  id: Generated<string>;
  persona_a: PersonaType;
  persona_b: PersonaType;
  compatibility_score: number;
  discovery_boost: Generated<number>;
  interaction_insights: Generated<Record<string, any>>;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}
