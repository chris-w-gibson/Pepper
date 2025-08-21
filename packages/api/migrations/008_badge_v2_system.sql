-- Badge V2 System Migration
-- Adds tier progression, seasons, boosters, and decay tracking

-- Badge series definitions (the base badge types)
CREATE TABLE IF NOT EXISTS badge_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series_key VARCHAR(50) UNIQUE NOT NULL, -- e.g., 'respectful_responder'
  display_name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL, -- 'social', 'dating', 'engagement', etc.
  base_icon_url VARCHAR(500),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Badge tiers with requirements
CREATE TABLE IF NOT EXISTS badge_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id UUID NOT NULL REFERENCES badge_series(id) ON DELETE CASCADE,
  tier_level INTEGER NOT NULL CHECK (tier_level BETWEEN 1 AND 4), -- 1=Bronze, 2=Silver, 3=Gold, 4=Platinum
  tier_name VARCHAR(50) NOT NULL, -- e.g., 'Quick-Reply', 'Swift-Signal', etc.
  display_name VARCHAR(100) NOT NULL,
  criteria_threshold INTEGER NOT NULL,
  icon_url VARCHAR(500),
  animation_url VARCHAR(500), -- Lottie animation URL
  color_hex VARCHAR(7) NOT NULL, -- Tier color theme
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(series_id, tier_level)
);

-- Seasonal badge configurations
CREATE TABLE IF NOT EXISTS badge_seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_code VARCHAR(50) UNIQUE NOT NULL, -- e.g., 'summer_spark_2024'
  display_name VARCHAR(100) NOT NULL,
  description TEXT,
  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Link badge series to seasons
CREATE TABLE IF NOT EXISTS seasonal_badges (
  series_id UUID NOT NULL REFERENCES badge_series(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES badge_seasons(id) ON DELETE CASCADE,
  bonus_multiplier DECIMAL(3,2) DEFAULT 1.0, -- e.g., 1.5x progress during season
  PRIMARY KEY (series_id, season_id)
);

-- User badge progress tracking
CREATE TABLE IF NOT EXISTS user_badge_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id UUID NOT NULL REFERENCES badge_series(id) ON DELETE CASCADE,
  current_tier INTEGER NOT NULL DEFAULT 0, -- 0 = not earned yet
  current_progress INTEGER NOT NULL DEFAULT 0,
  tier_achieved_at TIMESTAMP WITH TIME ZONE[],
  last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  decay_warning_sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, series_id)
);

-- Mystery booster badges
CREATE TABLE IF NOT EXISTS mystery_boosters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booster_type VARCHAR(50) NOT NULL, -- e.g., 'discovery_boost', 'pepper_multiplier'
  boost_value DECIMAL(4,2) NOT NULL, -- e.g., 1.05 for 5% boost
  granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  consumed_at TIMESTAMP WITH TIME ZONE,
  source VARCHAR(100) -- e.g., 'daily_streak_5', 'random_drop'
);

-- Badge decay logs for analytics
CREATE TABLE IF NOT EXISTS badge_decay_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id UUID NOT NULL REFERENCES badge_series(id) ON DELETE CASCADE,
  from_tier INTEGER NOT NULL,
  to_tier INTEGER NOT NULL,
  decay_reason VARCHAR(100) NOT NULL,
  decayed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Badge criteria configurations (flexible criteria system)
CREATE TABLE IF NOT EXISTS badge_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id UUID NOT NULL REFERENCES badge_series(id) ON DELETE CASCADE,
  criteria_type VARCHAR(50) NOT NULL, -- 'review_tag', 'response_time', 'date_activity', etc.
  criteria_key VARCHAR(100) NOT NULL, -- e.g., 'tag:funny', 'avg_response_time'
  criteria_operator VARCHAR(10) NOT NULL, -- 'gte', 'lte', 'eq', 'contains'
  decay_trigger BOOLEAN DEFAULT false, -- Is this a decay condition?
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_user_badge_progress_user_id ON user_badge_progress(user_id);
CREATE INDEX idx_user_badge_progress_last_activity ON user_badge_progress(last_activity_at);
CREATE INDEX idx_mystery_boosters_user_expires ON mystery_boosters(user_id, expires_at);
CREATE INDEX idx_badge_decay_logs_user_series ON badge_decay_logs(user_id, series_id);
CREATE INDEX idx_badge_seasons_active_dates ON badge_seasons(is_active, start_date, end_date);

