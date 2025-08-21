import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Enable UUID extension
  await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`.execute(db);

  // Users table
  await db.schema
    .createTable('users')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('username', 'varchar(30)', (col) => col.unique().notNull())
    .addColumn('phone', 'varchar(20)', (col) => col.unique())
    .addColumn('email', 'varchar(255)', (col) => col.unique())
    .addColumn('date_of_birth', 'date', (col) => col.notNull())
    .addColumn('dating_type', 'varchar(20)')
    .addColumn('pepper_balance', 'integer', (col) => col.defaultTo(0).notNull())
    .addColumn('is_verified', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('is_suspended', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('is_active', 'boolean', (col) => col.defaultTo(true).notNull())
    .addColumn('is_pepper_plus', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('pepper_plus_expires_at', 'timestamptz')
    .addColumn('profile_completeness', 'integer', (col) => col.defaultTo(0).notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Profiles table
  await db.schema
    .createTable('profiles')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('bio', 'text')
    .addColumn('interests', 'text[]')
    .addColumn('photo_urls', 'text[]')
    .addColumn('social_links', 'jsonb')
    .addColumn('location_lat', 'decimal(10, 8)')
    .addColumn('location_lng', 'decimal(11, 8)')
    .addColumn('location_accuracy', 'integer')
    .addColumn('location_source', 'varchar(10)')
    .addColumn('location_updated_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // OTP sessions table
  await db.schema
    .createTable('otp_sessions')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('channel', 'varchar(10)', (col) => col.notNull())
    .addColumn('recipient', 'varchar(255)', (col) => col.notNull())
    .addColumn('code', 'varchar(10)', (col) => col.notNull())
    .addColumn('attempts', 'integer', (col) => col.defaultTo(0).notNull())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('verified_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Follows table
  await db.schema
    .createTable('follows')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('follower_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('following_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('is_super_like', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('unfollowed_at', 'timestamptz')
    .addUniqueConstraint('unique_follow', ['follower_id', 'following_id'])
    .execute();

  // Matches table
  await db.schema
    .createTable('matches')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_a_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('user_b_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('conversation_id', 'uuid', (col) => col.notNull())
    .addColumn('matched_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('unmatched_at', 'timestamptz')
    .addUniqueConstraint('unique_match', ['user_a_id', 'user_b_id'])
    .execute();

  // Messages table
  await db.schema
    .createTable('messages')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('conversation_id', 'uuid', (col) => col.notNull())
    .addColumn('sender_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('content', 'text', (col) => col.notNull())
    .addColumn('reply_to_id', 'uuid')
    .addColumn('is_spice_message', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('read_at', 'timestamptz')
    .addColumn('reactions', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  // Pepper transactions table
  await db.schema
    .createTable('pepper_transactions')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`uuid_generate_v4()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade').notNull())
    .addColumn('amount', 'integer', (col) => col.notNull())
    .addColumn('balance_after', 'integer', (col) => col.notNull())
    .addColumn('category', 'varchar(50)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('reference_id', 'uuid')
    .addColumn('reference_type', 'varchar(50)')
    .addColumn('refund_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull())
    .execute();

  // Create indexes
  await db.schema.createIndex('idx_users_username').on('users').column('username').execute();
  await db.schema.createIndex('idx_users_phone').on('users').column('phone').where('phone', 'is not', null).execute();
  await db.schema.createIndex('idx_users_email').on('users').column('email').where('email', 'is not', null).execute();
  await db.schema.createIndex('idx_profiles_user_id').on('profiles').column('user_id').execute();
  await db.schema.createIndex('idx_follows_follower').on('follows').column('follower_id').execute();
  await db.schema.createIndex('idx_follows_following').on('follows').column('following_id').execute();
  await db.schema.createIndex('idx_messages_conversation').on('messages').column('conversation_id').execute();
  await db.schema.createIndex('idx_pepper_transactions_user').on('pepper_transactions').column('user_id').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('pepper_transactions').execute();
  await db.schema.dropTable('messages').execute();
  await db.schema.dropTable('matches').execute();
  await db.schema.dropTable('follows').execute();
  await db.schema.dropTable('otp_sessions').execute();
  await db.schema.dropTable('profiles').execute();
  await db.schema.dropTable('users').execute();
}