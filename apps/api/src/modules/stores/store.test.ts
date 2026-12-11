import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
} from '@shelfspace/shared';
import { buildApp } from '../../app.js';
import { db } from '../../db/index.js';
import { storeMemberships, stores } from '../../db/schema/index.js';
import {
  authed,
  errorBodySchema,
  get,
  registerUser,
  resetDatabase,
  validStoreInput,
  type Registered,
  type TestApp,
} from '../../test/helpers.js';

let app: TestApp;
let ada: Registered;
let bola: Registered;

async function createStoreFor(user: Registered, overrides: Record<string, unknown> = {}) {
  return authed(app, 'POST', '/api/v1/stores', user.accessToken, {
    ...validStoreInput,
    ...overrides,
  });
}

async function createdStoreId(user: Registered, overrides: Record<string, unknown> = {}) {
  const response = await createStoreFor(user, overrides);
  expect(response.statusCode).toBe(201);
  return storeMembershipResponseSchema.parse(response.json()).data.store.id;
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
});

describe('authentication', () => {
  it('denies every store route without a valid access token', async () => {
    const id = '0b0f6f2e-3a4c-4a52-9f3b-0d6f1d1c2e11';
    const routes: Array<['GET' | 'POST' | 'PATCH', string]> = [
      ['GET', '/api/v1/stores'],
      ['POST', '/api/v1/stores'],
      ['GET', `/api/v1/stores/${id}`],
      ['PATCH', `/api/v1/stores/${id}`],
    ];
    for (const [method, url] of routes) {
      const response = await app.inject({ method, url, remoteAddress: '10.9.9.9' });
      expect(response.statusCode, `${method} ${url}`).toBe(401);
    }
  });
});

describe('POST /api/v1/stores', () => {
  it('creates the store and the owner membership together, applying defaults', async () => {
    const response = await createStoreFor(ada);

    expect(response.statusCode).toBe(201);
    const { data } = storeMembershipResponseSchema.parse(response.json());
    expect(data.role).toBe('owner');
    expect(data.store).toMatchObject({
      slug: 'roving-books',
      name: 'Roving Books & Study Hub',
      published: true,
      accentTheme: 'forest',
      lowStockThreshold: 5,
    });

    const memberships = await db.select().from(storeMemberships);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({ storeId: data.store.id, userId: ada.userId });
  });

  it('normalises the slug and stores an empty address as null', async () => {
    const response = await createStoreFor(ada, { slug: ' Roving-Books ', address: '' });

    expect(response.statusCode).toBe(201);
    const { store } = storeMembershipResponseSchema.parse(response.json()).data;
    expect(store.slug).toBe('roving-books');
    expect(store.address).toBeNull();
  });

  it('returns 409 SLUG_TAKEN for a slug used by any user, and creates nothing', async () => {
    await createdStoreId(ada);

    const response = await createStoreFor(bola, { name: 'Different Store' });

    expect(response.statusCode).toBe(409);
    const body = errorBodySchema.parse(response.json());
    expect(body.error.code).toBe('SLUG_TAKEN');
    expect(body.error.fields?.slug).toBeTruthy();
    expect(await db.select().from(stores)).toHaveLength(1);
    expect(await db.select().from(storeMemberships)).toHaveLength(1);
  });

  it('lets only one of two concurrent requests claim the same slug', async () => {
    const results = await Promise.all([
      createStoreFor(ada, { slug: 'race-books' }),
      createStoreFor(bola, { slug: 'race-books' }),
    ]);

    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 409]);
    expect(await db.select().from(stores)).toHaveLength(1);
    expect(await db.select().from(storeMemberships)).toHaveLength(1);
  });

  it.each([
    ['reserved', 'admin'],
    ['uppercase symbols', 'My Store!'],
    ['leading hyphen', '-books'],
    ['double hyphen', 'a--b'],
    ['too short', 'a'],
  ])('rejects an invalid slug (%s)', async (_label, slug) => {
    const response = await createStoreFor(ada, { slug });

    expect(response.statusCode).toBe(400);
    expect(errorBodySchema.parse(response.json()).error.fields?.slug).toBeTruthy();
  });

  it('rejects missing and malformed fields', async () => {
    const response = await authed(app, 'POST', '/api/v1/stores', ada.accessToken, {
      name: 'X',
      storeType: 'Bakery',
      slug: 'ok-slug',
    });

    expect(response.statusCode).toBe(400);
    const fields = errorBodySchema.parse(response.json()).error.fields ?? {};
    expect(Object.keys(fields)).toEqual(
      expect.arrayContaining(['name', 'storeType', 'description', 'cityState', 'phone', 'whatsapp'])
    );
  });
});

