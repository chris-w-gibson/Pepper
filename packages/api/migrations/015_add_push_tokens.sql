-- Create push_tokens table for Expo push notifications
CREATE TABLE IF NOT EXISTS push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(255) NOT NULL,
  device_id VARCHAR(255) NOT NULL,
  platform VARCHAR(20) NOT NULL CHECK (platform IN ('ios', 'android')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Unique constraint on user_id + device_id
  CONSTRAINT unique_user_device UNIQUE (user_id, device_id)
);

-- Index for fast lookups
CREATE INDEX idx_push_tokens_user_id_active ON push_tokens(user_id, is_active) WHERE is_active = true;

-- Add notification preferences to users table if not exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'users' AND column_name = 'notification_preferences'
  ) THEN
    ALTER TABLE users 
    ADD COLUMN notification_preferences JSONB DEFAULT '{
      "push": true,
      "email": true,
      "sms": false,
      "streak_notifications": true,
      "match_notifications": true,
      "message_notifications": true,
      "pepper_notifications": true,
      "achievement_notifications": true,
      "review_notifications": true
    }'::jsonb;
  END IF;
END $$;