import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_BOOKS_PER_DEMO_STORE,
  MAX_IMPORT_ROWS,
  authSessionResponseSchema,
  bookListResponseSchema,
  importBooksResponseSchema,
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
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

const importUrl = (storeId: string) => `/api/v1/stores/${storeId}/books/import`;
const row = (index: number, overrides: Record<string, unknown> = {}) => ({
  ...validBookInput,
  title: `Imported Book ${index}`,
  ...overrides,
});

async function makeStore(user: Registered, slug: string): Promise<string> {
  const response = await authed(app, 'POST', '/api/v1/stores', user.accessToken, {
    ...validStoreInput,
    slug,
  });
  return storeMembershipResponseSchema.parse(response.json()).data.store.id;
}

async function openDemo(): Promise<{ user: Registered; storeId: string }> {
  const response = await post(app, '/api/v1/auth/demo', { ip: freshIp() });
  const session = authSessionResponseSchema.parse(response.json()).data;
  const list = await authed(app, 'GET', '/api/v1/stores', session.accessToken);
  const storeId = storeMembershipListResponseSchema.parse(list.json()).data[0]?.store.id ?? '';
  return {
    user: { accessToken: session.accessToken, refreshToken: '', userId: session.user.id },
    storeId,
  };
}

async function countBooks(storeId: string): Promise<number> {
  return (await db.select().from(books).where(eq(books.storeId, storeId))).length;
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
});

