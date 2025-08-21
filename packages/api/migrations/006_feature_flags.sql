-- Create table for feature flag configurations
CREATE TABLE feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  config JSONB NOT NULL,
  rollout_percentage INTEGER DEFAULT 0 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
  targeted_user_ids TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by UUID REFERENCES users(id)
);

-- Create table for feature flag exposure tracking
CREATE TABLE feature_flag_exposures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  feature_flag_name VARCHAR(100) NOT NULL,
  variant VARCHAR(50) NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_feature_flags_name ON feature_flags(name) WHERE is_active = true;
CREATE INDEX idx_feature_flag_exposures_user ON feature_flag_exposures(user_id);
CREATE INDEX idx_feature_flag_exposures_flag ON feature_flag_exposures(feature_flag_name);
CREATE INDEX idx_feature_flag_exposures_created ON feature_flag_exposures(created_at);

-- Add comment explaining the feature flag system
COMMENT ON TABLE feature_flags IS 'Remote configuration for A/B testing and feature rollouts';
COMMENT ON COLUMN feature_flags.config IS 'Feature-specific configuration as JSON (e.g., discovery weights)';
COMMENT ON TABLE feature_flag_exposures IS 'Tracks user exposure to feature flag variants for analytics';