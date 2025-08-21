-- Migration 009: Personality Engine v2 ("Spark Identity")
-- Purpose: Enhanced personality system with evolution tracking, adaptive quiz, and engagement features

-- Create enum for expanded persona types (extending beyond the basic 5)
CREATE TYPE persona_type AS ENUM (
  -- Original types mapped to new names
  'thrill_chaser',      -- Maps from 'Active'
  'focus_flame',        -- Maps from 'Sincere'  
  'spark_connector',    -- Maps from 'Fun'
  'easy_breezy',        -- Maps from 'Chill'
  'steady_anchor',      -- New type
  'plan_flare',         -- New type
  'undeclared'          -- Maps from 'Undeclared'
);

-- Create enum for evolution triggers
CREATE TYPE evolution_trigger_type AS ENUM (
  'quiz_retake',
  'behavior_analysis',
  'streak_achievement',
  'badge_earned',
  'review_pattern',
  'manual_change',
  'weekly_review'
);

-- Create enum for content types
CREATE TYPE persona_content_type AS ENUM (
  'reveal_animation',
  'reveal_copy',
  'near_miss_teaser',
  'push_notification',
  'share_tagline',
  'journey_milestone',
  'weekly_nudge'
);

-- User personas table (extends current dating_type)
CREATE TABLE user_personas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  persona_type persona_type NOT NULL,
  confidence_score DECIMAL(3,2) DEFAULT 0.00 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  primary_scores JSONB NOT NULL DEFAULT '{}', -- {"thrill_chaser": 85, "focus_flame": 72, ...}
  secondary_persona persona_type,
  delta_score INTEGER DEFAULT 0, -- Points needed to reach secondary persona
  evolved_from persona_type,
  evolved_at TIMESTAMP WITH TIME ZONE,
  is_locked BOOLEAN DEFAULT FALSE, -- User can lock their persona
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Adaptive quiz configuration
CREATE TABLE quiz_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_number VARCHAR(10) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  question_pool JSONB NOT NULL, -- Full question bank with adaptive rules
  scoring_weights JSONB NOT NULL, -- Scoring configuration
  is_active BOOLEAN DEFAULT FALSE,
  min_questions INTEGER DEFAULT 7,
  max_questions INTEGER DEFAULT 10,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(version_number)
);

-- Quiz session tracking
CREATE TABLE adaptive_quiz_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_version_id UUID NOT NULL REFERENCES quiz_versions(id),
  responses JSONB NOT NULL DEFAULT '[]', -- [{question_id, answer_id, timestamp, adapted_from}]
  question_path JSONB NOT NULL DEFAULT '[]', -- Sequence of question IDs shown
  completion_time_seconds INTEGER,
  resulted_persona persona_type,
  all_scores JSONB, -- Complete scoring breakdown
  near_miss_data JSONB, -- {persona, delta, teaser_shown}
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Persona evolution history
CREATE TABLE persona_evolution_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_persona persona_type,
  to_persona persona_type NOT NULL,
  trigger_type evolution_trigger_type NOT NULL,
  trigger_metadata JSONB DEFAULT '{}', -- Context about what caused the change
  confidence_before DECIMAL(3,2),
  confidence_after DECIMAL(3,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Journey milestones for timeline
CREATE TABLE persona_journey_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  milestone_type VARCHAR(50) NOT NULL, -- 'persona_change', 'badge_earned', 'streak_achieved', etc.
  milestone_data JSONB NOT NULL, -- Flexible data for different milestone types
  display_title VARCHAR(200) NOT NULL,
  display_description TEXT,
  icon_key VARCHAR(50),
  occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Content management for copy
CREATE TABLE persona_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type persona_content_type NOT NULL,
  persona_type persona_type, -- NULL for generic content
  content_key VARCHAR(100) NOT NULL, -- Unique identifier for lookups
  content_text TEXT NOT NULL,
  variables JSONB DEFAULT '[]', -- [{name: "persona_name", description: "User's persona"}]
  variant_group VARCHAR(50), -- For A/B testing
  is_active BOOLEAN DEFAULT TRUE,
  usage_count INTEGER DEFAULT 0,
  effectiveness_score DECIMAL(3,2), -- Tracked from user interactions
  created_by VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(content_type, content_key)
);

-- Shareable persona cards
CREATE TABLE persona_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  persona_type persona_type NOT NULL,
  card_theme VARCHAR(50) DEFAULT 'default',
  share_code VARCHAR(20) UNIQUE NOT NULL,
  qr_data TEXT,
  image_url TEXT,
  share_count INTEGER DEFAULT 0,
  referral_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE
);

-- Weekly review scheduling
CREATE TABLE persona_review_schedule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  next_review_at TIMESTAMP WITH TIME ZONE NOT NULL,
  last_review_at TIMESTAMP WITH TIME ZONE,
  review_count INTEGER DEFAULT 0,
  opt_out BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Persona compatibility matrix (extends current basic compatibility)
