import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  authSessionResponseSchema,
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
} from '@shelfspace/shared';
import { buildApp } from '../../app.js';
import { db } from '../../db/index.js';
import { authSessions, storeMemberships, stores, users } from '../../db/schema/index.js';
import { hashPassword } from '../auth/auth.passwords.js';
import {
  PASSWORD,
  authed,
  errorBodySchema,
  freshIp,
  get,
  post,
  refreshCookieOf,
  registerUser,
  resetDatabase,
  validStoreInput,
  type TestApp,
} from '../../test/helpers.js';
import { purgeExpiredDemos } from './demo.purge.js';

let app: TestApp;

interface DemoSession {
  accessToken: string;
  refreshToken: string;
  userId: string;
  storeId: string;
}

async function openDemo(ip: string = freshIp()): Promise<DemoSession> {
  const response = await post(app, '/api/v1/auth/demo', { ip });
  expect(response.statusCode).toBe(201);
  const { data } = authSessionResponseSchema.parse(response.json());
  const refreshToken = refreshCookieOf(response);
  if (!refreshToken) throw new Error('demo did not set a refresh cookie');

  const list = await authed(app, 'GET', '/api/v1/stores', data.accessToken);
  const [membership] = storeMembershipListResponseSchema.parse(list.json()).data;
  if (!membership) throw new Error('demo has no store');
  return {
    accessToken: data.accessToken,
    refreshToken,
    userId: data.user.id,
    storeId: membership.store.id,
  };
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
});

