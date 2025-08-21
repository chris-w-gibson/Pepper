import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Performance indexes for common queries
  
  // Discovery queries
  await db.schema
    .createIndex('idx_users_location')
    .on('profiles')
    .columns(['location_lat', 'location_lng'])
    .where('location_lat', 'is not', null)
    .execute();
  
  await db.schema
    .createIndex('idx_users_active_verified')
    .on('users')
    .columns(['is_active', 'is_verified', 'created_at'])
    .where('is_suspended', '=', false)
    .execute();
  
  // Message queries
  await db.schema
    .createIndex('idx_messages_conversation_created')
    .on('messages')
    .columns(['conversation_id', 'created_at'])
    .where('deleted_at', 'is', null)
    .execute();
  
  await db.schema
    .createIndex('idx_messages_unread')
    .on('messages')
    .columns(['conversation_id', 'sender_id'])
    .where('read_at', 'is', null)
    .execute();
  
  // Match queries
  await db.schema
    .createIndex('idx_matches_active')
    .on('matches')
    .columns(['user_a_id', 'user_b_id'])
    .where('unmatched_at', 'is', null)
    .execute();
  
  // Follow queries
  await db.schema
    .createIndex('idx_follows_active')
    .on('follows')
    .columns(['follower_id', 'following_id'])
    .where('unfollowed_at', 'is', null)
    .execute();
  
  // Review queries
  await db.schema
    .createIndex('idx_reviews_active')
    .on('reviews')
    .columns(['reviewed_id', 'rating'])
    .where('flagged_at', 'is', null)
    .execute();
  
  // Task queries
  await db.schema
    .createIndex('idx_daily_tasks_incomplete')
    .on('daily_tasks')
    .columns(['user_id', 'task_date'])
    .where('completed_at', 'is', null)
    .execute();
  
  // Pepper transaction queries
  await db.schema
    .createIndex('idx_pepper_transactions_recent')
    .on('pepper_transactions')
    .columns(['user_id', 'created_at'])
    .execute();
  
  // Subscription queries
  await db.schema
    .createIndex('idx_pepper_plus_active')
    .on('pepper_plus_subscriptions')
    .columns(['user_id', 'status'])
    .where('status', '=', 'active')
    .execute();
  
  // OTP session queries
  await db.schema
    .createIndex('idx_otp_sessions_active')
    .on('otp_sessions')
    .columns(['recipient', 'expires_at'])
    .where('verified_at', 'is', null)
    .execute();

  // Composite indexes for complex queries
  await db.schema
    .createIndex('idx_users_discovery')
    .on('users')
    .columns(['is_active', 'is_suspended', 'is_pepper_plus', 'created_at'])
    .execute();

  // Full text search indexes (PostgreSQL specific)
  await sql`
    CREATE INDEX idx_profiles_bio_fts ON profiles 
    USING gin(to_tsvector('english', bio))
  `.execute(db);

  await sql`
    CREATE INDEX idx_users_username_trgm ON users 
    USING gin(username gin_trgm_ops)
  `.execute(db);

  // Enable required extensions
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  // Drop indexes in reverse order
  await db.schema.dropIndex('idx_users_username_trgm').execute();
  await db.schema.dropIndex('idx_profiles_bio_fts').execute();
  await db.schema.dropIndex('idx_users_discovery').execute();
  await db.schema.dropIndex('idx_otp_sessions_active').execute();
  await db.schema.dropIndex('idx_pepper_plus_active').execute();
  await db.schema.dropIndex('idx_pepper_transactions_recent').execute();
  await db.schema.dropIndex('idx_daily_tasks_incomplete').execute();
  await db.schema.dropIndex('idx_reviews_active').execute();
  await db.schema.dropIndex('idx_follows_active').execute();
  await db.schema.dropIndex('idx_matches_active').execute();
  await db.schema.dropIndex('idx_messages_unread').execute();
  await db.schema.dropIndex('idx_messages_conversation_created').execute();
  await db.schema.dropIndex('idx_users_active_verified').execute();
  await db.schema.dropIndex('idx_users_location').execute();
}