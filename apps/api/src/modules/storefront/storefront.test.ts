import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createPublicEnquiryRequestSchema,
  publicBookListQuerySchema,
  publicBookListResponseSchema,
  publicStoreResponseSchema,
  storeMembershipResponseSchema,
} from '@shelfspace/shared';
import { buildApp } from '../../app.js';
import { db } from '../../db/index.js';
import { stores } from '../../db/schema/index.js';
import {
  authed,
  errorBodySchema,
  get,
  registerUser,
  resetDatabase,
  validBookInput,
  validStoreInput,
  type Registered,
  type TestApp,
} from '../../test/helpers.js';

let app: TestApp;
let ada: Registered;
let bola: Registered;
let adaStore: string;

const publicUrl = (slug: string, suffix = '') => `/api/v1/public/stores/${slug}${suffix}`;

async function makeStore(
  user: Registered,
  slug: string,
  overrides: Record<string, unknown> = {}
): Promise<string> {
  const response = await authed(app, 'POST', '/api/v1/stores', user.accessToken, {
    ...validStoreInput,
    slug,
    ...overrides,
  });
  expect(response.statusCode, response.body).toBe(201);
  return storeMembershipResponseSchema.parse(response.json()).data.store.id;
}

async function addBook(
  user: Registered,
  storeId: string,
  overrides: Record<string, unknown> = {}
): Promise<string> {
  const response = await authed(app, 'POST', `/api/v1/stores/${storeId}/books`, user.accessToken, {
    ...validBookInput,
    ...overrides,
  });
  expect(response.statusCode, response.body).toBe(201);
  const body = response.json() as { data: { id: string } };
  return body.data.id;
}

async function publicBooks(query = '', slug = 'roving-books') {
  const response = await get(app, publicUrl(slug, '/books') + query);
  expect(response.statusCode, response.body).toBe(200);
  return publicBookListResponseSchema.parse(response.json());
}

const titlesOf = (page: { data: { title: string }[] }): string[] =>
  page.data.map((book) => book.title);

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  await resetDatabase();
  ada = await registerUser(app, 'ada@example.com');
  bola = await registerUser(app, 'bola@example.com');
  adaStore = await makeStore(ada, 'roving-books');
});

