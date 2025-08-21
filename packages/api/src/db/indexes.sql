-- Performance optimization indexes for Pepper API

-- Users table indexes
CREATE INDEX IF NOT EXISTS idx_users_dating_type ON users(dating_type) WHERE is_suspended = false;
CREATE INDEX IF NOT EXISTS idx_users_pepper_plus ON users(is_pepper_plus) WHERE is_pepper_plus = true;
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(updated_at DESC) WHERE is_suspended = false;

-- Profiles table indexes
CREATE INDEX IF NOT EXISTS idx_profiles_location ON profiles(location_lat, location_lng) 
  WHERE location_lat IS NOT NULL AND location_lng IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_age ON profiles((EXTRACT(YEAR FROM age(CURRENT_DATE, users.date_of_birth))));
CREATE INDEX IF NOT EXISTS idx_profiles_completeness ON profiles(user_id, profile_completeness);

-- Follows table indexes
CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id, unfollowed_at) 
  WHERE unfollowed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id, unfollowed_at) 
  WHERE unfollowed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_follows_mutual ON follows(follower_id, following_id) 
  WHERE unfollowed_at IS NULL;

-- Matches table indexes
CREATE INDEX IF NOT EXISTS idx_matches_user_a ON matches(user_a_id, unmatched_at) 
  WHERE unmatched_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_matches_user_b ON matches(user_b_id, unmatched_at) 
  WHERE unmatched_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_matches_conversation ON matches(conversation_id) 
  WHERE unmatched_at IS NULL;

-- Messages table indexes
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at DESC) 
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(conversation_id, sender_id, read_at) 
  WHERE read_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_messages_spice ON messages(is_spice_message, created_at) 
  WHERE is_spice_message = true;

-- Pepper transactions indexes
CREATE INDEX IF NOT EXISTS idx_pepper_transactions_user ON pepper_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pepper_transactions_category ON pepper_transactions(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pepper_transactions_pending_refunds ON pepper_transactions(user_id, refund_at) 
  WHERE refund_at > CURRENT_TIMESTAMP;

-- User badges indexes
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id, revoked_at) 
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_badges_awarded ON user_badges(awarded_at DESC) 
  WHERE revoked_at IS NULL;

-- Reviews indexes
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer ON reviews(reviewer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed ON reviews(reviewed_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_match ON reviews(match_id);
CREATE INDEX IF NOT EXISTS idx_reviews_flagged ON reviews(is_flagged, moderation_status) 
  WHERE is_flagged = true;

-- Discovery filters indexes
CREATE INDEX IF NOT EXISTS idx_discovery_filters_user ON discovery_filters(user_id);

-- Pepper+ subscriptions indexes
CREATE INDEX IF NOT EXISTS idx_subscriptions_active ON pepper_plus_subscriptions(user_id, status, end_date) 
  WHERE status IN ('active', 'trial');
CREATE INDEX IF NOT EXISTS idx_subscriptions_expiring ON pepper_plus_subscriptions(end_date, status) 
  WHERE status = 'active' AND end_date > CURRENT_TIMESTAMP;

-- Push tokens indexes
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id, is_active) 
  WHERE is_active = true;

-- User blocks indexes
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker ON user_blocks(blocker_id, unblocked_at) 
  WHERE unblocked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON user_blocks(blocked_id, unblocked_at) 
  WHERE unblocked_at IS NULL;

-- Conversation streaks indexes
CREATE INDEX IF NOT EXISTS idx_conversation_streaks_active ON conversation_streaks(conversation_id, last_message_at) 
  WHERE current_streak > 0;

-- Feature usage indexes
CREATE INDEX IF NOT EXISTS idx_feature_usage_user_feature ON feature_usage(user_id, feature, used_at DESC);

-- Analytics events indexes (for feature flag tracking)
CREATE INDEX IF NOT EXISTS idx_analytics_events_user ON analytics_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name ON analytics_events(event_name, created_at DESC);

-- Composite indexes for complex queries

-- Discovery query optimization
CREATE INDEX IF NOT EXISTS idx_discovery_composite ON users(is_suspended, is_active, updated_at DESC) 
  WHERE is_suspended = false AND is_active = true;

-- Message thread optimization
CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(conversation_id, created_at DESC, id) 
  WHERE deleted_at IS NULL;

-- Match discovery optimization
CREATE INDEX IF NOT EXISTS idx_matches_discovery ON matches(user_a_id, user_b_id, unmatched_at) 
  WHERE unmatched_at IS NULL;

-- Photo moderation optimization
CREATE INDEX IF NOT EXISTS idx_user_photos_moderation ON user_photos(user_id, status, moderation_status) 
  WHERE status = 'active';

-- Partial indexes for frequently filtered queries

-- Active users who logged in recently
CREATE INDEX IF NOT EXISTS idx_users_active_recent ON users(updated_at DESC) 
  WHERE is_suspended = false 
    AND is_active = true 
    AND updated_at > CURRENT_TIMESTAMP - INTERVAL '7 days';

-- Users with complete profiles
CREATE INDEX IF NOT EXISTS idx_users_complete_profiles ON users(id) 
  WHERE profile_completeness >= 80;

-- Verified users
CREATE INDEX IF NOT EXISTS idx_users_verified ON users(id, is_verified) 
  WHERE is_verified = true;

-- Function-based indexes for computed values

-- Age calculation index
CREATE INDEX IF NOT EXISTS idx_users_age_range ON users(
  EXTRACT(YEAR FROM age(CURRENT_DATE, date_of_birth))
);

-- Distance calculation preparation (for PostGIS extension if used)
-- CREATE INDEX IF NOT EXISTS idx_profiles_geography ON profiles USING GIST(
--   geography(ST_MakePoint(location_lng, location_lat))
-- );

-- Text search indexes (if using full-text search)
-- CREATE INDEX IF NOT EXISTS idx_profiles_bio_search ON profiles USING GIN(to_tsvector('english', bio));
-- CREATE INDEX IF NOT EXISTS idx_users_username_search ON users USING GIN(to_tsvector('english', username));

-- Statistics update for query planner
ANALYZE users;
ANALYZE profiles;
ANALYZE follows;
ANALYZE matches;
ANALYZE messages;
ANALYZE pepper_transactions;
ANALYZE user_badges;
ANALYZE reviews;