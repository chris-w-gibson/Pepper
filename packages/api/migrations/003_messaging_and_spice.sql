-- Conversations table
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_message_at TIMESTAMP WITH TIME ZONE,
    message_count INTEGER DEFAULT 0,
    UNIQUE(match_id)
);

-- Messages table
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP WITH TIME ZONE,
    edited_at TIMESTAMP WITH TIME ZONE,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for messages
CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_sender_id ON messages(sender_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);

-- Spice messages table (one-way messages using peppers)
CREATE TABLE spice_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    pepper_cost INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    responded_at TIMESTAMP WITH TIME ZONE,
    refunded_at TIMESTAMP WITH TIME ZONE,
    transaction_id UUID REFERENCES pepper_transactions(id),
    CONSTRAINT spice_no_self_message CHECK (sender_id != recipient_id)
);

-- Indexes for spice messages
CREATE INDEX idx_spice_messages_sender_id ON spice_messages(sender_id);
CREATE INDEX idx_spice_messages_recipient_id ON spice_messages(recipient_id);
CREATE INDEX idx_spice_messages_expires_at ON spice_messages(expires_at);
CREATE INDEX idx_spice_messages_pending_refund ON spice_messages(expires_at) 
    WHERE responded_at IS NULL AND refunded_at IS NULL;

-- Message reactions table
CREATE TABLE message_reactions (
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji VARCHAR(10) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (message_id, user_id, emoji)
);

-- Function to create conversation when match is created
CREATE OR REPLACE FUNCTION create_conversation_for_match()
RETURNS TRIGGER AS $$
BEGIN
    -- Only create conversation for new matches (not re-matches)
    IF NEW.unmatched_at IS NULL AND OLD.unmatched_at IS NOT NULL THEN
        INSERT INTO conversations (match_id)
        VALUES (NEW.id)
        ON CONFLICT (match_id) DO NOTHING;
    ELSIF TG_OP = 'INSERT' THEN
        INSERT INTO conversations (match_id)
        VALUES (NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to create conversations
CREATE TRIGGER trigger_create_conversation
AFTER INSERT OR UPDATE OF unmatched_at ON matches
FOR EACH ROW EXECUTE FUNCTION create_conversation_for_match();

-- Function to update conversation stats
CREATE OR REPLACE FUNCTION update_conversation_stats()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Update conversation
        UPDATE conversations 
        SET last_message_at = NEW.created_at,
            message_count = message_count + 1
        WHERE id = NEW.conversation_id;
        
        -- Update match last_message_at
        UPDATE matches 
        SET last_message_at = NEW.created_at
        WHERE id = (SELECT match_id FROM conversations WHERE id = NEW.conversation_id);
        
        -- Track message task completion
        PERFORM pg_notify('task_complete', json_build_object(
            'user_id', NEW.sender_id,
            'task_type', 'send_message'
        )::text);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update conversation stats
CREATE TRIGGER trigger_update_conversation_stats
AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION update_conversation_stats();

-- Function to check streak continuation
CREATE OR REPLACE FUNCTION check_streak_continuation()
RETURNS TRIGGER AS $$
DECLARE
    match_record RECORD;
    other_user_id UUID;
    last_message_window TIMESTAMP WITH TIME ZONE;
    has_both_messaged BOOLEAN;
BEGIN
    -- Get match details
    SELECT m.*, c.id as conv_id
    INTO match_record
    FROM matches m
    JOIN conversations c ON c.match_id = m.id
    WHERE c.id = NEW.conversation_id;
    
    -- Determine other user
    IF match_record.user_a_id = NEW.sender_id THEN
        other_user_id := match_record.user_b_id;
    ELSE
        other_user_id := match_record.user_a_id;
    END IF;
    
    -- Calculate 24-hour window
    last_message_window := CURRENT_TIMESTAMP - INTERVAL '24 hours';
    
    -- Check if both users have messaged in the last 24 hours
    SELECT EXISTS(
        SELECT 1 FROM messages 
        WHERE conversation_id = NEW.conversation_id 
        AND sender_id = NEW.sender_id 
        AND created_at > last_message_window
    ) AND EXISTS(
        SELECT 1 FROM messages 
        WHERE conversation_id = NEW.conversation_id 
        AND sender_id = other_user_id 
        AND created_at > last_message_window
    ) INTO has_both_messaged;
    
    -- Update streak if both have messaged
    IF has_both_messaged THEN
        UPDATE matches 
        SET streak_count = streak_count + 1,
            conversation_started_at = COALESCE(conversation_started_at, CURRENT_TIMESTAMP)
        WHERE id = match_record.id
        AND (last_message_at IS NULL OR last_message_at < last_message_window);
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for streak checking
CREATE TRIGGER trigger_check_streak
AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION check_streak_continuation();

-- Add notification preferences to users
ALTER TABLE users
ADD COLUMN notification_preferences JSONB DEFAULT '{
    "messages": true,
    "matches": true,
    "spice_messages": true,
    "daily_tasks": true,
    "streak_reminders": true
}'::jsonb;