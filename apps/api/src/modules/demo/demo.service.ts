import { randomBytes, randomUUID } from 'node:crypto';
import { and, count, eq, gt, sql } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../db/index.js';
import { storeMemberships, stores, users } from '../../db/schema/index.js';
import { isUniqueViolation } from '../../lib/db-errors.js';
import { AppError } from '../../lib/errors.js';
import { hashPassword } from '../auth/auth.passwords.js';
import { startSession, type IssuedSession } from '../auth/auth.service.js';
import { purgeExpiredDemos } from './demo.purge.js';
import { DEMO_STORE_TEMPLATE } from './demo.template.js';

const CAPACITY_LOCK_KEY = 'shelfspace_demo_capacity';
const MAX_SLUG_ATTEMPTS = 3;

/**
 * Creates a brand-new private sandbox (user, owner membership, store) and signs it in.
 * Nothing is shared between visitors, so a demo can be written to freely.
 */
export async function createDemoSession(): Promise<IssuedSession> {
  await purgeExpiredDemos();

  // Nobody can learn this password: it is random, never returned, and demo users cannot log in.
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
  const demoExpiresAt = new Date(Date.now() + env.DEMO_TTL_HOURS * 60 * 60 * 1000);

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.transaction(async (tx) => {
        // Serialise the capacity check so concurrent requests cannot overshoot the cap.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${CAPACITY_LOCK_KEY}))`);
        const [active] = await tx
          .select({ total: count() })
          .from(users)
          .where(and(eq(users.isDemo, true), gt(users.demoExpiresAt, new Date())));
        if ((active?.total ?? 0) >= env.DEMO_MAX_ACTIVE) {
          throw new AppError(
            503,
            'DEMO_UNAVAILABLE',
            'The demo is busy right now. Please try again in a few minutes.'
          );
        }

        const [user] = await tx
          .insert(users)
          .values({
            email: `demo-${randomUUID()}@demo.shelfspace.invalid`,
            name: 'Demo visitor',
            passwordHash,
            isDemo: true,
            demoExpiresAt,
          })
          .returning();
        if (!user) throw new Error('Failed to create demo user');

        const [store] = await tx
          .insert(stores)
          .values({
            ...DEMO_STORE_TEMPLATE,
            address: DEMO_STORE_TEMPLATE.address ?? null,
            storeNotice: DEMO_STORE_TEMPLATE.storeNotice,
            slug: `demo-${randomBytes(5).toString('hex')}`,
            published: false,
            isDemo: true,
          })
          .returning({ id: stores.id });
        if (!store) throw new Error('Failed to create demo store');

        await tx
          .insert(storeMemberships)
          .values({ storeId: store.id, userId: user.id, role: 'owner' });
        return startSession(tx, user);
      });
    } catch (error) {
      // A random slug collision is astronomically unlikely, but retrying is cheap.
      if (isUniqueViolation(error) && attempt < MAX_SLUG_ATTEMPTS) continue;
      throw error;
    }
  }
}
