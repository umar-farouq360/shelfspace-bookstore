import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  BOOK_AUDIENCES,
  BOOK_CONDITIONS,
  BOOK_FORMATS,
  BOOK_VISIBILITIES,
  EDUCATION_LEVELS,
  type CoverConfig,
} from '@shelfspace/shared';
import { stores } from './stores.js';

export const books = pgTable(
  'books',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    authors: text('authors').notNull(),
    isbn: text('isbn'),
    sku: text('sku').notNull(),
    publisher: text('publisher'),
    // Validated string; the UI has no category management yet, so no separate table.
    category: text('category').notNull(),
    description: text('description'),
    // Whole Naira, matching the UI.
    priceNgn: integer('price_ngn').notNull(),
    // Opening quantity at creation; later changes go through inventory adjustments.
    stock: integer('stock').notNull(),
    audience: text('audience', { enum: BOOK_AUDIENCES }).notNull(),
    visibility: text('visibility', { enum: BOOK_VISIBILITIES }).notNull().default('Published'),
    featured: boolean('featured').notNull().default(false),
    cover: jsonb('cover').$type<CoverConfig>().notNull(),
    subjectOrCourse: text('subject_or_course'),
    educationLevel: text('education_level', { enum: EDUCATION_LEVELS }),
    classOrYear: text('class_or_year'),
    curriculumRelevance: text('curriculum_relevance'),
    edition: text('edition'),
    genre: text('genre'),
    format: text('format', { enum: BOOK_FORMATS }),
    condition: text('condition', { enum: BOOK_CONDITIONS }),
    // Deleting a book archives it, so stock history and past enquiries keep their reference.
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // A SKU identifies one live book per store; archiving frees it.
    uniqueIndex('books_store_sku_active_unique')
      .on(table.storeId, table.sku)
      .where(sql`${table.archivedAt} IS NULL`),
    index('books_store_created_idx')
      .on(table.storeId, table.createdAt)
      .where(sql`${table.archivedAt} IS NULL`),
    index('books_store_visibility_idx')
      .on(table.storeId, table.visibility)
      .where(sql`${table.archivedAt} IS NULL`),
    index('books_store_category_idx')
      .on(table.storeId, table.category)
      .where(sql`${table.archivedAt} IS NULL`),
    check('books_price_positive', sql`${table.priceNgn} >= 1`),
    check('books_stock_non_negative', sql`${table.stock} >= 0`),
  ]
);

export type BookRow = typeof books.$inferSelect;
