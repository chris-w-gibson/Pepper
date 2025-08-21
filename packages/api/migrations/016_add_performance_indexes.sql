-- Performance optimization indexes

-- Discovery queries
CREATE INDEX IF NOT EXISTS idx_users_dating_type ON users(dating_type) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_profiles_location ON profiles(location_lat, location_lng) WHERE location_lat IS NOT NULL AND location_lng IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_date_of_birth ON users(date_of_birth) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_users_updated_at ON users(updated_at DESC) WHERE is_active = true;

-- Follow queries
CREATE INDEX IF NOT EXISTS idx_follows_composite ON follows(follower_id, following_id);
CREATE INDEX IF NOT EXISTS idx_follows_reverse ON follows(following_id, follower_id);

-- Message queries
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(conversation_id, sender_id) WHERE read_at IS NULL AND deleted_at IS NULL;

-- Match queries
CREATE INDEX IF NOT EXISTS idx_matches_active ON matches(user_a_id, user_b_id) WHERE unmatched_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_matches_reverse ON matches(user_b_id, user_a_id) WHERE unmatched_at IS NULL;

-- Task queries
CREATE INDEX IF NOT EXISTS idx_pepper_transactions_user ON pepper_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pepper_transactions_category ON pepper_transactions(category, created_at DESC);

-- Analytics queries
CREATE INDEX IF NOT EXISTS idx_analytics_events_user ON analytics_events(user_id, event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name ON analytics_events(event_name, created_at DESC);

-- Badge queries
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id, awarded_at DESC) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_badges_badge ON user_badges(badge_id, user_id) WHERE revoked_at IS NULL;

-- Review queries
CREATE INDEX IF NOT EXISTS idx_reviews_composite ON reviews(reviewer_id, reviewed_user_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(reviewed_user_id, created_at DESC) WHERE status = 'approved';

-- Spice message queries
CREATE INDEX IF NOT EXISTS idx_spice_messages_recipient ON spice_messages(recipient_id, created_at DESC) WHERE responded_at IS NULL;

-- Push token queries
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id, is_active) WHERE is_active = true;

-- Profile completeness
CREATE INDEX IF NOT EXISTS idx_users_completeness ON users(profile_completeness) WHERE is_active = true;

-- Partial indexes for common WHERE clauses
CREATE INDEX IF NOT EXISTS idx_users_active_verified ON users(is_verified) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_users_pepper_plus ON users(is_pepper_plus) WHERE is_active = true AND is_pepper_plus = true;