import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Badges table
  await db.schema
    .createTable('badges')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('name', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('description', 'text', (col) => col.notNull())
    .addColumn('icon_url', 'text')
    .addColumn('criteria', 'jsonb', (col) => col.notNull())
    .addColumn('is_active', 'boolean', (col) => col.defaultTo(true).notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // User badges table
  await db.schema
    .createTable('user_badges')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('badge_id', 'uuid', (col) => col.references('badges.id').onDelete('cascade').notNull())
    .addColumn('awarded_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('reason', 'text')
    .addUniqueConstraint('unique_user_badge', ['user_id', 'badge_id'])
    .execute();

  // Reviews table
  await db.schema
    .createTable('reviews')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('reviewer_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('reviewed_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('match_id', 'uuid', (col) => col.references('matches.id').onDelete('cascade').notNull())
    .addColumn('rating', 'integer', (col) => col.notNull())
    .addColumn('comment', 'text')
    .addColumn('is_verified_meeting', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('flagged_at', 'timestamptz')
    .addColumn('flag_reason', 'varchar(50)')
    .addColumn('moderation_status', 'varchar(20)', (col) => col.defaultTo('pending'))
    .addColumn('moderated_at', 'timestamptz')
    .addColumn('moderator_notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addUniqueConstraint('unique_match_review', ['reviewer_id', 'reviewed_id', 'match_id'])
    .execute();

  // ID verifications table
  await db.schema
    .createTable('id_verifications')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('document_type', 'varchar(50)', (col) => col.notNull())
    .addColumn('document_number', 'varchar(100)')
    .addColumn('extracted_name', 'varchar(255)')
    .addColumn('extracted_dob', 'date')
    .addColumn('face_match_score', 'decimal(5,4)')
    .addColumn('verification_status', 'varchar(20)', (col) => col.notNull())
    .addColumn('rejection_reason', 'text')
    .addColumn('manual_review_needed', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('reviewed_by', 'uuid')
    .addColumn('reviewed_at', 'timestamptz')
    .addColumn('expires_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Push tokens table
  await db.schema
    .createTable('push_tokens')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('token', 'text', (col) => col.notNull())
    .addColumn('platform', 'varchar(10)', (col) => col.notNull())
    .addColumn('device_id', 'varchar(255)')
    .addColumn('is_active', 'boolean', (col) => col.defaultTo(true).notNull())
    .addColumn('error_count', 'integer', (col) => col.defaultTo(0).notNull())
    .addColumn('error_message', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Blocks table
  await db.schema
    .createTable('blocks')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('blocker_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('blocked_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('reason', 'varchar(50)')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addUniqueConstraint('unique_block', ['blocker_id', 'blocked_id'])
    .execute();

  // Reports table
  await db.schema
    .createTable('reports')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('reporter_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('reported_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('report_type', 'varchar(50)', (col) => col.notNull())
    .addColumn('reason', 'text', (col) => col.notNull())
    .addColumn('evidence', 'jsonb')
    .addColumn('status', 'varchar(20)', (col) => col.defaultTo('pending').notNull())
    .addColumn('resolution', 'text')
    .addColumn('resolved_by', 'uuid')
    .addColumn('resolved_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Pepper+ subscriptions table
  await db.schema
    .createTable('pepper_plus_subscriptions')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('platform', 'varchar(20)', (col) => col.notNull())
    .addColumn('product_id', 'varchar(100)', (col) => col.notNull())
    .addColumn('receipt_data', 'text')
    .addColumn('status', 'varchar(20)', (col) => col.notNull())
    .addColumn('expires_at', 'timestamptz')
    .addColumn('cancelled_at', 'timestamptz')
    .addColumn('trial_ends_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // User photos table
  await db.schema
    .createTable('user_photos')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('url', 'text', (col) => col.notNull())
    .addColumn('thumbnail_url', 'text')
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('is_primary', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('moderation_status', 'varchar(20)', (col) => col.defaultTo('pending'))
    .addColumn('moderation_score', 'decimal(5,4)')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Daily tasks table
  await db.schema
    .createTable('daily_tasks')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('task_type', 'varchar(50)', (col) => col.notNull())
    .addColumn('task_date', 'date', (col) => col.notNull())
    .addColumn('completed_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addUniqueConstraint('unique_daily_task', ['user_id', 'task_type', 'task_date'])
    .execute();

  // Feature flags table
  await db.schema
    .createTable('feature_flags')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('name', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('description', 'text')
    .addColumn('is_enabled', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('rollout_percentage', 'integer', (col) => col.defaultTo(0).notNull())
    .addColumn('config', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Create additional indexes
  await db.schema.createIndex('idx_user_badges_user').on('user_badges').column('user_id').execute();
  await db.schema.createIndex('idx_reviews_reviewer').on('reviews').column('reviewer_id').execute();
  await db.schema.createIndex('idx_reviews_reviewed').on('reviews').column('reviewed_id').execute();
  await db.schema.createIndex('idx_id_verifications_user').on('id_verifications').column('user_id').execute();
  await db.schema.createIndex('idx_push_tokens_user').on('push_tokens').column('user_id').execute();
  await db.schema.createIndex('idx_blocks_blocker').on('blocks').column('blocker_id').execute();
  await db.schema.createIndex('idx_blocks_blocked').on('blocks').column('blocked_id').execute();
  await db.schema.createIndex('idx_reports_reporter').on('reports').column('reporter_id').execute();
  await db.schema.createIndex('idx_reports_reported').on('reports').column('reported_id').execute();
  await db.schema.createIndex('idx_pepper_plus_user').on('pepper_plus_subscriptions').column('user_id').execute();
  await db.schema.createIndex('idx_user_photos_user').on('user_photos').column('user_id').execute();
  await db.schema.createIndex('idx_daily_tasks_user_date').on('daily_tasks').columns(['user_id', 'task_date']).execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('daily_tasks').execute();
  await db.schema.dropTable('user_photos').execute();
  await db.schema.dropTable('pepper_plus_subscriptions').execute();
  await db.schema.dropTable('reports').execute();
  await db.schema.dropTable('blocks').execute();
  await db.schema.dropTable('push_tokens').execute();
  await db.schema.dropTable('id_verifications').execute();
  await db.schema.dropTable('reviews').execute();
  await db.schema.dropTable('user_badges').execute();
  await db.schema.dropTable('badges').execute();
}