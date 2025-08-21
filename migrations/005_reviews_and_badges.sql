-- Reviews table
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  
  -- Review content
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT CHECK (LENGTH(comment) <= 300),
  
  -- Review metadata
  total_messages_exchanged INTEGER NOT NULL DEFAULT 0,
  conversation_duration_days INTEGER NOT NULL DEFAULT 0,
  had_in_person_meeting BOOLEAN DEFAULT FALSE,
  
  -- Verification
  is_verified_interaction BOOLEAN DEFAULT FALSE, -- True if both users were in proximity
  proximity_verified_at TIMESTAMPTZ,
  
  -- Status
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'flagged', 'removed', 'hidden')),
  flagged_reason TEXT,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  -- Prevent duplicate reviews per match
  UNIQUE(reviewer_id, match_id)
);

-- Create indexes
CREATE INDEX idx_reviews_reviewed_user ON reviews(reviewed_user_id);
CREATE INDEX idx_reviews_match ON reviews(match_id);
CREATE INDEX idx_reviews_status ON reviews(status);
CREATE INDEX idx_reviews_rating ON reviews(rating);

-- Review flags for moderation
CREATE TABLE review_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  flagger_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(100) NOT NULL CHECK (reason IN ('harassment', 'false_information', 'spam', 'inappropriate', 'other')),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(review_id, flagger_id)
);

-- Badge criteria based on reviews
CREATE TABLE review_badges (
  badge_id UUID NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  min_reviews INTEGER NOT NULL DEFAULT 1,
  min_average_rating DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  review_type VARCHAR(50), -- e.g., 'verified_only', 'all'
  
  PRIMARY KEY (badge_id)
);

-- Insert some default review-based badges
INSERT INTO badges (name, description, icon_url, criteria_type, criteria_threshold) VALUES
('Highly Rated', 'Maintained 4.5+ star average from 10+ reviews', 'https://pepper-app.com/badges/highly-rated.png', 'review_rating', 4.5),
('Conversation Catalyst', 'Started engaging conversations with 20+ matches', 'https://pepper-app.com/badges/conversation-catalyst.png', 'review_count', 20),
('Respectful Responder', 'Received 5+ reviews mentioning respect', 'https://pepper-app.com/badges/respectful.png', 'review_count', 5),
('Verified Dater', 'Met 5+ matches in person (proximity verified)', 'https://pepper-app.com/badges/verified-dater.png', 'review_count', 5);

-- Insert badge criteria
INSERT INTO review_badges (badge_id, min_reviews, min_average_rating, review_type) 
SELECT id, 10, 4.5, 'all' FROM badges WHERE name = 'Highly Rated';

INSERT INTO review_badges (badge_id, min_reviews, min_average_rating, review_type) 
SELECT id, 20, 3.0, 'all' FROM badges WHERE name = 'Conversation Catalyst';

INSERT INTO review_badges (badge_id, min_reviews, min_average_rating, review_type) 
SELECT id, 5, 4.0, 'all' FROM badges WHERE name = 'Respectful Responder';

INSERT INTO review_badges (badge_id, min_reviews, min_average_rating, review_type) 
SELECT id, 5, 3.0, 'verified_only' FROM badges WHERE name = 'Verified Dater';

-- Function to check if review can be submitted
CREATE OR REPLACE FUNCTION can_submit_review(
  p_reviewer_id UUID,
  p_match_id UUID
) RETURNS BOOLEAN AS $$
DECLARE
  v_message_count INTEGER;
  v_conversation_duration INTERVAL;
  v_match_date TIMESTAMPTZ;
BEGIN
  -- Get match details
  SELECT matched_at INTO v_match_date
  FROM matches
  WHERE id = p_match_id
  AND unmatched_at IS NULL
  AND (user_a_id = p_reviewer_id OR user_b_id = p_reviewer_id);
  
  IF v_match_date IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Check message count
  SELECT COUNT(*) INTO v_message_count
  FROM messages m
  JOIN conversations c ON m.conversation_id = c.id
  WHERE c.match_id = p_match_id
  AND m.sender_id = p_reviewer_id
  AND m.deleted_at IS NULL;
  
  -- Must have sent at least 3 messages
  IF v_message_count < 3 THEN
    RETURN FALSE;
  END IF;
  
  -- Must have been matched for at least 24 hours
  v_conversation_duration := CURRENT_TIMESTAMP - v_match_date;
  IF v_conversation_duration < INTERVAL '24 hours' THEN
    RETURN FALSE;
  END IF;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to update user review stats
CREATE OR REPLACE FUNCTION update_user_review_stats()
RETURNS TRIGGER AS $$
DECLARE
  v_avg_rating DECIMAL(3,2);
  v_review_count INTEGER;
BEGIN
  -- Calculate new average rating
  SELECT 
    AVG(rating)::DECIMAL(3,2),
    COUNT(*)
  INTO v_avg_rating, v_review_count
  FROM reviews
  WHERE reviewed_user_id = NEW.reviewed_user_id
  AND status = 'active';
  
  -- Update user stats (we'll add these columns to users table)
  -- For now, we'll store in a separate stats table or user metadata
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update stats after review
CREATE TRIGGER update_review_stats_after_insert
AFTER INSERT ON reviews
FOR EACH ROW
EXECUTE FUNCTION update_user_review_stats();

CREATE TRIGGER update_review_stats_after_update
AFTER UPDATE OF rating, status ON reviews
FOR EACH ROW
EXECUTE FUNCTION update_user_review_stats();

-- Add review stats columns to users table
ALTER TABLE users 
ADD COLUMN average_rating DECIMAL(3,2) DEFAULT 0.00,
ADD COLUMN total_reviews INTEGER DEFAULT 0;