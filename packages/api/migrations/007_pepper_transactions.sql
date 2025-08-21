-- US-008: Pepper Wallet & Balance Display
-- Create pepper_transactions table to track all pepper movements

CREATE TABLE pepper_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('credit', 'debit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  category VARCHAR(50) NOT NULL CHECK (category IN ('daily_task', 'spice_up', 'refund', 'referral', 'milestone', 'purchase')),
  description TEXT NOT NULL,
  metadata JSONB,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Indexes for performance
  INDEX idx_pepper_transactions_user_id (user_id),
  INDEX idx_pepper_transactions_created_at (created_at DESC),
  INDEX idx_pepper_transactions_category (category),
  INDEX idx_pepper_transactions_user_date (user_id, created_at DESC)
);

-- Add trigger to ensure balance consistency
CREATE OR REPLACE FUNCTION check_pepper_balance()
RETURNS TRIGGER AS $$
BEGIN
  -- Get the current balance from users table
  DECLARE
    current_balance INTEGER;
  BEGIN
    SELECT pepper_balance INTO current_balance
    FROM users
    WHERE id = NEW.user_id
    FOR UPDATE;
    
    -- Verify the balance_after matches expected value
    IF NEW.type = 'credit' THEN
      IF NEW.balance_after != current_balance + NEW.amount THEN
        RAISE EXCEPTION 'Invalid balance_after for credit transaction';
      END IF;
    ELSE -- debit
      IF NEW.balance_after != current_balance - NEW.amount THEN
        RAISE EXCEPTION 'Invalid balance_after for debit transaction';
      END IF;
      IF NEW.balance_after < 0 THEN
        RAISE EXCEPTION 'Insufficient pepper balance';
      END IF;
    END IF;
    
    RETURN NEW;
  END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_pepper_balance_trigger
BEFORE INSERT ON pepper_transactions
FOR EACH ROW
EXECUTE FUNCTION check_pepper_balance();

-- Add comment for documentation
COMMENT ON TABLE pepper_transactions IS 'Tracks all pepper currency transactions for US-008 wallet feature';