describe('GET /api/v1/stores', () => {
  it('lists only stores the caller is a member of', async () => {
    await createdStoreId(ada, { slug: 'ada-books' });
    await createdStoreId(ada, { slug: 'ada-annex' });
    await createdStoreId(bola, { slug: 'bola-books' });

    const response = await authed(app, 'GET', '/api/v1/stores', ada.accessToken);

    expect(response.statusCode).toBe(200);
    const { data } = storeMembershipListResponseSchema.parse(response.json());
    expect(data.map((item) => item.store.slug)).toEqual(['ada-books', 'ada-annex']);
    expect(data.every((item) => item.role === 'owner')).toBe(true);
  });

  it('returns an empty list for a user who has not created a store', async () => {
    const response = await authed(app, 'GET', '/api/v1/stores', bola.accessToken);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: [] });
  });
});

describe('tenant isolation', () => {
  it('returns 404, not 403, when another user requests the store by ID', async () => {
    const storeId = await createdStoreId(ada);
    const missingId = '0b0f6f2e-3a4c-4a52-9f3b-0d6f1d1c2e11';

    const foreign = await authed(app, 'GET', `/api/v1/stores/${storeId}`, bola.accessToken);
    const missing = await authed(app, 'GET', `/api/v1/stores/${missingId}`, bola.accessToken);

    expect(foreign.statusCode).toBe(404);
    expect(missing.statusCode).toBe(404);
    const strip = (body: unknown) => {
      const { error } = errorBodySchema.parse(body);
      return { ...error, requestId: '' };
    };
    expect(strip(foreign.json())).toEqual(strip(missing.json()));
  });

  it('refuses to let another user change a store, and leaves it untouched', async () => {
    const storeId = await createdStoreId(ada);

    const response = await authed(app, 'PATCH', `/api/v1/stores/${storeId}`, bola.accessToken, {
      name: 'Hijacked',
      published: false,
    });

    expect(response.statusCode).toBe(404);
    const [row] = await db.select().from(stores).where(eq(stores.id, storeId));
    expect(row?.name).toBe('Roving Books & Study Hub');
    expect(row?.published).toBe(true);
  });

  it('keeps a user out of a store after their session is revoked', async () => {
    const storeId = await createdStoreId(ada);
    await authed(app, 'GET', '/api/v1/stores', ada.accessToken);
    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      remoteAddress: '10.8.8.8',
      headers: { origin: 'http://localhost:3000' },
      cookies: { shelfspace_rt: ada.refreshToken },
    });
    expect(logout.statusCode).toBe(200);

    const response = await get(app, `/api/v1/stores/${storeId}`, ada.accessToken);

    expect(response.statusCode).toBe(401);
  });

  it('rejects a store ID that is not a UUID', async () => {
    const response = await authed(app, 'GET', '/api/v1/stores/not-a-uuid', ada.accessToken);

    expect(response.statusCode).toBe(400);
  });
});

describe('GET and PATCH /api/v1/stores/:storeId', () => {
  it('returns the store to its owner', async () => {
    const storeId = await createdStoreId(ada);

    const response = await authed(app, 'GET', `/api/v1/stores/${storeId}`, ada.accessToken);

    expect(response.statusCode).toBe(200);
    expect(storeMembershipResponseSchema.parse(response.json()).data.store.id).toBe(storeId);
  });

  it('updates only the supplied fields and clears optional ones with an empty string', async () => {
    const storeId = await createdStoreId(ada);

    const response = await authed(app, 'PATCH', `/api/v1/stores/${storeId}`, ada.accessToken, {
      name: 'Roving Books',
      published: false,
      address: '',
      lowStockThreshold: 8,
    });

    expect(response.statusCode).toBe(200);
    const { store } = storeMembershipResponseSchema.parse(response.json()).data;
    expect(store).toMatchObject({
      name: 'Roving Books',
      published: false,
      address: null,
      lowStockThreshold: 8,
      slug: 'roving-books',
      phone: '+234 802 640 1980',
    });
    expect(new Date(store.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(store.createdAt).getTime()
    );
  });

  it('rejects an empty update and a slug owned by another store', async () => {
    const storeId = await createdStoreId(ada, { slug: 'ada-books' });
    await createdStoreId(bola, { slug: 'bola-books' });

    const empty = await authed(app, 'PATCH', `/api/v1/stores/${storeId}`, ada.accessToken, {});
    const taken = await authed(app, 'PATCH', `/api/v1/stores/${storeId}`, ada.accessToken, {
      slug: 'bola-books',
    });

    expect(empty.statusCode).toBe(400);
    expect(taken.statusCode).toBe(409);
    expect(errorBodySchema.parse(taken.json()).error.code).toBe('SLUG_TAKEN');
  });
});
