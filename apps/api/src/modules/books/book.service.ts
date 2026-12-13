import { randomBytes } from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  MAX_BOOKS_PER_DEMO_STORE,
  MAX_BOOKS_PER_STORE,
  type Book,
  type BookListQuery,
  type CreateBookRequest,
  type ImportBooksRequest,
  type Store,
  type UpdateBookRequest,
} from '@shelfspace/shared';
import { db } from '../../db/index.js';
import { books, type BookRow } from '../../db/schema/index.js';
import { isUniqueViolation } from '../../lib/db-errors.js';
import { AppError } from '../../lib/errors.js';

const MAX_SKU_ATTEMPTS = 5;

export function toBook(row: BookRow): Book {
  return {
    id: row.id,
    storeId: row.storeId,
    title: row.title,
    authors: row.authors,
    isbn: row.isbn,
    sku: row.sku,
    publisher: row.publisher,
    category: row.category,
    description: row.description,
    priceNgn: row.priceNgn,
    stock: row.stock,
    audience: row.audience,
    visibility: row.visibility,
    featured: row.featured,
    cover: row.cover,
    subjectOrCourse: row.subjectOrCourse,
    educationLevel: row.educationLevel,
    classOrYear: row.classOrYear,
    curriculumRelevance: row.curriculumRelevance,
    edition: row.edition,
    genre: row.genre,
    format: row.format,
    condition: row.condition,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const skuTaken = () =>
  new AppError(409, 'SKU_TAKEN', 'Another book in this store already uses this SKU', {
    sku: ['Another book in this store already uses this SKU'],
  });

const blankToNull = (value: string | undefined): string | null =>
  value === undefined || value === '' ? null : value;

/** Optional form text: omitted leaves the column alone, "" clears it. */
const patchText = (value: string | undefined): string | null | undefined =>
  value === undefined ? undefined : value === '' ? null : value;

function generateSku(audience: CreateBookRequest['audience']): string {
  return `${audience === 'Academic' ? 'ACA' : 'GEN'}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

/** Escapes LIKE wildcards so a search for "100%" matches the text, not everything. */
const containsPattern = (term: string): string => `%${term.replace(/[\\%_]/g, '\\$&')}%`;

export interface BookPage {
  books: Book[];
  total: number;
}

export async function listBooks(store: Store, query: BookListQuery): Promise<BookPage> {
  const conditions: SQL[] = [eq(books.storeId, store.id), isNull(books.archivedAt)];

  const term = query.q?.trim();
  if (term) {
    const pattern = containsPattern(term);
    const match = or(
      ilike(books.title, pattern),
      ilike(books.authors, pattern),
      ilike(books.isbn, pattern)
    );
    if (match) conditions.push(match);
  }
  if (query.category) conditions.push(eq(books.category, query.category));
  if (query.audience) conditions.push(eq(books.audience, query.audience));
  if (query.visibility) conditions.push(eq(books.visibility, query.visibility));
  if (query.stockStatus === 'out_of_stock') conditions.push(lte(books.stock, 0));
  if (query.stockStatus === 'low_stock') {
    conditions.push(gt(books.stock, 0), lte(books.stock, store.lowStockThreshold));
  }
  if (query.stockStatus === 'in_stock') conditions.push(gt(books.stock, store.lowStockThreshold));

  const where = and(...conditions);
  const order = {
    recent: [desc(books.createdAt), desc(books.id)],
    title: [asc(sql`lower(${books.title})`), asc(books.id)],
    price_asc: [asc(books.priceNgn), asc(books.id)],
    price_desc: [desc(books.priceNgn), asc(books.id)],
    stock_asc: [asc(books.stock), asc(books.id)],
  }[query.sort];

  const [rows, [counted]] = await Promise.all([
    db.select().from(books).where(where).orderBy(...order).limit(query.limit).offset(query.offset),
    db.select({ total: sql<number>`count(*)::int` }).from(books).where(where),
  ]);
  return { books: rows.map(toBook), total: counted?.total ?? 0 };
}

export async function findBook(storeId: string, bookId: string): Promise<Book | null> {
  const [row] = await db
    .select()
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.storeId, storeId), isNull(books.archivedAt)))
    .limit(1);
  return row ? toBook(row) : null;
}

export async function createBook(store: Store, input: CreateBookRequest): Promise<Book> {
  const limit = store.isDemo ? MAX_BOOKS_PER_DEMO_STORE : MAX_BOOKS_PER_STORE;

  for (let attempt = 1; ; attempt += 1) {
    const requestedSku = blankToNull(input.sku);
    try {
      return await db.transaction(async (tx) => {
        // Serialise creations per store so the cap cannot be overshot by parallel requests.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`books:${store.id}`}))`);
        const [counted] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(books)
          .where(and(eq(books.storeId, store.id), isNull(books.archivedAt)));
        if ((counted?.total ?? 0) >= limit) {
          throw new AppError(
            409,
            'LIMIT_REACHED',
            `This store has reached its limit of ${limit} books`
          );
        }

        const [row] = await tx
          .insert(books)
          .values({
            storeId: store.id,
            title: input.title,
            authors: input.authors,
            isbn: blankToNull(input.isbn),
            sku: requestedSku ?? generateSku(input.audience),
            publisher: blankToNull(input.publisher),
            category: input.category,
            description: blankToNull(input.description),
            priceNgn: input.priceNgn,
            stock: input.stock,
            audience: input.audience,
            visibility: input.visibility,
            featured: input.featured,
            cover: input.cover,
            subjectOrCourse: blankToNull(input.subjectOrCourse),
            educationLevel: input.educationLevel ?? null,
            classOrYear: blankToNull(input.classOrYear),
            curriculumRelevance: blankToNull(input.curriculumRelevance),
            edition: blankToNull(input.edition),
            genre: blankToNull(input.genre),
            format: input.format ?? null,
            condition: input.condition ?? null,
          })
          .returning();
        if (!row) throw new Error('Failed to create book');
        return toBook(row);
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // A client-chosen SKU that is taken is the client's problem; a generated one just retries.
      if (requestedSku) throw skuTaken();
      if (attempt >= MAX_SKU_ATTEMPTS) throw error;
    }
  }
}

export async function updateBook(
  storeId: string,
  bookId: string,
  input: UpdateBookRequest
): Promise<Book> {
  try {
    const [row] = await db
      .update(books)
      .set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.authors !== undefined ? { authors: input.authors } : {}),
        ...(input.isbn !== undefined ? { isbn: patchText(input.isbn) ?? null } : {}),
        ...(input.sku !== undefined ? { sku: input.sku } : {}),
        ...(input.publisher !== undefined ? { publisher: patchText(input.publisher) ?? null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined
          ? { description: patchText(input.description) ?? null }
          : {}),
        ...(input.priceNgn !== undefined ? { priceNgn: input.priceNgn } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
        ...(input.cover !== undefined ? { cover: input.cover } : {}),
        ...(input.subjectOrCourse !== undefined
          ? { subjectOrCourse: patchText(input.subjectOrCourse) ?? null }
          : {}),
        ...(input.educationLevel !== undefined ? { educationLevel: input.educationLevel } : {}),
        ...(input.classOrYear !== undefined
          ? { classOrYear: patchText(input.classOrYear) ?? null }
          : {}),
        ...(input.curriculumRelevance !== undefined
          ? { curriculumRelevance: patchText(input.curriculumRelevance) ?? null }
          : {}),
        ...(input.edition !== undefined ? { edition: patchText(input.edition) ?? null } : {}),
        ...(input.genre !== undefined ? { genre: patchText(input.genre) ?? null } : {}),
        ...(input.format !== undefined ? { format: input.format } : {}),
        ...(input.condition !== undefined ? { condition: input.condition } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(books.id, bookId), eq(books.storeId, storeId), isNull(books.archivedAt)))
      .returning();
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Book not found');
    return toBook(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw skuTaken();
    throw error;
  }
}

/** Archives instead of deleting so stock history and enquiries keep a valid reference. */
export async function archiveBook(storeId: string, bookId: string): Promise<void> {
  const archived = await db
    .update(books)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(books.id, bookId), eq(books.storeId, storeId), isNull(books.archivedAt)))
    .returning({ id: books.id });
  if (archived.length === 0) throw new AppError(404, 'NOT_FOUND', 'Book not found');
}

type BookInsert = typeof books.$inferInsert;

function toInsert(
  storeId: string,
  input: CreateBookRequest,
  sku: string,
  createdAt?: Date
): BookInsert {
  return {
    storeId,
    ...(createdAt ? { createdAt } : {}),
    title: input.title,
    authors: input.authors,
    isbn: blankToNull(input.isbn),
    sku,
    publisher: blankToNull(input.publisher),
    category: input.category,
    description: blankToNull(input.description),
    priceNgn: input.priceNgn,
    stock: input.stock,
    audience: input.audience,
    visibility: input.visibility,
    featured: input.featured,
    cover: input.cover,
    subjectOrCourse: blankToNull(input.subjectOrCourse),
    educationLevel: input.educationLevel ?? null,
    classOrYear: blankToNull(input.classOrYear),
    curriculumRelevance: blankToNull(input.curriculumRelevance),
    edition: blankToNull(input.edition),
    genre: blankToNull(input.genre),
    format: input.format ?? null,
    condition: input.condition ?? null,
  };
}

/**
 * Imports every row or none of them. Rows are validated by the request schema before this runs;
 * this adds the checks that need the database (SKU clashes, catalogue cap). Problems are keyed
 * `books.<row>.<field>` so the client can point at the exact row.
 */
export async function importBooks(store: Store, input: ImportBooksRequest): Promise<Book[]> {
  const rows = input.books;
  const limit = store.isDemo ? MAX_BOOKS_PER_DEMO_STORE : MAX_BOOKS_PER_STORE;

  // Duplicate SKUs inside the file itself.
  const seen = new Map<string, number>();
  const duplicates: Record<string, string[]> = {};
  rows.forEach((row, index) => {
    const sku = blankToNull(row.sku);
    if (!sku) return;
    const firstIndex = seen.get(sku);
    if (firstIndex === undefined) seen.set(sku, index);
    else duplicates[`books.${index}.sku`] = ['Same SKU as an earlier row in this file'];
  });
  if (Object.keys(duplicates).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Some rows share a SKU', duplicates);
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`books:${store.id}`}))`);

        const [counted] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(books)
          .where(and(eq(books.storeId, store.id), isNull(books.archivedAt)));
        const existing = counted?.total ?? 0;
        if (existing + rows.length > limit) {
          throw new AppError(
            409,
            'LIMIT_REACHED',
            `This import would take the store past its limit of ${limit} books (it has ${existing})`
          );
        }

        // SKUs the file asks for must not already belong to a live book.
        const requested = [...seen.keys()];
        if (requested.length > 0) {
          const taken = await tx
            .select({ sku: books.sku })
            .from(books)
            .where(
              and(
                eq(books.storeId, store.id),
                isNull(books.archivedAt),
                inArray(books.sku, requested)
              )
            );
          if (taken.length > 0) {
            const takenSet = new Set(taken.map((row) => row.sku));
            const clashes: Record<string, string[]> = {};
            rows.forEach((row, index) => {
              const sku = blankToNull(row.sku);
              if (sku && takenSet.has(sku)) {
                clashes[`books.${index}.sku`] = ['Another book in this store already uses this SKU'];
              }
            });
            throw new AppError(409, 'SKU_TAKEN', 'Some SKUs are already in use', clashes);
          }
        }

        const used = new Set(requested);
        // One transaction means one default timestamp, which would make the newest-first list
        // order random. Stamp rows so the first row of the file is listed first.
        const importedAt = Date.now();
        const values = rows.map((row, index) => {
          let sku = blankToNull(row.sku);
          while (!sku || (!seen.has(sku) && used.has(sku))) sku = generateSku(row.audience);
          used.add(sku);
          return toInsert(store.id, row, sku, new Date(importedAt - index));
        });

        const inserted = await tx.insert(books).values(values).returning();
        // Keep the submitted order in the response, whatever order Postgres returned.
        const bySku = new Map(inserted.map((row) => [row.sku, row]));
        return values.map((value) => {
          const row = bySku.get(value.sku);
          if (!row) throw new Error('Imported book missing from result');
          return toBook(row);
        });
      });
    } catch (error) {
      // Only a freshly generated SKU colliding with a concurrent insert lands here; retry.
      if (!isUniqueViolation(error) || attempt >= MAX_SKU_ATTEMPTS) {
        if (isUniqueViolation(error)) throw skuTaken();
        throw error;
      }
    }
  }
}
