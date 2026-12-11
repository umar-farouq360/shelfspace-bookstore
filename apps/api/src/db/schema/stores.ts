import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';

export const stores = pgTable(
  'stores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Public URL segment. Lowercase is guaranteed by the shared Zod schema and this check.
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    storeType: text('store_type', { enum: ['General', 'Academic/Educational', 'Both'] }).notNull(),
    description: text('description').notNull(),
    cityState: text('city_state').notNull(),
    address: text('address'),
    phone: text('phone').notNull(),
    whatsapp: text('whatsapp').notNull(),
    openingHours: text('opening_hours').notNull(),
    accentTheme: text('accent_theme', { enum: ['forest', 'teal', 'slate', 'burgundy'] })
      .notNull()
      .default('forest'),
    published: boolean('published').notNull().default(true),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    storeNotice: text('store_notice'),
    // Sandbox stores belong to a demo user. They must never be public.
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('stores_slug_format', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('stores_low_stock_threshold_positive', sql`${table.lowStockThreshold} >= 1`),
    check('stores_demo_never_published', sql`NOT (${table.isDemo} AND ${table.published})`),
  ]
);

export const storeMemberships = pgTable(
  'store_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('store_memberships_store_user_unique').on(table.storeId, table.userId),
    index('store_memberships_user_id_idx').on(table.userId),
  ]
);

export type StoreRow = typeof stores.$inferSelect;
export type StoreMembershipRow = typeof storeMemberships.$inferSelect;
