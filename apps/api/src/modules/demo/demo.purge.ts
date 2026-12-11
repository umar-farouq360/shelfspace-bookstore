import { and, eq, inArray, lte } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { storeMemberships, stores, users } from '../../db/schema/index.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Deletes the given demo users together with every store they own. Stores are removed first
 * because they have no foreign key to users; memberships, sessions and refresh tokens cascade.
 * The isDemo conditions make it impossible for this to touch a real account.
 */
async function deleteDemoUsers(tx: Transaction, userIds: string[]): Promise<number> {
  if (userIds.length === 0) return 0;
  const demoUserIds = tx
    .select({ id: users.id })
    .from(users)
    .where(and(inArray(users.id, userIds), eq(users.isDemo, true)));

  await tx
    .delete(stores)
    .where(
      and(
        eq(stores.isDemo, true),
        inArray(
          stores.id,
          tx
            .select({ storeId: storeMemberships.storeId })
            .from(storeMemberships)
            .where(inArray(storeMemberships.userId, demoUserIds))
        )
      )
    );
  const removed = await tx
    .delete(users)
    .where(and(inArray(users.id, userIds), eq(users.isDemo, true)))
    .returning({ id: users.id });
  return removed.length;
}

export async function deleteDemoUser(userId: string): Promise<void> {
  await db.transaction((tx) => deleteDemoUsers(tx, [userId]));
}

/** Removes every sandbox whose expiry has passed. Returns how many users were deleted. */
export async function purgeExpiredDemos(now: Date = new Date()): Promise<number> {
  return db.transaction(async (tx) => {
    const expired = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.isDemo, true), lte(users.demoExpiresAt, now)));
    return deleteDemoUsers(
      tx,
      expired.map((row) => row.id)
    );
  });
}
