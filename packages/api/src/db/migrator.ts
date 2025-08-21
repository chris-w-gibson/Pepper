import { Kysely, Migrator, FileMigrationProvider, sql } from 'kysely';
import { promises as fs } from 'fs';
import path from 'path';
import { db } from './index';
import type { Database } from './types';

// Create migration provider
const migrationProvider = new FileMigrationProvider({
  fs,
  path,
  migrationFolder: path.join(__dirname, 'migrations'),
});

// Create migrator instance
export const migrator = new Migrator({
  db,
  provider: migrationProvider,
});

// Migration utilities
export async function runMigrations(): Promise<void> {
  const { error, results } = await migrator.migrateToLatest();

  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.log(`Migration "${it.migrationName}" was executed successfully`);
    } else if (it.status === 'Error') {
      console.error(`Failed to execute migration "${it.migrationName}"`);
    }
  });

  if (error) {
    console.error('Failed to migrate');
    console.error(error);
    throw error;
  }
}

export async function rollbackMigration(): Promise<void> {
  const { error, results } = await migrator.migrateDown();

  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.log(`Migration "${it.migrationName}" was rolled back successfully`);
    } else if (it.status === 'Error') {
      console.error(`Failed to rollback migration "${it.migrationName}"`);
    }
  });

  if (error) {
    console.error('Failed to rollback migration');
    console.error(error);
    throw error;
  }
}

export async function getMigrationStatus(): Promise<{
  executed: string[];
  pending: string[];
}> {
  const migrations = await migrator.getMigrations();
  
  const executed = migrations
    .filter(m => m.executedAt !== undefined)
    .map(m => m.name);
    
  const pending = migrations
    .filter(m => m.executedAt === undefined)
    .map(m => m.name);
    
  return { executed, pending };
}

// CLI script for running migrations
if (require.main === module) {
  const command = process.argv[2];

  async function main() {
    switch (command) {
      case 'up':
        console.log('Running migrations...');
        await runMigrations();
        console.log('Migrations completed');
        break;
        
      case 'down':
        console.log('Rolling back last migration...');
        await rollbackMigration();
        console.log('Rollback completed');
        break;
        
      case 'status':
        console.log('Checking migration status...');
        const status = await getMigrationStatus();
        console.log('Executed migrations:', status.executed);
        console.log('Pending migrations:', status.pending);
        break;
        
      default:
        console.log('Usage: npm run migrate [up|down|status]');
        process.exit(1);
    }
    
    await db.destroy();
    process.exit(0);
  }

  main().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}