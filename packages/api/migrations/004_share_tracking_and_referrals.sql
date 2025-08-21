-- US-031: Social Share Sheet Integration & US-032: Referral System
-- Share tracking for analytics
CREATE TABLE share_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  platform VARCHAR(50) NOT NULL, -- 'instagram_story', 'tiktok', 'twitter', 'whatsapp', etc.
  share_type VARCHAR(50) NOT NULL, -- 'profile', 'qr_code', 'deep_link'
  link_id UUID NOT NULL DEFAULT gen_random_uuid(), -- Unique ID for tracking
  metadata JSONB DEFAULT '{}', -- Platform-specific data
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_share_events_user_id (user_id),
  INDEX idx_share_events_link_id (link_id),
  INDEX idx_share_events_created_at (created_at)
);

-- US-032: Referral tracking
CREATE TABLE referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES users(id),
  referee_id UUID NOT NULL REFERENCES users(id),
  referral_code VARCHAR(255) NOT NULL,
  share_link_id UUID REFERENCES share_events(id),
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'completed', 'expired', 'fraudulent'
  pepper_bonus_awarded BOOLEAN NOT NULL DEFAULT FALSE,
  referee_registered_at TIMESTAMP,
  bonus_awarded_at TIMESTAMP,
  device_fingerprint VARCHAR(255), -- For fraud detection
  ip_address INET,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE KEY unique_referee_referrer (referee_id, referrer_id),
  INDEX idx_referrals_referrer_id (referrer_id),
  INDEX idx_referrals_referee_id (referee_id),
  INDEX idx_referrals_status (status),
  INDEX idx_referrals_created_at (created_at)
);

-- Monthly referral limits for fraud prevention
CREATE TABLE referral_monthly_stats (
  user_id UUID NOT NULL REFERENCES users(id),
  month DATE NOT NULL, -- First day of month
  referral_count INT NOT NULL DEFAULT 0,
  peppers_earned INT NOT NULL DEFAULT 0,
  last_referral_at TIMESTAMP,
  
  PRIMARY KEY (user_id, month),
  INDEX idx_referral_stats_month (month)
);

-- US-033: Analytics events
CREATE TABLE analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id), -- Can be null for anonymous events
  event_name VARCHAR(100) NOT NULL,
  event_properties JSONB DEFAULT '{}',
  device_id VARCHAR(255),
  session_id VARCHAR(255),
  platform VARCHAR(50), -- 'ios', 'android', 'web'
  app_version VARCHAR(50),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_analytics_events_user_id (user_id),
  INDEX idx_analytics_events_event_name (event_name),
  INDEX idx_analytics_events_created_at (created_at),
  INDEX idx_analytics_events_session_id (session_id)
);

-- Add referral fields to users table
ALTER TABLE users
ADD COLUMN referral_code VARCHAR(255) UNIQUE,
ADD COLUMN referred_by UUID REFERENCES users(id),
ADD COLUMN referral_link_clicked_at TIMESTAMP;

-- Generate unique referral codes for existing users
UPDATE users 
SET referral_code = LOWER(CONCAT(SUBSTRING(username, 1, 3), SUBSTRING(MD5(RANDOM()::TEXT), 1, 5)))
WHERE referral_code IS NULL;

-- Make referral_code required for new users
ALTER TABLE users ALTER COLUMN referral_code SET NOT NULL;