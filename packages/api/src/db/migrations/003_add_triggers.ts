import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Create update_updated_at function
  await sql`
    CREATE OR REPLACE FUNCTION update_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `.execute(db);

  // Add updated_at triggers
  const tablesWithUpdatedAt = [
    'users', 'profiles', 'messages', 'reviews', 
    'push_tokens', 'pepper_plus_subscriptions', 'feature_flags'
  ];

  for (const table of tablesWithUpdatedAt) {
    await sql`
      CREATE TRIGGER update_${sql.raw(table)}_updated_at
      BEFORE UPDATE ON ${sql.table(table)}
      FOR EACH ROW
      EXECUTE FUNCTION update_updated_at();
    `.execute(db);
  }

  // Create match detection trigger
  await sql`
    CREATE OR REPLACE FUNCTION check_mutual_follow()
    RETURNS TRIGGER AS $$
    DECLARE
      match_exists BOOLEAN;
      conversation_uuid UUID;
    BEGIN
      -- Check if this creates a mutual follow
      SELECT EXISTS(
        SELECT 1 FROM follows 
        WHERE follower_id = NEW.following_id 
        AND following_id = NEW.follower_id
        AND unfollowed_at IS NULL
      ) INTO match_exists;

      IF match_exists AND NEW.unfollowed_at IS NULL THEN
        -- Generate conversation ID
        conversation_uuid := uuid_generate_v4();
        
        -- Create match record (avoid duplicates)
        INSERT INTO matches (user_a_id, user_b_id, conversation_id)
        SELECT 
          LEAST(NEW.follower_id, NEW.following_id),
          GREATEST(NEW.follower_id, NEW.following_id),
          conversation_uuid
        WHERE NOT EXISTS (
          SELECT 1 FROM matches 
          WHERE user_a_id = LEAST(NEW.follower_id, NEW.following_id)
          AND user_b_id = GREATEST(NEW.follower_id, NEW.following_id)
          AND unmatched_at IS NULL
        );
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `.execute(db);

  await sql`
    CREATE TRIGGER trigger_check_mutual_follow
    AFTER INSERT OR UPDATE ON follows
    FOR EACH ROW
    EXECUTE FUNCTION check_mutual_follow();
  `.execute(db);

  // Create unfollow trigger to remove matches
  await sql`
    CREATE OR REPLACE FUNCTION handle_unfollow()
    RETURNS TRIGGER AS $$
    BEGIN
      IF NEW.unfollowed_at IS NOT NULL AND OLD.unfollowed_at IS NULL THEN
        -- Mark match as unmatched
        UPDATE matches 
        SET unmatched_at = CURRENT_TIMESTAMP
        WHERE unmatched_at IS NULL
        AND (
          (user_a_id = NEW.follower_id AND user_b_id = NEW.following_id) OR
          (user_a_id = NEW.following_id AND user_b_id = NEW.follower_id)
        );
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `.execute(db);

  await sql`
    CREATE TRIGGER trigger_handle_unfollow
    AFTER UPDATE ON follows
    FOR EACH ROW
    WHEN (NEW.unfollowed_at IS NOT NULL AND OLD.unfollowed_at IS NULL)
    EXECUTE FUNCTION handle_unfollow();
  `.execute(db);

  // Create pepper transaction balance update trigger
  await sql`
    CREATE OR REPLACE FUNCTION update_pepper_balance()
    RETURNS TRIGGER AS $$
    BEGIN
      -- Update user's pepper balance
      UPDATE users 
      SET pepper_balance = NEW.balance_after
      WHERE id = NEW.user_id;
      
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `.execute(db);

  await sql`
    CREATE TRIGGER trigger_update_pepper_balance
    AFTER INSERT ON pepper_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_pepper_balance();
  `.execute(db);

  // Create profile completeness update trigger
  await sql`
    CREATE OR REPLACE FUNCTION calculate_profile_completeness()
    RETURNS TRIGGER AS $$
    DECLARE
      completeness INTEGER := 0;
      photo_count INTEGER;
    BEGIN
      -- Base profile fields (50%)
      IF NEW.bio IS NOT NULL AND LENGTH(NEW.bio) > 20 THEN
        completeness := completeness + 20;
      END IF;
      
      IF NEW.interests IS NOT NULL AND array_length(NEW.interests, 1) >= 3 THEN
        completeness := completeness + 15;
      END IF;
      
      IF NEW.social_links IS NOT NULL AND jsonb_typeof(NEW.social_links) = 'object' THEN
        completeness := completeness + 15;
      END IF;
      
      -- Photos (30%)
      SELECT COUNT(*) INTO photo_count
      FROM user_photos
      WHERE user_id = NEW.user_id
      AND moderation_status = 'approved';
      
      completeness := completeness + LEAST(photo_count * 10, 30);
      
      -- User verification (20%)
      IF EXISTS (
        SELECT 1 FROM users 
        WHERE id = NEW.user_id AND is_verified = true
      ) THEN
        completeness := completeness + 20;
      END IF;
      
      -- Update user profile completeness
      UPDATE users 
      SET profile_completeness = completeness
      WHERE id = NEW.user_id;
      
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `.execute(db);

  await sql`
    CREATE TRIGGER trigger_profile_completeness
    AFTER INSERT OR UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION calculate_profile_completeness();
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  // Drop triggers
  await sql`DROP TRIGGER IF EXISTS trigger_profile_completeness ON profiles`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trigger_update_pepper_balance ON pepper_transactions`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trigger_handle_unfollow ON follows`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trigger_check_mutual_follow ON follows`.execute(db);
  
  const tablesWithUpdatedAt = [
    'users', 'profiles', 'messages', 'reviews', 
    'push_tokens', 'pepper_plus_subscriptions', 'feature_flags'
  ];
  
  for (const table of tablesWithUpdatedAt) {
    await sql`DROP TRIGGER IF EXISTS update_${sql.raw(table)}_updated_at ON ${sql.table(table)}`.execute(db);
  }
  
  // Drop functions
  await sql`DROP FUNCTION IF EXISTS calculate_profile_completeness()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS update_pepper_balance()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS handle_unfollow()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS check_mutual_follow()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS update_updated_at()`.execute(db);
}