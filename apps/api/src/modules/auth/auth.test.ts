import { eq } from 'drizzle-orm';
import { SignJWT } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { authSessionResponseSchema } from '@shelfspace/shared';
import { db } from '../../db/index.js';
import { authSessions, refreshTokens, users } from '../../db/schema/index.js';
import {
  PASSWORD,
  REFRESH_COOKIE,
  errorBodySchema,
  freshIp,
  get,
  post,
  refreshCookieOf,
  registerUser,
  resetDatabase,
  type TestApp,
} from '../../test/helpers.js';
import { buildApp } from '../../app.js';

let app: TestApp;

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

describe('POST /api/v1/auth/register', () => {
  it('creates a user, an Argon2id hash, and a hashed refresh token behind an HttpOnly cookie', async () => {
    const response = await post(app, '/api/v1/auth/register', {
      body: { name: '  Ada Obi ', email: 'Ada@Example.com ', password: PASSWORD },
    });

    expect(response.statusCode).toBe(201);
    const body = authSessionResponseSchema.parse(response.json());
    expect(body.data.user.email).toBe('ada@example.com');
    expect(body.data.user.name).toBe('Ada Obi');
    expect(JSON.stringify(response.json())).not.toContain('passwordHash');
    expect(response.headers['x-request-id']).toBeTruthy();

    const [row] = await db.select().from(users);
    expect(row?.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(row?.passwordHash).not.toContain(PASSWORD);

    const cookie = response.cookies.find((item) => item.name === REFRESH_COOKIE);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Lax');
    expect(cookie?.path).toBe('/api/v1/auth');

    const stored = await db.select().from(refreshTokens);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).not.toBe(cookie?.value);
  });

  it('rejects invalid input with field errors', async () => {
    const response = await post(app, '/api/v1/auth/register', {
      body: { name: 'A', email: 'not-an-email', password: 'short' },
    });

    expect(response.statusCode).toBe(400);
    const body = errorBodySchema.parse(response.json());
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.error.fields ?? {}).sort()).toEqual(['email', 'name', 'password']);
  });

  it('rejects a duplicate email regardless of case', async () => {
    await registerUser(app, 'ada@example.com');

    const response = await post(app, '/api/v1/auth/register', {
      body: { name: 'Someone Else', email: 'ADA@example.com', password: PASSWORD },
    });

    expect(response.statusCode).toBe(409);
    expect(errorBodySchema.parse(response.json()).error.code).toBe('EMAIL_IN_USE');
    expect(await db.select().from(users)).toHaveLength(1);
  });
});

describe('origin checks on cookie-backed endpoints', () => {
  it.each(['/register', '/login', '/refresh', '/logout'])(
    'rejects %s from a foreign or missing Origin',
    async (path) => {
      const body = { name: 'Ada Obi', email: 'ada@example.com', password: PASSWORD };
      const foreign = await post(app, `/api/v1/auth${path}`, {
        body,
        origin: 'https://evil.example',
      });
      const missing = await post(app, `/api/v1/auth${path}`, { body, origin: null });

      for (const response of [foreign, missing]) {
        expect(response.statusCode).toBe(403);
        expect(errorBodySchema.parse(response.json()).error.code).toBe('FORBIDDEN_ORIGIN');
      }
    }
  );
});

describe('POST /api/v1/auth/login', () => {
  it('signs in with valid credentials, case-insensitively', async () => {
    await registerUser(app, 'ada@example.com');

    const response = await post(app, '/api/v1/auth/login', {
      body: { email: 'ADA@example.com', password: PASSWORD },
    });

    expect(response.statusCode).toBe(200);
    expect(authSessionResponseSchema.parse(response.json()).data.user.email).toBe(
      'ada@example.com'
    );
    expect(refreshCookieOf(response)).toBeTruthy();
    expect(await db.select().from(authSessions)).toHaveLength(2);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    await registerUser(app, 'ada@example.com');

    const wrongPassword = await post(app, '/api/v1/auth/login', {
      body: { email: 'ada@example.com', password: 'not-the-password' },
    });
    const unknownEmail = await post(app, '/api/v1/auth/login', {
      body: { email: 'nobody@example.com', password: 'not-the-password' },
    });

    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    const first = errorBodySchema.parse(wrongPassword.json()).error;
    const second = errorBodySchema.parse(unknownEmail.json()).error;
    expect(first.code).toBe('INVALID_CREDENTIALS');
    expect({ ...first, requestId: '' }).toEqual({ ...second, requestId: '' });
    expect(refreshCookieOf(wrongPassword)).toBeUndefined();
  });
});

