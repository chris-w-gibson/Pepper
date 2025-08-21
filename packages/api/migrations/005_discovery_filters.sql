-- Add discovery_filters column to profiles table
ALTER TABLE profiles
ADD COLUMN discovery_filters JSON DEFAULT NULL;

-- Create index for users who have set filters
CREATE INDEX idx_profiles_discovery_filters 
ON profiles(user_id) 
WHERE discovery_filters IS NOT NULL;

-- Add location_source column if not exists
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS location_source TEXT DEFAULT NULL;

-- Create indexes for common filter queries
CREATE INDEX idx_users_dating_type ON users(dating_type);
CREATE INDEX idx_users_is_verified ON users(is_verified);
CREATE INDEX idx_users_last_active_at ON users(last_active_at);
CREATE INDEX idx_profiles_has_photo ON profiles(user_id) WHERE photo_urls IS NOT NULL;

-- Add comment explaining the JSON structure
COMMENT ON COLUMN profiles.discovery_filters IS 'User discovery filter preferences as JSON: {distanceKm, minAge, maxAge, datingTypes[], isVerifiedOnly, hasPhotoOnly, activeInLastDays}';