describe('POST /api/v1/auth/demo', () => {
  it('creates a private sandbox with a sample store the visitor owns', async () => {
    const response = await post(app, '/api/v1/auth/demo');

    expect(response.statusCode).toBe(201);
    const { data } = authSessionResponseSchema.parse(response.json());
    expect(data.user.isDemo).toBe(true);
    const expiry = new Date(data.user.demoExpiresAt ?? 0).getTime() - Date.now();
    expect(expiry).toBeGreaterThan(23 * 3600 * 1000);
    expect(expiry).toBeLessThanOrEqual(24 * 3600 * 1000);
    expect(refreshCookieOf(response)).toBeTruthy();

    const list = await authed(app, 'GET', '/api/v1/stores', data.accessToken);
    const memberships = storeMembershipListResponseSchema.parse(list.json()).data;
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.role).toBe('owner');
    expect(memberships[0]?.store).toMatchObject({
      name: 'Northstar Books & Learning',
      isDemo: true,
      published: false,
    });
    expect(memberships[0]?.store.slug).toMatch(/^demo-[0-9a-f]{10}$/);
  });

  it('gives every visitor their own sandbox that nobody else can reach', async () => {
    const first = await openDemo();
    const second = await openDemo();
    const real = await registerUser(app, 'ada@example.com');
    const realStore = await authed(app, 'POST', '/api/v1/stores', real.accessToken, validStoreInput);
    const realStoreId = storeMembershipResponseSchema.parse(realStore.json()).data.store.id;

    expect(first.storeId).not.toBe(second.storeId);
    for (const [token, id] of [
      [first.accessToken, second.storeId],
      [second.accessToken, first.storeId],
      [first.accessToken, realStoreId],
      [real.accessToken, first.storeId],
    ] as const) {
      const read = await authed(app, 'GET', `/api/v1/stores/${id}`, token);
      const write = await authed(app, 'PATCH', `/api/v1/stores/${id}`, token, { name: 'Hacked' });
      expect(read.statusCode).toBe(404);
      expect(write.statusCode).toBe(404);
    }

    const realList = await authed(app, 'GET', '/api/v1/stores', real.accessToken);
    expect(storeMembershipListResponseSchema.parse(realList.json()).data).toHaveLength(1);
  });

  it('lets the visitor write to their own sandbox without touching anyone else’s', async () => {
    const mine = await openDemo();
    const other = await openDemo();

    const response = await authed(app, 'PATCH', `/api/v1/stores/${mine.storeId}`, mine.accessToken, {
      name: 'My Edited Demo Store',
      accentTheme: 'teal',
      lowStockThreshold: 9,
      storeNotice: '',
    });

    expect(response.statusCode).toBe(200);
    expect(storeMembershipResponseSchema.parse(response.json()).data.store).toMatchObject({
      name: 'My Edited Demo Store',
      accentTheme: 'teal',
      lowStockThreshold: 9,
      storeNotice: null,
    });
    const [untouched] = await db.select().from(stores).where(eq(stores.id, other.storeId));
    expect(untouched?.name).toBe('Northstar Books & Learning');
  });

  it('keeps sandbox stores private and prevents them claiming addresses or more stores', async () => {
    const demo = await openDemo();
    const [current] = await db.select().from(stores).where(eq(stores.id, demo.storeId));

    const publish = await authed(app, 'PATCH', `/api/v1/stores/${demo.storeId}`, demo.accessToken, {
      published: true,
    });
    const newSlug = await authed(app, 'PATCH', `/api/v1/stores/${demo.storeId}`, demo.accessToken, {
      slug: 'northstar-books',
    });
    const sameSlug = await authed(app, 'PATCH', `/api/v1/stores/${demo.storeId}`, demo.accessToken, {
      slug: current?.slug,
      published: false,
    });
    const another = await authed(app, 'POST', '/api/v1/stores', demo.accessToken, validStoreInput);

    expect(publish.statusCode).toBe(403);
    expect(newSlug.statusCode).toBe(403);
    expect(errorBodySchema.parse(publish.json()).error.code).toBe('FORBIDDEN');
    expect(sameSlug.statusCode).toBe(200);
    expect(another.statusCode).toBe(403);
    expect(await db.select().from(stores)).toHaveLength(1);
  });

  it('enforces “never public” in the database, not just in the routes', async () => {
    const demo = await openDemo();

    await expect(
      db.update(stores).set({ published: true }).where(eq(stores.id, demo.storeId))
    ).rejects.toThrow();
  });

  it('cannot be signed into with a password', async () => {
    const demo = await openDemo();
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(PASSWORD) })
      .where(eq(users.id, demo.userId));
    const [row] = await db.select().from(users).where(eq(users.id, demo.userId));

    const response = await post(app, '/api/v1/auth/login', {
      body: { email: row?.email, password: PASSWORD },
    });

    expect(response.statusCode).toBe(401);
    expect(errorBodySchema.parse(response.json()).error.code).toBe('INVALID_CREDENTIALS');
  });

  it('survives a token refresh but never outlives its sandbox', async () => {
    const demo = await openDemo();

    const refreshed = await post(app, '/api/v1/auth/refresh', { refreshToken: demo.refreshToken });
    expect(refreshed.statusCode).toBe(200);
    const [session] = await db.select().from(authSessions);
    const [user] = await db.select().from(users).where(eq(users.id, demo.userId));
    expect(session?.expiresAt.getTime()).toBeLessThanOrEqual(user?.demoExpiresAt?.getTime() ?? 0);
  });

  it('deletes the sandbox immediately when the visitor leaves', async () => {
    const demo = await openDemo();
    const real = await registerUser(app, 'ada@example.com');

    const logout = await post(app, '/api/v1/auth/logout', { refreshToken: demo.refreshToken });

    expect(logout.statusCode).toBe(200);
    expect(await db.select().from(stores)).toHaveLength(0);
    expect(await db.select().from(storeMemberships)).toHaveLength(0);
    const remaining = await db.select().from(users);
    expect(remaining.map((row) => row.id)).toEqual([real.userId]);
    expect((await get(app, '/api/v1/auth/me', demo.accessToken)).statusCode).toBe(401);
  });

  it('purges only expired sandboxes, never real accounts or live sandboxes', async () => {
    const expired = await openDemo();
    const live = await openDemo();
    const real = await registerUser(app, 'ada@example.com');
    await authed(app, 'POST', '/api/v1/stores', real.accessToken, validStoreInput);
    const past = new Date(Date.now() - 1000);
    await db.update(users).set({ demoExpiresAt: past }).where(eq(users.id, expired.userId));
    await db
      .update(authSessions)
      .set({ expiresAt: past })
      .where(eq(authSessions.userId, expired.userId));

    // An expired sandbox is locked out even before the purge runs.
    expect((await get(app, '/api/v1/auth/me', expired.accessToken)).statusCode).toBe(401);
    expect(
      (await post(app, '/api/v1/auth/refresh', { refreshToken: expired.refreshToken })).statusCode
    ).toBe(401);

    expect(await purgeExpiredDemos()).toBe(1);

    const remainingUsers = (await db.select().from(users)).map((row) => row.id).sort();
    expect(remainingUsers).toEqual([live.userId, real.userId].sort());
    const remainingStores = await db.select().from(stores);
    expect(remainingStores).toHaveLength(2);
    expect(remainingStores.some((row) => row.id === expired.storeId)).toBe(false);
  });

  it('rejects a foreign Origin', async () => {
    const response = await post(app, '/api/v1/auth/demo', { origin: 'https://evil.example' });

    expect(response.statusCode).toBe(403);
  });

  it('limits how many sandboxes one client can open', async () => {
    const ip = freshIp();
    const statuses: number[] = [];
    for (let index = 0; index < 4; index += 1) {
      statuses.push((await post(app, '/api/v1/auth/demo', { ip })).statusCode);
    }

    expect(statuses).toEqual([201, 201, 201, 429]);
  });

  it('stops creating sandboxes at the global cap, and frees room when one is purged', async () => {
    await openDemo();
    await openDemo();
    const third = await openDemo();

    const blocked = await post(app, '/api/v1/auth/demo');
    expect(blocked.statusCode).toBe(503);
    expect(errorBodySchema.parse(blocked.json()).error.code).toBe('DEMO_UNAVAILABLE');
    expect(await db.select().from(users)).toHaveLength(3);

    await post(app, '/api/v1/auth/logout', { refreshToken: third.refreshToken });
    expect((await post(app, '/api/v1/auth/demo')).statusCode).toBe(201);
  });

  it('never exceeds the cap under concurrent requests', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () => post(app, '/api/v1/auth/demo'))
    );

    const created = results.filter((result) => result.statusCode === 201).length;
    expect(created).toBe(3);
    expect(results.filter((result) => result.statusCode === 503)).toHaveLength(3);
    expect(await db.select().from(users)).toHaveLength(3);
  });
});
