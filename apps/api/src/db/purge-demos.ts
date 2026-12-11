import { pool } from './index.js';
import { purgeExpiredDemos } from '../modules/demo/demo.purge.js';

const removed = await purgeExpiredDemos();
console.log(`Removed ${removed} expired demo sandbox(es).`);
await pool.end();
