-- ID verification tables
CREATE TABLE id_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'approved', 'rejected', 'manual_review')),
  verification_type VARCHAR(50) NOT NULL CHECK (verification_type IN ('drivers_license', 'passport', 'id_card')),
  
  -- Extracted data from ID
  document_number VARCHAR(100),
  full_name VARCHAR(255),
  date_of_birth DATE,
  expiry_date DATE,
  
  -- Image storage
  front_image_url TEXT NOT NULL,
  back_image_url TEXT,
  selfie_image_url TEXT NOT NULL,
  
  -- Verification results
  ocr_confidence DECIMAL(3,2),
  face_match_confidence DECIMAL(3,2),
  liveness_check_passed BOOLEAN DEFAULT FALSE,
  
  -- Manual review fields
  review_notes TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  
  -- Rejection reason
  rejection_reason TEXT,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(user_id)
);

-- Create index for status queries
CREATE INDEX idx_id_verifications_status ON id_verifications(status);
CREATE INDEX idx_id_verifications_user_id ON id_verifications(user_id);

-- Age verification logs for compliance
CREATE TABLE age_verification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verification_id UUID REFERENCES id_verifications(id) ON DELETE SET NULL,
  age_at_verification INTEGER NOT NULL,
  is_minor BOOLEAN NOT NULL,
  blocked_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Function to update user verification status
CREATE OR REPLACE FUNCTION update_user_verification_status()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' THEN
    UPDATE users 
    SET is_verified = TRUE
    WHERE id = NEW.user_id;
  ELSIF NEW.status = 'rejected' THEN
    UPDATE users 
    SET is_verified = FALSE
    WHERE id = NEW.user_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update user verification status
CREATE TRIGGER update_user_verified
AFTER UPDATE OF status ON id_verifications
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION update_user_verification_status();

-- Function to check age and block minors
CREATE OR REPLACE FUNCTION check_age_verification()
RETURNS TRIGGER AS $$
DECLARE
  user_age INTEGER;
BEGIN
  -- Calculate age from extracted DOB
  IF NEW.date_of_birth IS NOT NULL THEN
    user_age := EXTRACT(YEAR FROM AGE(NEW.date_of_birth));
    
    -- Log age verification
    INSERT INTO age_verification_logs (
      user_id,
      verification_id,
      age_at_verification,
      is_minor,
      blocked_reason
    ) VALUES (
      NEW.user_id,
      NEW.id,
      user_age,
      user_age < 18,
      CASE WHEN user_age < 18 THEN 'User is under 18 years old' ELSE NULL END
    );
    
    -- Auto-reject if minor
    IF user_age < 18 THEN
      NEW.status := 'rejected';
      NEW.rejection_reason := 'User must be 18 years or older';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to check age before approval
CREATE TRIGGER check_age_before_approval
BEFORE UPDATE OF status ON id_verifications
FOR EACH ROW
WHEN (NEW.status = 'approved')
EXECUTE FUNCTION check_age_verification();