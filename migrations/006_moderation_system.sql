-- Moderation queue for various content types
CREATE TABLE moderation_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type VARCHAR(50) NOT NULL CHECK (content_type IN ('review', 'profile_photo', 'message', 'user_report')),
  content_id UUID NOT NULL,
  reporter_id UUID REFERENCES users(id) ON DELETE SET NULL,
  
  -- Moderation details
  reason VARCHAR(100) NOT NULL,
  details TEXT,
  severity_score INTEGER NOT NULL DEFAULT 0 CHECK (severity_score >= 0 AND severity_score <= 100),
  
  -- Status tracking
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'resolved', 'escalated')),
  priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  
  -- Resolution
  resolution VARCHAR(50) CHECK (resolution IN ('no_action', 'warning_issued', 'content_removed', 'user_suspended', 'user_banned')),
  resolution_notes TEXT,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  
  -- Auto-moderation scores
  ai_flagged BOOLEAN DEFAULT FALSE,
  ai_confidence DECIMAL(3,2),
  ai_categories JSONB, -- e.g., {"harassment": 0.95, "spam": 0.2}
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for efficient queries
CREATE INDEX idx_moderation_queue_status ON moderation_queue(status);
CREATE INDEX idx_moderation_queue_priority ON moderation_queue(priority, created_at);
CREATE INDEX idx_moderation_queue_content ON moderation_queue(content_type, content_id);

-- User reports table for harassment/abuse
CREATE TABLE user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_type VARCHAR(50) NOT NULL CHECK (report_type IN ('harassment', 'fake_profile', 'inappropriate_content', 'spam', 'underage', 'other')),
  
  -- Context
  context_type VARCHAR(50) CHECK (context_type IN ('message', 'profile', 'review', 'spice_message')),
  context_id UUID,
  
  -- Evidence
  description TEXT NOT NULL,
  screenshot_urls TEXT[],
  message_ids UUID[],
  
  -- Status
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(reporter_id, reported_user_id, context_id)
);

-- User sanctions table
CREATE TABLE user_sanctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sanction_type VARCHAR(50) NOT NULL CHECK (sanction_type IN ('warning', 'temporary_suspension', 'permanent_ban', 'feature_restriction')),
  
  -- Details
  reason TEXT NOT NULL,
  related_report_ids UUID[],
  
  -- Duration
  starts_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at TIMESTAMPTZ, -- NULL for permanent bans
  
  -- Restrictions (for feature_restriction type)
  restricted_features JSONB, -- e.g., {"messaging": true, "spice_messages": true}
  
  -- Admin details
  issued_by UUID NOT NULL REFERENCES users(id),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  -- Appeal
  appeal_notes TEXT,
  appeal_status VARCHAR(50) CHECK (appeal_status IN ('not_appealed', 'pending', 'granted', 'denied')),
  appeal_reviewed_by UUID REFERENCES users(id),
  appeal_reviewed_at TIMESTAMPTZ
);

-- Photo moderation results
CREATE TABLE photo_moderation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  
  -- AI moderation results
  ai_provider VARCHAR(50), -- e.g., 'aws_rekognition', 'google_vision'
  nudity_score DECIMAL(3,2),
  violence_score DECIMAL(3,2),
  explicit_score DECIMAL(3,2),
  face_count INTEGER,
  
  -- Manual review
  manual_review_required BOOLEAN DEFAULT FALSE,
  manual_review_status VARCHAR(50) CHECK (manual_review_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(user_id, photo_url)
);

-- Add moderation fields to users table
ALTER TABLE users
ADD COLUMN is_suspended BOOLEAN DEFAULT FALSE,
ADD COLUMN suspended_until TIMESTAMPTZ,
ADD COLUMN suspension_count INTEGER DEFAULT 0,
ADD COLUMN last_active_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN trust_score DECIMAL(3,2) DEFAULT 1.00 CHECK (trust_score >= 0 AND trust_score <= 1);

-- Function to calculate severity score based on report history
CREATE OR REPLACE FUNCTION calculate_severity_score(
  p_reported_user_id UUID,
  p_report_type VARCHAR
) RETURNS INTEGER AS $$
DECLARE
  v_previous_reports INTEGER;
  v_recent_reports INTEGER;
  v_base_score INTEGER;
  v_multiplier DECIMAL;
