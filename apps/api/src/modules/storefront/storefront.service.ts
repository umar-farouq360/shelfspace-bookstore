import { and, asc, desc, eq, gt, gte, ilike, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import type {
  PublicBook,
  PublicBookListQuery,
  PublicCategory,
  PublicStore,
} from '@shelfspace/shared';
import { db } from '../../db/index.js';
import { books, stores, type BookRow, type StoreRow } from '../../db/schema/index.js';
import { containsPattern } from '../../lib/search.js';

type Audience = PublicBook['audience'];

export function toPublicStore(row: StoreRow): PublicStore {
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
    lowStockThreshold: row.lowStockThreshold,
    storeNotice: row.storeNotice,
  };
}

export function toPublicBook(row: BookRow): PublicBook {
  return {
    id: row.id,
    title: row.title,
    authors: row.authors,
    isbn: row.isbn,
    publisher: row.publisher,
    category: row.category,
    description: row.description,
    priceNgn: row.priceNgn,
    stock: row.stock,
    audience: row.audience,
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
  };
}

/**
 * The only way a visitor reaches a store. A store that is missing, unpublished or a demo sandbox
 * all come back as null, so callers cannot tell them apart.
 */
export async function findPublishedStore(slug: string): Promise<StoreRow | null> {
  const [row] = await db
    .select()
    .from(stores)
    .where(and(eq(stores.slug, slug), eq(stores.published, true), eq(stores.isDemo, false)))
    .limit(1);
  return row ?? null;
}

/** What a visitor may see of a catalogue: live (not archived), published books of one store. */
const visibleBooks = (storeId: string): SQL[] => [
  eq(books.storeId, storeId),
  eq(books.visibility, 'Published'),
  isNull(books.archivedAt),
];

export interface PublicCatalogueSummary {
  categories: PublicCategory[];
  bookCount: number;
}

export async function summariseCatalogue(storeId: string): Promise<PublicCatalogueSummary> {
  const rows = await db
    .select({
      category: books.category,
      audience: books.audience,
      count: sql<number>`count(*)::int`,
    })
    .from(books)
    .where(and(...visibleBooks(storeId)))
    .groupBy(books.category, books.audience);

  const byCategory = new Map<string, Record<Audience, number>>();
  for (const row of rows) {
    const counts = byCategory.get(row.category) ?? { General: 0, Academic: 0 };
    counts[row.audience] += row.count;
    byCategory.set(row.category, counts);
  }

  const categories = [...byCategory.entries()]
    .map(([name, counts]): PublicCategory => ({
      name,
      // A category is listed under the audience most of its books share; ties read as General.
      audience: counts.Academic > counts.General ? 'Academic' : 'General',
      count: counts.General + counts.Academic,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

  return { categories, bookCount: categories.reduce((sum, category) => sum + category.count, 0) };
}

export interface PublicBookPage {
  books: PublicBook[];
  total: number;
}

export async function listPublicBooks(
  storeId: string,
  query: PublicBookListQuery
): Promise<PublicBookPage> {
  const conditions = visibleBooks(storeId);

  const term = query.q?.trim();
  if (term) {
    const pattern = containsPattern(term);
    const match = or(
      ilike(books.title, pattern),
      ilike(books.authors, pattern),
      ilike(books.isbn, pattern),
      ilike(books.subjectOrCourse, pattern)
    );
    if (match) conditions.push(match);
  }
  if (query.category) conditions.push(eq(books.category, query.category));
  if (query.audience) conditions.push(eq(books.audience, query.audience));
  if (query.minPriceNgn !== undefined) conditions.push(gte(books.priceNgn, query.minPriceNgn));
  if (query.maxPriceNgn !== undefined) conditions.push(lte(books.priceNgn, query.maxPriceNgn));
  if (query.inStock) conditions.push(gt(books.stock, 0));
  if (query.featured) conditions.push(eq(books.featured, true));

  const where = and(...conditions);
  const order = {
    // Featured titles first, then what is actually on the shelf, then the newest.
    relevance: [desc(books.featured), desc(books.stock), desc(books.createdAt), asc(books.id)],
    newest: [desc(books.createdAt), asc(books.id)],
    price_asc: [asc(books.priceNgn), asc(books.id)],
    price_desc: [desc(books.priceNgn), asc(books.id)],
  }[query.sort];

  const [rows, [counted]] = await Promise.all([
    db.select().from(books).where(where).orderBy(...order).limit(query.limit).offset(query.offset),
    db.select({ total: sql<number>`count(*)::int` }).from(books).where(where),
  ]);
  return { books: rows.map(toPublicBook), total: counted?.total ?? 0 };
}
