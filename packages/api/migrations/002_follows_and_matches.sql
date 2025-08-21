-- Follows table (represents the dating pool)
CREATE TABLE follows (
    follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, following_id),
    CONSTRAINT follows_no_self_follow CHECK (follower_id != following_id)
);

-- Indexes for efficient queries
CREATE INDEX idx_follows_follower_id ON follows(follower_id);
CREATE INDEX idx_follows_following_id ON follows(following_id);

-- Matches table (mutual follows)
CREATE TABLE matches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    matched_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    unmatched_at TIMESTAMP WITH TIME ZONE,
    conversation_started_at TIMESTAMP WITH TIME ZONE,
    streak_count INTEGER DEFAULT 0,
    last_message_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT matches_user_order CHECK (user_a_id < user_b_id),
    CONSTRAINT matches_unique_pair UNIQUE (user_a_id, user_b_id)
);

-- Indexes for matches
CREATE INDEX idx_matches_user_a ON matches(user_a_id);
CREATE INDEX idx_matches_user_b ON matches(user_b_id);
CREATE INDEX idx_matches_active ON matches(unmatched_at) WHERE unmatched_at IS NULL;

-- Add follower/following counts to users table
ALTER TABLE users 
ADD COLUMN follower_count INTEGER DEFAULT 0,
ADD COLUMN following_count INTEGER DEFAULT 0;

-- Function to update follower/following counts
CREATE OR REPLACE FUNCTION update_follow_counts()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Increment counts
        UPDATE users SET following_count = following_count + 1 WHERE id = NEW.follower_id;
        UPDATE users SET follower_count = follower_count + 1 WHERE id = NEW.following_id;
    ELSIF TG_OP = 'DELETE' THEN
        -- Decrement counts
        UPDATE users SET following_count = following_count - 1 WHERE id = OLD.follower_id;
        UPDATE users SET follower_count = follower_count - 1 WHERE id = OLD.following_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Trigger to maintain follower/following counts
CREATE TRIGGER trigger_update_follow_counts
AFTER INSERT OR DELETE ON follows
FOR EACH ROW EXECUTE FUNCTION update_follow_counts();

-- Function to check and create match when mutual follow occurs
CREATE OR REPLACE FUNCTION check_mutual_follow()
RETURNS TRIGGER AS $$
DECLARE
    mutual_exists BOOLEAN;
BEGIN
    -- Check if the reverse follow exists
    SELECT EXISTS(
        SELECT 1 FROM follows 
        WHERE follower_id = NEW.following_id 
        AND following_id = NEW.follower_id
    ) INTO mutual_exists;
    
    IF mutual_exists THEN
        -- Create match with consistent ordering (smaller ID first)
        INSERT INTO matches (user_a_id, user_b_id)
        VALUES (
            LEAST(NEW.follower_id, NEW.following_id),
            GREATEST(NEW.follower_id, NEW.following_id)
        )
        ON CONFLICT (user_a_id, user_b_id) 
        DO UPDATE SET unmatched_at = NULL, matched_at = CURRENT_TIMESTAMP
        WHERE matches.unmatched_at IS NOT NULL;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to create matches
CREATE TRIGGER trigger_check_mutual_follow
AFTER INSERT ON follows
FOR EACH ROW EXECUTE FUNCTION check_mutual_follow();

-- Function to handle unfollow and unmatch
CREATE OR REPLACE FUNCTION handle_unfollow()
RETURNS TRIGGER AS $$
BEGIN
    -- Mark match as unmatched
    UPDATE matches 
    SET unmatched_at = CURRENT_TIMESTAMP
    WHERE unmatched_at IS NULL
    AND (
        (user_a_id = LEAST(OLD.follower_id, OLD.following_id) 
         AND user_b_id = GREATEST(OLD.follower_id, OLD.following_id))
    );
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Trigger to handle unmatches
CREATE TRIGGER trigger_handle_unfollow
AFTER DELETE ON follows
FOR EACH ROW EXECUTE FUNCTION handle_unfollow();