BEGIN
  -- Base scores by report type
  v_base_score := CASE p_report_type
    WHEN 'underage' THEN 100
    WHEN 'harassment' THEN 80
    WHEN 'fake_profile' THEN 60
    WHEN 'inappropriate_content' THEN 50
    WHEN 'spam' THEN 30
    ELSE 40
  END;
  
  -- Count previous reports
  SELECT COUNT(*) INTO v_previous_reports
  FROM user_reports
  WHERE reported_user_id = p_reported_user_id
  AND status IN ('resolved', 'investigating');
  
  -- Count recent reports (last 30 days)
  SELECT COUNT(*) INTO v_recent_reports
  FROM user_reports
  WHERE reported_user_id = p_reported_user_id
  AND created_at > CURRENT_TIMESTAMP - INTERVAL '30 days';
  
  -- Calculate multiplier based on history
  v_multiplier := 1 + (v_previous_reports * 0.1) + (v_recent_reports * 0.2);
  
  -- Return capped severity score
  RETURN LEAST(ROUND(v_base_score * v_multiplier), 100);
END;
$$ LANGUAGE plpgsql;

-- Function to auto-escalate based on patterns
CREATE OR REPLACE FUNCTION check_auto_escalation()
RETURNS TRIGGER AS $$
DECLARE
  v_report_count INTEGER;
  v_unique_reporters INTEGER;
BEGIN
  -- Count reports for this user in last 7 days
  SELECT 
    COUNT(*),
    COUNT(DISTINCT reporter_id)
  INTO v_report_count, v_unique_reporters
  FROM user_reports
  WHERE reported_user_id = NEW.reported_user_id
  AND created_at > CURRENT_TIMESTAMP - INTERVAL '7 days';
  
  -- Auto-escalate if multiple unique reporters
  IF v_unique_reporters >= 3 OR v_report_count >= 5 THEN
    -- Create high-priority moderation item
    INSERT INTO moderation_queue (
      content_type,
      content_id,
      reporter_id,
      reason,
      details,
      severity_score,
      priority
    ) VALUES (
      'user_report',
      NEW.id,
      NEW.reporter_id,
      'Multiple reports - auto-escalated',
      format('User has %s reports from %s unique users in past 7 days', v_report_count, v_unique_reporters),
      90,
      'urgent'
    );
    
    -- Update report status
    NEW.status := 'investigating';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for auto-escalation
CREATE TRIGGER check_report_escalation
AFTER INSERT ON user_reports
FOR EACH ROW
EXECUTE FUNCTION check_auto_escalation();

-- Function to update user trust score
CREATE OR REPLACE FUNCTION update_user_trust_score(p_user_id UUID)
RETURNS VOID AS $$
DECLARE
  v_report_count INTEGER;
  v_sanction_count INTEGER;
  v_positive_reviews INTEGER;
  v_total_reviews INTEGER;
  v_trust_score DECIMAL(3,2);
BEGIN
  -- Count negative signals
  SELECT COUNT(*) INTO v_report_count
  FROM user_reports
  WHERE reported_user_id = p_user_id
  AND status = 'resolved'
  AND created_at > CURRENT_TIMESTAMP - INTERVAL '90 days';
  
  SELECT COUNT(*) INTO v_sanction_count
  FROM user_sanctions
  WHERE user_id = p_user_id;
  
  -- Count positive signals
  SELECT 
    COUNT(CASE WHEN rating >= 4 THEN 1 END),
    COUNT(*)
  INTO v_positive_reviews, v_total_reviews
  FROM reviews
  WHERE reviewed_user_id = p_user_id
  AND status = 'active';
  
  -- Calculate trust score (0.0 to 1.0)
  v_trust_score := 1.0;
  
  -- Deduct for reports (max -0.3)
  v_trust_score := v_trust_score - LEAST(v_report_count * 0.05, 0.3);
  
  -- Deduct for sanctions (max -0.5)
  v_trust_score := v_trust_score - LEAST(v_sanction_count * 0.1, 0.5);
  
  -- Add for positive reviews (max +0.2)
  IF v_total_reviews > 0 THEN
    v_trust_score := v_trust_score + LEAST((v_positive_reviews::DECIMAL / v_total_reviews) * 0.2, 0.2);
  END IF;
  
  -- Update user trust score
  UPDATE users
  SET trust_score = GREATEST(0, LEAST(1, v_trust_score))
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql;