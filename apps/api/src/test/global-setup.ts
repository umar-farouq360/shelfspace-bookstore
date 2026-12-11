import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

const DEFAULT_TEST_URL = 'postgresql://shelfspace:shelfspace@localhost:5432/shelfspace_test';

/** Creates the dedicated test database if needed and applies the committed migrations. */
export default async function globalSetup(): Promise<void> {
  const testUrl = new URL(process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_URL);
  const databaseName = testUrl.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(databaseName)) {
    throw new Error(`Unsafe test database name: ${databaseName}`);
  }

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const existing = await admin.query('select 1 from pg_database where datname = $1', [
      databaseName,
    ]);
    if (existing.rowCount === 0) await admin.query(`create database ${databaseName}`);
  } finally {
    await admin.end();
  }

  const pool = new Pool({ connectionString: testUrl.toString() });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.resolve(
        fileURLToPath(new URL('../../drizzle', import.meta.url))
      ),
    });
  } finally {
    await pool.end();
  }
}
