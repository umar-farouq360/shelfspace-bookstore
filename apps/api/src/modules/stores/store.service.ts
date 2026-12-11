import { and, asc, eq } from 'drizzle-orm';
import type {
  CreateStoreRequest,
  Store,
  StoreMembership,
  UpdateStoreRequest,
} from '@shelfspace/shared';
import { db } from '../../db/index.js';
import { storeMemberships, stores, type StoreRow } from '../../db/schema/index.js';
import { isUniqueViolation } from '../../lib/db-errors.js';
import { AppError } from '../../lib/errors.js';

type MembershipRole = StoreMembership['role'];

export function toStore(row: StoreRow): Store {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    storeType: row.storeType,
    description: row.description,
    cityState: row.cityState,
    address: row.address,
    phone: row.phone,
    whatsapp: row.whatsapp,
    openingHours: row.openingHours,
    accentTheme: row.accentTheme,
    published: row.published,
    lowStockThreshold: row.lowStockThreshold,
    storeNotice: row.storeNotice,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const slugTaken = () =>
  new AppError(409, 'SLUG_TAKEN', 'This web address is already taken', {
    slug: ['This web address is already taken'],
  });

/** Empty strings from forms mean "clear this optional field". */
const emptyToNull = (value: string | undefined): string | null | undefined =>
  value === undefined ? undefined : value === '' ? null : value;

export async function listMemberships(userId: string): Promise<StoreMembership[]> {
  const rows = await db
    .select({ store: stores, role: storeMemberships.role })
    .from(storeMemberships)
    .innerJoin(stores, eq(storeMemberships.storeId, stores.id))
    .where(eq(storeMemberships.userId, userId))
    .orderBy(asc(stores.createdAt), asc(stores.id));
  return rows.map((row) => ({ store: toStore(row.store), role: row.role }));
}

/**
 * The single authorisation lookup for store-scoped work: returns the membership only if this
 * user belongs to this store. Callers answer "not found" for null so a store ID reveals nothing.
 */
export async function findMembership(
  userId: string,
  storeId: string
): Promise<{ store: Store; role: MembershipRole } | null> {
  const [row] = await db
    .select({ store: stores, role: storeMemberships.role })
    .from(storeMemberships)
    .innerJoin(stores, eq(storeMemberships.storeId, stores.id))
    .where(and(eq(storeMemberships.userId, userId), eq(storeMemberships.storeId, storeId)))
    .limit(1);
  return row ? { store: toStore(row.store), role: row.role } : null;
}

/** Creates the store and the creator's owner membership atomically. */
export async function createStore(
  userId: string,
  input: CreateStoreRequest
): Promise<StoreMembership> {
  try {
    return await db.transaction(async (tx) => {
      const [store] = await tx
        .insert(stores)
        .values({
          slug: input.slug,
          name: input.name,
          storeType: input.storeType,
          description: input.description,
          cityState: input.cityState,
          address: emptyToNull(input.address) ?? null,
          phone: input.phone,
          whatsapp: input.whatsapp,
          openingHours: input.openingHours,
          accentTheme: input.accentTheme,
          published: input.published,
          lowStockThreshold: input.lowStockThreshold,
          storeNotice: emptyToNull(input.storeNotice) ?? null,
        })
        .returning();
      if (!store) throw new Error('Failed to create store');
      await tx.insert(storeMemberships).values({ storeId: store.id, userId, role: 'owner' });
      return { store: toStore(store), role: 'owner' };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw slugTaken();
    throw error;
  }
}

export async function updateStore(storeId: string, input: UpdateStoreRequest): Promise<Store> {
  try {
    const [row] = await db
      .update(stores)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.storeType !== undefined ? { storeType: input.storeType } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.cityState !== undefined ? { cityState: input.cityState } : {}),
        ...(input.address !== undefined ? { address: emptyToNull(input.address) ?? null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.whatsapp !== undefined ? { whatsapp: input.whatsapp } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.openingHours !== undefined ? { openingHours: input.openingHours } : {}),
        ...(input.accentTheme !== undefined ? { accentTheme: input.accentTheme } : {}),
        ...(input.published !== undefined ? { published: input.published } : {}),
        ...(input.lowStockThreshold !== undefined
          ? { lowStockThreshold: input.lowStockThreshold }
          : {}),
        ...(input.storeNotice !== undefined
          ? { storeNotice: emptyToNull(input.storeNotice) ?? null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(stores.id, storeId))
      .returning();
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Store not found');
    return toStore(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw slugTaken();
    throw error;
  }
}
