import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_BOOKS_PER_DEMO_STORE,
  bookListResponseSchema,
  bookResponseSchema,
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
  authSessionResponseSchema,
} from '@shelfspace/shared';
import { buildApp } from '../../app.js';
import { db } from '../../db/index.js';
import { books } from '../../db/schema/index.js';
import {
  authed,
  errorBodySchema,
  freshIp,
  post,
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
let bolaStore: string;

const booksUrl = (storeId: string, suffix = '') => `/api/v1/stores/${storeId}/books${suffix}`;

async function makeStore(user: Registered, slug: string): Promise<string> {
  const response = await authed(app, 'POST', '/api/v1/stores', user.accessToken, {
    ...validStoreInput,
    slug,
  });
  return storeMembershipResponseSchema.parse(response.json()).data.store.id;
}

async function addBook(
  user: Registered,
  storeId: string,
  overrides: Record<string, unknown> = {}
) {
  const response = await authed(app, 'POST', booksUrl(storeId), user.accessToken, {
    ...validBookInput,
    ...overrides,
  });
  expect(response.statusCode, response.body).toBe(201);
  return bookResponseSchema.parse(response.json()).data;
}

async function listTitles(query = '', user: Registered = ada, storeId: string = adaStore) {
  const response = await authed(app, 'GET', booksUrl(storeId) + query, user.accessToken);
  expect(response.statusCode, response.body).toBe(200);
  return bookListResponseSchema.parse(response.json());
}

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
  adaStore = await makeStore(ada, 'ada-books');
  bolaStore = await makeStore(bola, 'bola-books');
});

describe('creating books', () => {
  it('stores the book with defaults, a generated SKU, and the opening stock', async () => {
    const book = await addBook(ada, adaStore);

    expect(book).toMatchObject({
      storeId: adaStore,
      title: 'Things Fall Apart',
      priceNgn: 4500,
      stock: 12,
      visibility: 'Published',
      featured: false,
      isbn: null,
      educationLevel: null,
    });
    expect(book.sku).toMatch(/^GEN-[0-9A-F]{8}$/);
    expect(book.cover).toEqual({
      bg: '#164232',
      accent: '#D4A373',
      text: '#F8F7F4',
      style: 'editorial',
    });
    const [row] = await db.select().from(books).where(eq(books.id, book.id));
    expect(row?.archivedAt).toBeNull();
  });

  it('keeps academic and general optional fields, and treats blank text as unset', async () => {
    const book = await addBook(ada, adaStore, {
      audience: 'Academic',
      subjectOrCourse: 'Physics',
      educationLevel: 'Secondary',
      classOrYear: 'SS2',
      edition: '4th',
      isbn: '',
      visibility: 'Draft',
      featured: true,
      cover: { bg: '#1E3A5F', accent: '#93C5FD', text: '#F8FAFC', style: 'academic' },
    });

    expect(book).toMatchObject({
      subjectOrCourse: 'Physics',
      educationLevel: 'Secondary',
      classOrYear: 'SS2',
      edition: '4th',
      isbn: null,
      visibility: 'Draft',
      featured: true,
    });
    expect(book.sku).toMatch(/^ACA-/);
    expect(book.cover.style).toBe('academic');
  });

  it.each([
    ['missing title', { title: '' }, 'title'],
    ['zero price', { priceNgn: 0 }, 'priceNgn'],
    ['fractional price', { priceNgn: 10.5 }, 'priceNgn'],
    ['negative stock', { stock: -1 }, 'stock'],
    ['bad audience', { audience: 'Kids' }, 'audience'],
    ['bad cover colour', { cover: { bg: 'red', accent: '#fff000', text: '#000000', style: 'minimal' } }, 'cover.bg'],
    ['bad SKU characters', { sku: 'has space' }, 'sku'],
  ])('rejects %s', async (_label, override, field) => {
    const response = await authed(app, 'POST', booksUrl(adaStore), ada.accessToken, {
      ...validBookInput,
      ...override,
    });

    expect(response.statusCode).toBe(400);
    expect(errorBodySchema.parse(response.json()).error.fields?.[field]).toBeTruthy();
  });

  it('enforces SKU uniqueness per store, frees it on archive, and allows it in another store', async () => {
    const first = await addBook(ada, adaStore, { sku: 'NS-001' });

    const duplicate = await authed(app, 'POST', booksUrl(adaStore), ada.accessToken, {
      ...validBookInput,
      sku: 'NS-001',
    });
    expect(duplicate.statusCode).toBe(409);
    expect(errorBodySchema.parse(duplicate.json()).error.code).toBe('SKU_TAKEN');

    await addBook(bola, bolaStore, { sku: 'NS-001' });

    await authed(app, 'DELETE', booksUrl(adaStore, `/${first.id}`), ada.accessToken);
    await addBook(ada, adaStore, { sku: 'NS-001' });
  });

  it('caps a demo store’s catalogue', async () => {
    const demo = await post(app, '/api/v1/auth/demo', { ip: freshIp() });
    const session = authSessionResponseSchema.parse(demo.json()).data;
    const list = await authed(app, 'GET', '/api/v1/stores', session.accessToken);
    const storeId = storeMembershipListResponseSchema.parse(list.json()).data[0]?.store.id ?? '';
    const user: Registered = { accessToken: session.accessToken, refreshToken: '', userId: '' };

    await db.insert(books).values(
      Array.from({ length: MAX_BOOKS_PER_DEMO_STORE }, (_, index) => ({
        storeId,
        title: `Filler ${index}`,
        authors: 'Filler',
        sku: `FILL-${index}`,
        category: 'Fiction & Literature',
        priceNgn: 1000,
        stock: 1,
        audience: 'General' as const,
        cover: validCover,
      }))
    );

    const response = await authed(app, 'POST', booksUrl(storeId), user.accessToken, validBookInput);

    expect(response.statusCode).toBe(409);
    expect(errorBodySchema.parse(response.json()).error.code).toBe('LIMIT_REACHED');
  });
});