CREATE TABLE persona_compatibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_a persona_type NOT NULL,
  persona_b persona_type NOT NULL,
  compatibility_score DECIMAL(3,2) NOT NULL CHECK (compatibility_score >= 0 AND compatibility_score <= 1),
  discovery_boost INTEGER DEFAULT 0, -- Points to add in discovery algorithm
  interaction_insights JSONB DEFAULT '{}', -- Tips for this pairing
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(persona_a, persona_b)
);

-- Indexes for performance
CREATE INDEX idx_user_personas_user_id ON user_personas(user_id);
CREATE INDEX idx_user_personas_type ON user_personas(persona_type);
CREATE INDEX idx_quiz_sessions_user_id ON adaptive_quiz_sessions(user_id);
CREATE INDEX idx_quiz_sessions_completed ON adaptive_quiz_sessions(completed_at) WHERE completed_at IS NOT NULL;
CREATE INDEX idx_evolution_history_user_id ON persona_evolution_history(user_id);
CREATE INDEX idx_evolution_history_created ON persona_evolution_history(created_at);
CREATE INDEX idx_journey_milestones_user_id ON persona_journey_milestones(user_id);
CREATE INDEX idx_journey_milestones_occurred ON persona_journey_milestones(occurred_at);
CREATE INDEX idx_persona_content_active ON persona_content(content_type, is_active) WHERE is_active = TRUE;
CREATE INDEX idx_persona_cards_share_code ON persona_cards(share_code);
CREATE INDEX idx_review_schedule_next ON persona_review_schedule(next_review_at) WHERE opt_out = FALSE;

-- Trigger to update timestamps
CREATE TRIGGER update_user_personas_updated_at BEFORE UPDATE ON user_personas
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quiz_versions_updated_at BEFORE UPDATE ON quiz_versions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_persona_content_updated_at BEFORE UPDATE ON persona_content
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_review_schedule_updated_at BEFORE UPDATE ON persona_review_schedule
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default persona compatibility matrix
INSERT INTO persona_compatibility (persona_a, persona_b, compatibility_score, discovery_boost) VALUES
-- Same type = high compatibility
('thrill_chaser', 'thrill_chaser', 0.90, 20),
('focus_flame', 'focus_flame', 0.85, 20),
('spark_connector', 'spark_connector', 0.80, 20),
('easy_breezy', 'easy_breezy', 0.85, 20),
('steady_anchor', 'steady_anchor', 0.90, 20),
('plan_flare', 'plan_flare', 0.85, 20),
-- Complementary pairs
('thrill_chaser', 'easy_breezy', 0.75, 10),
('focus_flame', 'steady_anchor', 0.80, 10),
('spark_connector', 'thrill_chaser', 0.85, 10),
('plan_flare', 'steady_anchor', 0.75, 10),
-- Lower compatibility
('thrill_chaser', 'steady_anchor', 0.60, 0),
('spark_connector', 'focus_flame', 0.65, 0),
('easy_breezy', 'plan_flare', 0.70, 5);

-- Migrate existing dating_type data
INSERT INTO user_personas (user_id, persona_type, confidence_score, primary_scores)
SELECT 
  id as user_id,
  CASE dating_type
    WHEN 'Active' THEN 'thrill_chaser'::persona_type
    WHEN 'Sincere' THEN 'focus_flame'::persona_type
    WHEN 'Fun' THEN 'spark_connector'::persona_type
    WHEN 'Chill' THEN 'easy_breezy'::persona_type
    ELSE 'undeclared'::persona_type
  END as persona_type,
  0.75 as confidence_score, -- Default confidence for migrated data
  '{}' as primary_scores
FROM users
WHERE dating_type IS NOT NULL;

-- Add initial journey milestone for existing users
INSERT INTO persona_journey_milestones (user_id, milestone_type, milestone_data, display_title, display_description, occurred_at)
SELECT 
  u.id,
  'persona_migration',
  jsonb_build_object('original_type', u.dating_type, 'migrated_to', 
    CASE u.dating_type
      WHEN 'Active' THEN 'thrill_chaser'
      WHEN 'Sincere' THEN 'focus_flame'
      WHEN 'Fun' THEN 'spark_connector'
      WHEN 'Chill' THEN 'easy_breezy'
      ELSE 'undeclared'
    END
  ),
  'Welcome to Spark Identity!',
  'Your personality journey begins with your original dating type',
  NOW()
FROM users u
WHERE u.dating_type IS NOT NULL AND u.dating_type != 'Undeclared';

-- Comments for documentation
COMMENT ON TABLE user_personas IS 'Enhanced personality profiles with evolution tracking and confidence scores';
COMMENT ON TABLE adaptive_quiz_sessions IS 'Tracks each quiz attempt with adaptive question paths and detailed scoring';
COMMENT ON TABLE persona_evolution_history IS 'Historical record of all persona changes with triggers and context';
COMMENT ON TABLE persona_journey_milestones IS 'User-facing timeline events for the Spark Journey feature';
COMMENT ON TABLE persona_content IS 'CMS-managed copy for all persona-related user communications';
COMMENT ON TABLE persona_cards IS 'Shareable persona cards for social media with referral tracking';
COMMENT ON TABLE persona_review_schedule IS 'Weekly review scheduling for persona re-evaluation';
COMMENT ON TABLE persona_compatibility IS 'Compatibility scoring and discovery boosts between persona types';