describe('GET /public/stores/:slug', () => {
  it('returns the public profile without any owner-only fields', async () => {
    const response = await get(app, publicUrl('roving-books'));
    expect(response.statusCode, response.body).toBe(200);
    const { data } = publicStoreResponseSchema.parse(response.json());

    expect(data.store.slug).toBe('roving-books');
    expect(data.store.name).toBe(validStoreInput.name);
    expect(data.store.lowStockThreshold).toBe(5);

    const raw = response.json() as { data: { store: Record<string, unknown> } };
    for (const hidden of ['isDemo', 'published', 'createdAt', 'updatedAt']) {
      expect(raw.data.store).not.toHaveProperty(hidden);
    }
  });

  it('works without a session and ignores a signed-in owner', async () => {
    const anonymous = await get(app, publicUrl('roving-books'));
    const asOwner = await get(app, publicUrl('roving-books'), ada.accessToken);
    expect(anonymous.statusCode).toBe(200);
    expect(asOwner.statusCode).toBe(200);
    expect(asOwner.json()).toEqual(anonymous.json());
  });

  it('matches slugs case-insensitively', async () => {
    const response = await get(app, publicUrl('Roving-Books'));
    expect(response.statusCode).toBe(200);
  });

  it('answers 404 for a missing store', async () => {
    const response = await get(app, publicUrl('no-such-store'));
    expect(response.statusCode).toBe(404);
    expect(errorBodySchema.parse(response.json()).error.code).toBe('NOT_FOUND');
  });

  it('answers 404 for an unpublished store, identical to a missing one', async () => {
    const unpublish = await authed(app, 'PATCH', `/api/v1/stores/${adaStore}`, ada.accessToken, {
      published: false,
    });
    expect(unpublish.statusCode, unpublish.body).toBe(200);

    const hidden = await get(app, publicUrl('roving-books'));
    const missing = await get(app, publicUrl('no-such-store'));
    expect(hidden.statusCode).toBe(404);
    expect(errorBodySchema.parse(hidden.json()).error.message).toBe(
      errorBodySchema.parse(missing.json()).error.message
    );

    const hiddenBooks = await get(app, publicUrl('roving-books', '/books'));
    expect(hiddenBooks.statusCode).toBe(404);
  });

  it('is reachable again once the owner republishes', async () => {
    await authed(app, 'PATCH', `/api/v1/stores/${adaStore}`, ada.accessToken, { published: false });
    await authed(app, 'PATCH', `/api/v1/stores/${adaStore}`, ada.accessToken, { published: true });
    expect((await get(app, publicUrl('roving-books'))).statusCode).toBe(200);
  });

  const sandboxValues = {
    slug: 'sandbox-one',
    name: 'Sandbox',
    storeType: 'General',
    description: 'A temporary sandbox store',
    cityState: 'Lagos',
    phone: '+234 800 000 0000',
    whatsapp: '+234 800 000 0000',
    openingHours: 'Mon – Fri',
    isDemo: true,
  } as const;

  it('never serves a demo sandbox', async () => {
    await db.insert(stores).values({ ...sandboxValues, published: false });
    expect((await get(app, publicUrl('sandbox-one'))).statusCode).toBe(404);
  });

  it('makes a published demo sandbox impossible at the database level', async () => {
    await expect(db.insert(stores).values({ ...sandboxValues, published: true })).rejects.toThrow();
  });

  it('still refuses a demo sandbox if the database check were ever lifted', async () => {
    // Defence in depth: the service filters on isDemo itself rather than trusting the constraint.
    await db.execute(sql`alter table stores drop constraint stores_demo_never_published`);
    try {
      await db.insert(stores).values({ ...sandboxValues, published: true });
      expect((await get(app, publicUrl('sandbox-one'))).statusCode).toBe(404);
      expect((await get(app, publicUrl('sandbox-one', '/books'))).statusCode).toBe(404);
    } finally {
      await db.delete(stores).where(eq(stores.slug, 'sandbox-one'));
      await db.execute(
        sql`alter table stores add constraint stores_demo_never_published check (not (is_demo and published))`
      );
    }
  });

  it('never returns a store to someone who is not its owner by id', async () => {
    // The public route is keyed by slug; a store id is not an address.
    const response = await get(app, publicUrl(adaStore));
    expect(response.statusCode).toBe(404);
  });

  it('is not cacheable, so unpublishing takes effect immediately', async () => {
    const response = await get(app, publicUrl('roving-books'));
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('summarises categories from published books only', async () => {
    await addBook(ada, adaStore, { title: 'Novel A', category: 'Fiction' });
    await addBook(ada, adaStore, { title: 'Novel B', category: 'Fiction' });
    await addBook(ada, adaStore, {
      title: 'Calculus',
      category: 'Mathematics',
      audience: 'Academic',
    });
    await addBook(ada, adaStore, {
      title: 'Secret Draft',
      category: 'Hidden Category',
      visibility: 'Draft',
    });
    const archivedId = await addBook(ada, adaStore, {
      title: 'Gone',
      category: 'Archived Category',
    });
    await authed(app, 'DELETE', `/api/v1/stores/${adaStore}/books/${archivedId}`, ada.accessToken);

    const response = await get(app, publicUrl('roving-books'));
    const { data } = publicStoreResponseSchema.parse(response.json());

    expect(data.bookCount).toBe(3);
    expect(data.categories).toEqual([
      { name: 'Fiction', audience: 'General', count: 2 },
      { name: 'Mathematics', audience: 'Academic', count: 1 },
    ]);
  });

  it('files a mixed category under the audience most of its books share', async () => {
    await addBook(ada, adaStore, { title: 'Prep 1', category: 'Exam Prep', audience: 'Academic' });
    await addBook(ada, adaStore, { title: 'Prep 2', category: 'Exam Prep', audience: 'Academic' });
    await addBook(ada, adaStore, { title: 'Prep 3', category: 'Exam Prep', audience: 'General' });

    const { data } = publicStoreResponseSchema.parse(
      (await get(app, publicUrl('roving-books'))).json()
    );
    expect(data.categories).toEqual([{ name: 'Exam Prep', audience: 'Academic', count: 3 }]);
  });
});

describe('GET /public/stores/:slug/books', () => {
  it('shows only published, live books and never drafts or archived ones', async () => {
    await addBook(ada, adaStore, { title: 'On Sale' });
    await addBook(ada, adaStore, { title: 'Still Drafting', visibility: 'Draft' });
    const removed = await addBook(ada, adaStore, { title: 'Removed' });
    await authed(app, 'DELETE', `/api/v1/stores/${adaStore}/books/${removed}`, ada.accessToken);

    const page = await publicBooks();
    expect(titlesOf(page)).toEqual(['On Sale']);
    expect(page.meta.total).toBe(1);
  });

  it('does not reveal drafts to the signed-in owner either', async () => {
    await addBook(ada, adaStore, { title: 'Still Drafting', visibility: 'Draft' });
    const response = await get(app, publicUrl('roving-books', '/books'), ada.accessToken);
    expect(publicBookListResponseSchema.parse(response.json()).data).toEqual([]);
  });

  it('exposes no owner-only book fields', async () => {
    await addBook(ada, adaStore, { title: 'On Sale', sku: 'INTERNAL-1' });
    const response = await get(app, publicUrl('roving-books', '/books'));
    const [book] = (response.json() as { data: Record<string, unknown>[] }).data;
    expect(book).toBeDefined();
    for (const hidden of ['sku', 'storeId', 'visibility', 'updatedAt', 'archivedAt']) {
      expect(book).not.toHaveProperty(hidden);
    }
    expect(JSON.stringify(response.json())).not.toContain('INTERNAL-1');
  });

  it('keeps stores apart', async () => {
    const bolaStore = await makeStore(bola, 'bola-books');
    await addBook(ada, adaStore, { title: 'Ada Only' });
    await addBook(bola, bolaStore, { title: 'Bola Only' });

    expect(titlesOf(await publicBooks('', 'roving-books'))).toEqual(['Ada Only']);
    expect(titlesOf(await publicBooks('', 'bola-books'))).toEqual(['Bola Only']);
  });

  it('searches title, author, ISBN and subject, and treats wildcards literally', async () => {
    await addBook(ada, adaStore, { title: 'Things Fall Apart', authors: 'Chinua Achebe' });
    await addBook(ada, adaStore, {
      title: 'Organic Chemistry',
      authors: 'Morrison',
      isbn: '9781111111111',
      subjectOrCourse: 'CHM 201',
      audience: 'Academic',
    });
    await addBook(ada, adaStore, { title: '100% Pure Maths', authors: 'Okoro' });

    expect(titlesOf(await publicBooks('?q=fall'))).toEqual(['Things Fall Apart']);
    expect(titlesOf(await publicBooks('?q=achebe'))).toEqual(['Things Fall Apart']);
    expect(titlesOf(await publicBooks('?q=9781111111111'))).toEqual(['Organic Chemistry']);
    expect(titlesOf(await publicBooks('?q=chm%20201'))).toEqual(['Organic Chemistry']);
    expect(titlesOf(await publicBooks('?q=100%25'))).toEqual(['100% Pure Maths']);
    expect((await publicBooks('?q=%25')).data.map((b) => b.title)).toEqual(['100% Pure Maths']);
  });

  it('filters by category and audience', async () => {
    await addBook(ada, adaStore, { title: 'Novel', category: 'Fiction' });
    await addBook(ada, adaStore, { title: 'Algebra', category: 'Mathematics', audience: 'Academic' });

    expect(titlesOf(await publicBooks('?category=Mathematics'))).toEqual(['Algebra']);
    expect(titlesOf(await publicBooks('?audience=General'))).toEqual(['Novel']);
    expect(titlesOf(await publicBooks('?audience=Academic'))).toEqual(['Algebra']);
  });

  it('filters by price range, inclusive at both ends', async () => {
    await addBook(ada, adaStore, { title: 'Cheap', priceNgn: 4999 });
    await addBook(ada, adaStore, { title: 'Lower Edge', priceNgn: 5000 });
    await addBook(ada, adaStore, { title: 'Upper Edge', priceNgn: 15000 });
    await addBook(ada, adaStore, { title: 'Pricey', priceNgn: 15001 });

    expect(titlesOf(await publicBooks('?maxPriceNgn=4999&sort=price_asc'))).toEqual(['Cheap']);
    expect(titlesOf(await publicBooks('?minPriceNgn=5000&maxPriceNgn=15000&sort=price_asc'))).toEqual(
      ['Lower Edge', 'Upper Edge']
    );
    expect(titlesOf(await publicBooks('?minPriceNgn=15001'))).toEqual(['Pricey']);
  });

  it('filters in-stock and featured books', async () => {
    await addBook(ada, adaStore, { title: 'Sold Out', stock: 0 });
    await addBook(ada, adaStore, { title: 'Shelved', stock: 3 });
    await addBook(ada, adaStore, { title: 'Spotlight', stock: 3, featured: true });

    expect(titlesOf(await publicBooks('?inStock=true&sort=price_asc')).sort()).toEqual([
      'Shelved',
      'Spotlight',
    ]);
    expect((await publicBooks('?inStock=false')).meta.total).toBe(3);
    expect(titlesOf(await publicBooks('?featured=true'))).toEqual(['Spotlight']);
  });

  it('sorts by relevance: featured, then in stock, then newest', async () => {
    await addBook(ada, adaStore, { title: 'Plain Old', stock: 2 });
    await addBook(ada, adaStore, { title: 'Out Of Stock', stock: 0 });
    await addBook(ada, adaStore, { title: 'Well Stocked', stock: 20 });
    await addBook(ada, adaStore, { title: 'Featured Low', stock: 1, featured: true });

    expect(titlesOf(await publicBooks())).toEqual([
      'Featured Low',
      'Well Stocked',
      'Plain Old',
      'Out Of Stock',
    ]);
  });

  it('sorts by newest and by price', async () => {
    await addBook(ada, adaStore, { title: 'First', priceNgn: 3000 });
    await addBook(ada, adaStore, { title: 'Second', priceNgn: 1000 });
    await addBook(ada, adaStore, { title: 'Third', priceNgn: 2000 });

    expect(titlesOf(await publicBooks('?sort=newest'))).toEqual(['Third', 'Second', 'First']);
    expect(titlesOf(await publicBooks('?sort=price_asc'))).toEqual(['Second', 'Third', 'First']);
    expect(titlesOf(await publicBooks('?sort=price_desc'))).toEqual(['First', 'Third', 'Second']);
  });

  it('pages results and reports the total', async () => {
    for (const n of [1, 2, 3, 4, 5]) {
      await addBook(ada, adaStore, { title: `Book ${n}`, priceNgn: n * 1000 });
    }
    const page = await publicBooks('?sort=price_asc&limit=2&offset=2');
    expect(titlesOf(page)).toEqual(['Book 3', 'Book 4']);
    expect(page.meta).toEqual({ total: 5, limit: 2, offset: 2 });
  });

  it('rejects malformed queries with field errors', async () => {
    const cases = [
      '?minPriceNgn=900&maxPriceNgn=100',
      '?limit=101',
      '?limit=0',
      '?offset=-1',
      '?sort=stock_asc',
      '?audience=Kids',
      '?inStock=maybe',
    ];
    for (const query of cases) {
      const response = await get(app, publicUrl('roving-books', '/books') + query);
      expect(response.statusCode, query).toBe(400);
      expect(errorBodySchema.parse(response.json()).error.code, query).toBe('VALIDATION_ERROR');
    }
  });
});

describe('public enquiry contract', () => {
  it('accepts a message with no name or number', () => {
    const parsed = createPublicEnquiryRequestSchema.parse({ message: '  Is it in stock?  ' });
    expect(parsed).toEqual({ message: 'Is it in stock?', bookIds: [] });
  });

  it('keeps requested book ids and trims optional text', () => {
    const bookId = randomUUID();
    const parsed = createPublicEnquiryRequestSchema.parse({
      customerName: '  Ada  ',
      contactNumber: ' 0802 640 1980 ',
      message: 'Reserve one for me',
      bookIds: [bookId],
    });
    expect(parsed.customerName).toBe('Ada');
    expect(parsed.contactNumber).toBe('0802 640 1980');
    expect(parsed.bookIds).toEqual([bookId]);
  });

  it('rejects empty, oversized and malformed input', () => {
    const rejects = (input: unknown) =>
      expect(createPublicEnquiryRequestSchema.safeParse(input).success).toBe(false);

    rejects({ message: '   ' });
    rejects({ message: 'x'.repeat(1001) });
    rejects({ message: 'hi', customerName: 'x'.repeat(81) });
    rejects({ message: 'hi', contactNumber: '1'.repeat(33) });
    rejects({ message: 'hi', bookIds: ['not-a-uuid'] });
    rejects({ message: 'hi', bookIds: Array.from({ length: 11 }, () => randomUUID()) });
  });

  it('keeps the catalogue query schema usable on its own', () => {
    expect(publicBookListQuerySchema.parse({}).limit).toBe(48);
  });
});