const validCover = { bg: '#164232', accent: '#D4A373', text: '#F8F7F4', style: 'editorial' } as const;

describe('listing, searching, filtering and sorting', () => {
  beforeEach(async () => {
    // Store low-stock threshold is 5.
    await addBook(ada, adaStore, { title: 'Alpha Rising', authors: 'Zainab Bello', priceNgn: 3000, stock: 20, category: 'Fiction & Literature', isbn: '978-111' });
    await addBook(ada, adaStore, { title: 'beta Basics', authors: 'Chike Obi', priceNgn: 9000, stock: 3, audience: 'Academic', category: 'Secondary Textbooks' });
    await addBook(ada, adaStore, { title: 'Gamma 100% Guide', authors: 'Amina Yusuf', priceNgn: 1500, stock: 0, visibility: 'Draft', category: 'Fiction & Literature' });
  });

  it('returns newest first by default, with a total', async () => {
    const page = await listTitles();

    expect(page.data.map((book) => book.title)).toEqual([
      'Gamma 100% Guide',
      'beta Basics',
      'Alpha Rising',
    ]);
    expect(page.meta).toEqual({ total: 3, limit: 100, offset: 0 });
  });

  it.each([
    ['title', '?sort=title', ['Alpha Rising', 'beta Basics', 'Gamma 100% Guide']],
    ['price ascending', '?sort=price_asc', ['Gamma 100% Guide', 'Alpha Rising', 'beta Basics']],
    ['price descending', '?sort=price_desc', ['beta Basics', 'Alpha Rising', 'Gamma 100% Guide']],
    ['stock ascending', '?sort=stock_asc', ['Gamma 100% Guide', 'beta Basics', 'Alpha Rising']],
  ])('sorts by %s', async (_label, query, expected) => {
    expect((await listTitles(query)).data.map((book) => book.title)).toEqual(expected);
  });

  it.each([
    ['search by title, case-insensitively', '?q=BETA', ['beta Basics']],
    ['search by author', '?q=zainab', ['Alpha Rising']],
    ['search by ISBN', '?q=978-111', ['Alpha Rising']],
    ['search treats % literally', '?q=100%25', ['Gamma 100% Guide']],
    ['category filter', '?category=Secondary%20Textbooks', ['beta Basics']],
    ['audience filter', '?audience=Academic', ['beta Basics']],
    ['visibility filter', '?visibility=Draft', ['Gamma 100% Guide']],
    ['in stock', '?stockStatus=in_stock', ['Alpha Rising']],
    ['low stock', '?stockStatus=low_stock', ['beta Basics']],
    ['out of stock', '?stockStatus=out_of_stock', ['Gamma 100% Guide']],
    ['combined filters', '?audience=General&visibility=Published', ['Alpha Rising']],
  ])('supports %s', async (_label, query, expected) => {
    expect((await listTitles(query)).data.map((book) => book.title)).toEqual(expected);
  });

  it('paginates and reports the full total', async () => {
    const page = await listTitles('?sort=title&limit=2&offset=2');

    expect(page.data.map((book) => book.title)).toEqual(['Gamma 100% Guide']);
    expect(page.meta).toEqual({ total: 3, limit: 2, offset: 2 });
  });

  it('rejects an invalid sort or an oversized page', async () => {
    for (const query of ['?sort=random', '?limit=501', '?limit=0', '?stockStatus=plenty']) {
      const response = await authed(app, 'GET', booksUrl(adaStore) + query, ada.accessToken);
      expect(response.statusCode, query).toBe(400);
    }
  });
});