-- Insert the Spark Series badges
INSERT INTO badge_series (series_key, display_name, description, category) VALUES
  ('respectful_responder', 'Respectful Responder', 'Quick and considerate in conversations', 'social'),
  ('creative_planner', 'Creative Planner', 'Plans unique and thoughtful dates', 'dating'),
  ('humour_hero', 'Humour Hero', 'Brings laughter to connections', 'social'),
  ('safety_first', 'Safety First', 'Creates comfortable meeting experiences', 'safety'),
  ('active_listener', 'Active Listener', 'Makes others feel heard and understood', 'social'),
  ('thoughtful_followup', 'Thoughtful Follow-Up', 'Checks in after dates', 'dating'),
  ('on_time_arriver', 'On-Time Arriver', 'Punctual and reliable', 'dating'),
  ('empathy_elite', 'Empathy Elite', 'Shows deep understanding', 'social'),
  ('conversation_catalyst', 'Conversation Catalyst', 'Keeps chats engaging', 'engagement'),
  ('adventure_seeker', 'Adventure Seeker', 'Suggests exciting activities', 'dating'),
  ('chivalry_champion', 'Chivalry Champion', 'Courteous and respectful', 'social'),
  ('growth_mindset', 'Growth Mindset', 'Focused on self-improvement', 'personal'),
  ('consistency_master', 'Consistency Master', 'Maintains engagement streaks', 'engagement'),
  ('flirt_flame', 'Flirt Flame', 'Playful and magnetic', 'social');

-- Function to check if user should receive mystery booster
CREATE OR REPLACE FUNCTION check_mystery_booster_eligibility(
  p_user_id UUID,
  p_trigger_event VARCHAR(100)
) RETURNS BOOLEAN AS $$
DECLARE
  v_last_booster_date TIMESTAMP WITH TIME ZONE;
  v_random_chance DECIMAL;
BEGIN
  -- Check if user received booster in last 7 days
  SELECT MAX(granted_at) INTO v_last_booster_date
  FROM mystery_boosters
  WHERE user_id = p_user_id
    AND granted_at > CURRENT_TIMESTAMP - INTERVAL '7 days';
  
  IF v_last_booster_date IS NOT NULL THEN
    RETURN FALSE;
  END IF;
  
  -- 10% chance
  v_random_chance := random();
  RETURN v_random_chance < 0.10;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate badge decay
CREATE OR REPLACE FUNCTION check_badge_decay() RETURNS void AS $$
DECLARE
  v_decay_record RECORD;
BEGIN
  -- Find badges that need decay (14 days inactive for Gold/Platinum)
  FOR v_decay_record IN
    SELECT ubp.user_id, ubp.series_id, ubp.current_tier
    FROM user_badge_progress ubp
    WHERE ubp.current_tier >= 3 -- Gold or Platinum
      AND ubp.last_activity_at < CURRENT_TIMESTAMP - INTERVAL '14 days'
      AND ubp.decay_warning_sent_at IS NULL
  LOOP
    -- Update to send warning
    UPDATE user_badge_progress
    SET decay_warning_sent_at = CURRENT_TIMESTAMP
    WHERE user_id = v_decay_record.user_id
      AND series_id = v_decay_record.series_id;
  END LOOP;
  
  -- Decay badges that had warning sent 2+ days ago
  FOR v_decay_record IN
    SELECT ubp.user_id, ubp.series_id, ubp.current_tier
    FROM user_badge_progress ubp
    WHERE ubp.current_tier >= 3
      AND ubp.decay_warning_sent_at < CURRENT_TIMESTAMP - INTERVAL '2 days'
  LOOP
    -- Log the decay
    INSERT INTO badge_decay_logs (user_id, series_id, from_tier, to_tier, decay_reason)
    VALUES (
      v_decay_record.user_id,
      v_decay_record.series_id,
      v_decay_record.current_tier,
      v_decay_record.current_tier - 1,
      'inactivity_14_days'
    );
    
    -- Perform the decay
    UPDATE user_badge_progress
    SET current_tier = current_tier - 1,
        decay_warning_sent_at = NULL,
        updated_at = CURRENT_TIMESTAMP
    WHERE user_id = v_decay_record.user_id
      AND series_id = v_decay_record.series_id;
  END LOOP;
END;
$$ LANGUAGE plpgsql;