describe('GET /api/v1/auth/me', () => {
  it('denies requests without a valid access token', async () => {
    const missing = await get(app, '/api/v1/auth/me');
    const garbage = await get(app, '/api/v1/auth/me', 'not.a.jwt');

    expect(missing.statusCode).toBe(401);
    expect(garbage.statusCode).toBe(401);
    expect(errorBodySchema.parse(missing.json()).error.code).toBe('UNAUTHORIZED');
  });

  it('returns the current user for a valid access token', async () => {
    const { accessToken } = await registerUser(app);

    const response = await get(app, '/api/v1/auth/me', accessToken);

    expect(response.statusCode).toBe(200);
    expect(response.json<{ data: { user: { email: string } } }>().data.user.email).toBe(
      'ada@example.com'
    );
  });

  it('rejects an expired access token, and a refresh restores access', async () => {
    const { userId, refreshToken } = await registerUser(app);
    const [session] = await db.select().from(authSessions);
    const expired = await new SignJWT({ sid: session?.id })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer('shelfspace-test')
      .setAudience('shelfspace-web')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));

    expect((await get(app, '/api/v1/auth/me', expired)).statusCode).toBe(401);

    const refreshed = await post(app, '/api/v1/auth/refresh', { refreshToken });
    expect(refreshed.statusCode).toBe(200);
    const next = authSessionResponseSchema.parse(refreshed.json()).data.accessToken;
    expect((await get(app, '/api/v1/auth/me', next)).statusCode).toBe(200);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token and issues a working access token', async () => {
    const { refreshToken } = await registerUser(app);

    const response = await post(app, '/api/v1/auth/refresh', { refreshToken });

    expect(response.statusCode).toBe(200);
    const rotated = refreshCookieOf(response);
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(refreshToken);
    const token = authSessionResponseSchema.parse(response.json()).data.accessToken;
    expect((await get(app, '/api/v1/auth/me', token)).statusCode).toBe(200);

    const rows = await db.select().from(refreshTokens);
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.usedAt !== null)).toHaveLength(1);
  });

  it('denies a request without a cookie and clears nothing it cannot identify', async () => {
    const response = await post(app, '/api/v1/auth/refresh');

    expect(response.statusCode).toBe(401);
    expect(errorBodySchema.parse(response.json()).error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an expired refresh token', async () => {
    const { refreshToken } = await registerUser(app);
    await db.update(refreshTokens).set({ expiresAt: new Date(Date.now() - 1000) });

    const response = await post(app, '/api/v1/auth/refresh', { refreshToken });

    expect(response.statusCode).toBe(401);
  });

  it('revokes the whole session when an old refresh token is replayed', async () => {
    const { refreshToken: original } = await registerUser(app);
    const first = await post(app, '/api/v1/auth/refresh', { refreshToken: original });
    const current = refreshCookieOf(first);
    const currentAccess = authSessionResponseSchema.parse(first.json()).data.accessToken;

    const replay = await post(app, '/api/v1/auth/refresh', { refreshToken: original });
    expect(replay.statusCode).toBe(401);

    const [session] = await db.select().from(authSessions);
    expect(session?.revokedAt).not.toBeNull();
    expect(session?.revokedReason).toBe('reuse_detected');

    // The legitimate newest token and its access token die with the family.
    const afterRevoke = await post(app, '/api/v1/auth/refresh', { refreshToken: current });
    expect(afterRevoke.statusCode).toBe(401);
    expect((await get(app, '/api/v1/auth/me', currentAccess)).statusCode).toBe(401);
  });

  it('lets only one of two concurrent refreshes with the same token win', async () => {
    const { refreshToken } = await registerUser(app);

    const results = await Promise.all([
      post(app, '/api/v1/auth/refresh', { refreshToken }),
      post(app, '/api/v1/auth/refresh', { refreshToken }),
    ]);

    expect(results.map((result) => result.statusCode).sort()).toEqual([200, 401]);
    const [session] = await db.select().from(authSessions);
    expect(session?.revokedReason).toBe('reuse_detected');
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('revokes the session, clears the cookie, and kills its tokens', async () => {
    const { accessToken, refreshToken } = await registerUser(app);

    const response = await post(app, '/api/v1/auth/logout', { refreshToken });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: { loggedOut: true } });
    expect(refreshCookieOf(response)).toBe('');
    expect(
      (await db.select().from(authSessions).where(eq(authSessions.revokedReason, 'logout')))
        .length
    ).toBe(1);
    expect((await post(app, '/api/v1/auth/refresh', { refreshToken })).statusCode).toBe(401);
    expect((await get(app, '/api/v1/auth/me', accessToken)).statusCode).toBe(401);
  });

  it('succeeds even when there is no session to end', async () => {
    const response = await post(app, '/api/v1/auth/logout');

    expect(response.statusCode).toBe(200);
  });

  it('only ends its own session, not the same user’s other sessions', async () => {
    const { refreshToken: first } = await registerUser(app);
    const secondLogin = await post(app, '/api/v1/auth/login', {
      body: { email: 'ada@example.com', password: PASSWORD },
    });
    const second = refreshCookieOf(secondLogin);

    await post(app, '/api/v1/auth/logout', { refreshToken: first });

    expect((await post(app, '/api/v1/auth/refresh', { refreshToken: second })).statusCode).toBe(
      200
    );
  });
});

describe('rate limiting and error shape', () => {
  it('limits login attempts per client and keeps other routes in separate buckets', async () => {
    const ip = freshIp();
    const attempt = () =>
      post(app, '/api/v1/auth/login', {
        body: { email: 'nobody@example.com', password: 'whatever-password' },
        ip,
      });

    const statuses: number[] = [];
    for (let index = 0; index < 6; index += 1) statuses.push((await attempt()).statusCode);

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    const limited = await attempt();
    expect(errorBodySchema.parse(limited.json()).error.code).toBe('RATE_LIMITED');
    expect(limited.headers['retry-after']).toBeTruthy();

    const register = await post(app, '/api/v1/auth/register', {
      body: { name: 'Ada Obi', email: 'ada@example.com', password: PASSWORD },
      ip,
    });
    expect(register.statusCode).toBe(201);
  });

  it('returns the error envelope with a request ID for unknown routes and bad JSON', async () => {
    const missing = await get(app, '/api/v1/nope');
    expect(missing.statusCode).toBe(404);
    expect(errorBodySchema.parse(missing.json()).error.code).toBe('NOT_FOUND');

    const badJson = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: freshIp(),
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(badJson.statusCode).toBe(400);
    const body = errorBodySchema.parse(badJson.json());
    expect(body.error.requestId).toBe(badJson.headers['x-request-id']);
  });
});