describe('editing and archiving', () => {
  it('updates only supplied fields and clears optional ones', async () => {
    const book = await addBook(ada, adaStore, { publisher: 'Heinemann', educationLevel: 'Secondary', isbn: '123' });

    const response = await authed(app, 'PATCH', booksUrl(adaStore, `/${book.id}`), ada.accessToken, {
      priceNgn: 5200,
      visibility: 'Draft',
      publisher: '',
      educationLevel: null,
      featured: true,
    });

    expect(response.statusCode).toBe(200);
    expect(bookResponseSchema.parse(response.json()).data).toMatchObject({
      title: 'Things Fall Apart',
      priceNgn: 5200,
      visibility: 'Draft',
      publisher: null,
      educationLevel: null,
      isbn: '123',
      featured: true,
      stock: 12,
    });
  });

  it('refuses to change stock through an edit', async () => {
    const book = await addBook(ada, adaStore);

    const response = await authed(app, 'PATCH', booksUrl(adaStore, `/${book.id}`), ada.accessToken, {
      stock: 999,
    });

    expect(response.statusCode).toBe(400);
    expect((await listTitles()).data[0]?.stock).toBe(12);
  });

  it('rejects an empty edit and an SKU used by another book', async () => {
    const first = await addBook(ada, adaStore, { sku: 'A-1' });
    await addBook(ada, adaStore, { sku: 'A-2' });

    const empty = await authed(app, 'PATCH', booksUrl(adaStore, `/${first.id}`), ada.accessToken, {});
    const taken = await authed(app, 'PATCH', booksUrl(adaStore, `/${first.id}`), ada.accessToken, { sku: 'A-2' });

    expect(empty.statusCode).toBe(400);
    expect(taken.statusCode).toBe(409);
    expect(errorBodySchema.parse(taken.json()).error.code).toBe('SKU_TAKEN');
  });

  it('archives a book: gone from lists and reads, kept in the database', async () => {
    const book = await addBook(ada, adaStore);

    const archived = await authed(app, 'DELETE', booksUrl(adaStore, `/${book.id}`), ada.accessToken);

    expect(archived.statusCode).toBe(200);
    expect(archived.json()).toEqual({ data: { id: book.id, archived: true } });
    expect((await listTitles()).meta.total).toBe(0);
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await authed(app, method, booksUrl(adaStore, `/${book.id}`), ada.accessToken, method === 'PATCH' ? { title: 'x' } : undefined);
      expect(response.statusCode, method).toBe(404);
    }
    const [row] = await db.select().from(books).where(eq(books.id, book.id));
    expect(row?.archivedAt).not.toBeNull();
  });
});

describe('tenant isolation', () => {
  it('denies every books route without an access token', async () => {
    const book = await addBook(ada, adaStore);
    const routes: Array<['GET' | 'POST' | 'PATCH' | 'DELETE', string]> = [
      ['GET', booksUrl(adaStore)],
      ['POST', booksUrl(adaStore)],
      ['GET', booksUrl(adaStore, `/${book.id}`)],
      ['PATCH', booksUrl(adaStore, `/${book.id}`)],
      ['DELETE', booksUrl(adaStore, `/${book.id}`)],
    ];
    for (const [method, url] of routes) {
      const response = await app.inject({ method, url, remoteAddress: freshIp() });
      expect(response.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it('hides another store’s catalogue entirely and leaves it untouched', async () => {
    const book = await addBook(ada, adaStore);
    const attempts: Array<['GET' | 'POST' | 'PATCH' | 'DELETE', string, unknown]> = [
      ['GET', booksUrl(adaStore), undefined],
      ['POST', booksUrl(adaStore), validBookInput],
      ['GET', booksUrl(adaStore, `/${book.id}`), undefined],
      ['PATCH', booksUrl(adaStore, `/${book.id}`), { title: 'Hijacked' }],
      ['DELETE', booksUrl(adaStore, `/${book.id}`), undefined],
    ];

    for (const [method, url, body] of attempts) {
      const response = await authed(app, method, url, bola.accessToken, body);
      expect(response.statusCode, `${method} ${url}`).toBe(404);
    }

    const [row] = await db.select().from(books).where(eq(books.id, book.id));
    expect(row).toMatchObject({ title: 'Things Fall Apart', archivedAt: null });
    expect(await db.select().from(books)).toHaveLength(1);
  });

  it('does not let a book be reached through a different store’s URL', async () => {
    const book = await addBook(ada, adaStore);

    // Bola owns bolaStore but asks for Ada's book ID under his own store.
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await authed(app, method, booksUrl(bolaStore, `/${book.id}`), bola.accessToken, method === 'PATCH' ? { title: 'x' } : undefined);
      expect(response.statusCode, method).toBe(404);
    }
    expect((await listTitles('', bola, bolaStore)).meta.total).toBe(0);
  });
});