describe('POST /api/v1/stores/:storeId/books/import', () => {
  it('imports every row in order with opening stock and generated SKUs', async () => {
    const response = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: [
        row(1, { stock: 7 }),
        row(2, { audience: 'Academic', visibility: 'Draft', isbn: '978-1', publisher: '' }),
        row(3, { sku: 'CUSTOM-3' }),
      ],
    });

    expect(response.statusCode, response.body).toBe(201);
    const body = importBooksResponseSchema.parse(response.json());
    expect(body.meta.imported).toBe(3);
    expect(body.data.map((book) => book.title)).toEqual([
      'Imported Book 1',
      'Imported Book 2',
      'Imported Book 3',
    ]);
    expect(body.data[0]).toMatchObject({ stock: 7, visibility: 'Published', storeId: adaStore });
    expect(body.data[0]?.sku).toMatch(/^GEN-[0-9A-F]{8}$/);
    expect(body.data[1]).toMatchObject({ visibility: 'Draft', isbn: '978-1', publisher: null });
    expect(body.data[1]?.sku).toMatch(/^ACA-/);
    expect(body.data[2]?.sku).toBe('CUSTOM-3');

    const list = await authed(app, 'GET', `/api/v1/stores/${adaStore}/books`, ada.accessToken);
    const listed = bookListResponseSchema.parse(list.json());
    expect(listed.meta.total).toBe(3);
    // Newest-first listing shows the file in its original order.
    expect(listed.data.map((book) => book.title)).toEqual([
      'Imported Book 1',
      'Imported Book 2',
      'Imported Book 3',
    ]);
  });

  it('reports every bad row by position and imports nothing', async () => {
    const response = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: [
        row(1),
        row(2, { priceNgn: 0 }),
        row(3),
        row(4, { title: '', stock: -5, audience: 'Kids' }),
      ],
    });

    expect(response.statusCode).toBe(400);
    const { error } = errorBodySchema.parse(response.json());
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields ?? {}).sort()).toEqual([
      'books.1.priceNgn',
      'books.3.audience',
      'books.3.stock',
      'books.3.title',
    ]);
    expect(await countBooks(adaStore)).toBe(0);
  });

  it('rejects duplicate SKUs inside the file, naming the later row', async () => {
    const response = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: [row(1, { sku: 'DUP-1' }), row(2), row(3, { sku: 'DUP-1' })],
    });

    expect(response.statusCode).toBe(400);
    const fields = errorBodySchema.parse(response.json()).error.fields ?? {};
    expect(Object.keys(fields)).toEqual(['books.2.sku']);
    expect(fields['books.2.sku']?.[0]).toContain('earlier row');
    expect(await countBooks(adaStore)).toBe(0);
  });

  it('rejects SKUs already used by a live book, and allows ones freed by archiving', async () => {
    const existing = await authed(app, 'POST', `/api/v1/stores/${adaStore}/books`, ada.accessToken, {
      ...validBookInput,
      sku: 'TAKEN-1',
    });
    const existingId = (existing.json() as { data: { id: string } }).data.id;

    const clash = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: [row(1), row(2, { sku: 'TAKEN-1' })],
    });
    expect(clash.statusCode).toBe(409);
    const { error } = errorBodySchema.parse(clash.json());
    expect(error.code).toBe('SKU_TAKEN');
    expect(Object.keys(error.fields ?? {})).toEqual(['books.1.sku']);
    expect(await countBooks(adaStore)).toBe(1);

    await authed(app, 'DELETE', `/api/v1/stores/${adaStore}/books/${existingId}`, ada.accessToken);
    const retry = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: [row(2, { sku: 'TAKEN-1' })],
    });
    expect(retry.statusCode).toBe(201);
  });

  it.each([
    ['an empty list', [], 'books'],
    ['too many rows', Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => row(i)), 'books'],
  ])('rejects %s', async (_label, rows, field) => {
    const response = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: rows,
    });

    expect(response.statusCode).toBe(400);
    expect(errorBodySchema.parse(response.json()).error.fields?.[field]).toBeTruthy();
  });

  it('accepts the maximum batch size', async () => {
    const response = await authed(app, 'POST', importUrl(adaStore), ada.accessToken, {
      books: Array.from({ length: MAX_IMPORT_ROWS }, (_, i) => row(i)),
    });

    expect(response.statusCode, response.body.slice(0, 200)).toBe(201);
    expect(await countBooks(adaStore)).toBe(MAX_IMPORT_ROWS);
  });

  it('refuses an import that would pass the catalogue cap, importing nothing', async () => {
    const { user, storeId } = await openDemo();
    await db.insert(books).values(
      Array.from({ length: MAX_BOOKS_PER_DEMO_STORE - 5 }, (_, index) => ({
        storeId,
        title: `Filler ${index}`,
        authors: 'Filler',
        sku: `FILL-${index}`,
        category: 'Fiction & Literature',
        priceNgn: 1000,
        stock: 1,
        audience: 'General' as const,
        cover: { bg: '#164232', accent: '#D4A373', text: '#F8F7F4', style: 'editorial' as const },
      }))
    );

    const tooMany = await authed(app, 'POST', importUrl(storeId), user.accessToken, {
      books: Array.from({ length: 6 }, (_, i) => row(i)),
    });
    expect(tooMany.statusCode).toBe(409);
    expect(errorBodySchema.parse(tooMany.json()).error.code).toBe('LIMIT_REACHED');
    expect(await countBooks(storeId)).toBe(MAX_BOOKS_PER_DEMO_STORE - 5);

    const fits = await authed(app, 'POST', importUrl(storeId), user.accessToken, {
      books: Array.from({ length: 5 }, (_, i) => row(i)),
    });
    expect(fits.statusCode).toBe(201);
    expect(await countBooks(storeId)).toBe(MAX_BOOKS_PER_DEMO_STORE);
  });

  it('never overshoots the cap when two imports race', async () => {
    const { user, storeId } = await openDemo();
    const batch = (prefix: string) => ({
      books: Array.from({ length: 60 }, (_, i) => row(i, { title: `${prefix} ${i}` })),
    });

    const results = await Promise.all([
      authed(app, 'POST', importUrl(storeId), user.accessToken, batch('A')),
      authed(app, 'POST', importUrl(storeId), user.accessToken, batch('B')),
    ]);

    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 409]);
    expect(await countBooks(storeId)).toBe(60);
  });

  it('is owner-only and writes nothing for anyone else', async () => {
    const payload = { books: [row(1), row(2)] };

    const outsider = await authed(app, 'POST', importUrl(adaStore), bola.accessToken, payload);
    const anonymous = await app.inject({
      method: 'POST',
      url: importUrl(adaStore),
      remoteAddress: freshIp(),
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify(payload),
    });

    expect(outsider.statusCode).toBe(404);
    expect(anonymous.statusCode).toBe(401);
    expect(await countBooks(adaStore)).toBe(0);
  });
});
