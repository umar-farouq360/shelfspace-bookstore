import { pool } from './index.js';

try {
  await pool.query('select 1');
  console.info('Database connection is ready. Domain seed data will be added with feature modules.');
} finally {
  await pool.end();
}
