import { Kysely } from 'kysely';
import { PostgresJSDialect } from 'kysely-postgres-js';
import postgres from 'postgres';
import { Database } from './types';

const sql = postgres({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'pepper',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  // Connection pool optimization
  max: parseInt(process.env.DB_POOL_SIZE || '20'), // Increased pool size
  idle_timeout: parseInt(process.env.DB_IDLE_TIMEOUT || '30'), // 30 seconds
  connect_timeout: parseInt(process.env.DB_CONNECT_TIMEOUT || '10'), // 10 seconds
  // Performance optimizations
  prepare: true, // Use prepared statements for better performance
  types: {
    // Ensure proper type handling for JSONB arrays
    bigint: postgres.BigInt,
  },
});

export const db = new Kysely<Database>({
  dialect: new PostgresJSDialect({
    postgres: sql,
  }),
});

// Graceful shutdown
process.on('SIGINT', async () => {
  await db.destroy();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await db.destroy();
  process.exit(0);
});

export type { Database } from './types';
