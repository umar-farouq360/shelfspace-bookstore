import { sql } from 'drizzle-orm';
import type { LightMyRequestResponse } from 'fastify';
import { z } from 'zod';
import { authSessionResponseSchema } from '@shelfspace/shared';
import { buildApp } from '../app.js';
import { db } from '../db/index.js';

export type TestApp = ReturnType<typeof buildApp>;

export const ORIGIN = 'http://localhost:3000';
export const REFRESH_COOKIE = 'shelfspace_rt';
export const PASSWORD = 'correct-horse-battery';

export async function resetDatabase(): Promise<void> {
  await db.execute(sql`truncate table users, stores cascade`);
}

let ipCounter = 0;
/** Each request gets its own client IP so rate-limit buckets never leak between tests. */
export function freshIp(): string {
  ipCounter += 1;
  return `10.1.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

interface PostOptions {
  body?: unknown;
  refreshToken?: string | undefined;
  origin?: string | null;
  ip?: string;
}

export function post(
  app: TestApp,
  url: string,
  options: PostOptions = {}
): Promise<LightMyRequestResponse> {
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  const headers: Record<string, string> = {};
  if (origin !== null) headers.origin = origin;
  if (options.body !== undefined) headers['content-type'] = 'application/json';

  return app.inject({
    method: 'POST',
    url,
    remoteAddress: options.ip ?? freshIp(),
    headers,
    ...(options.body !== undefined ? { payload: JSON.stringify(options.body) } : {}),
    ...(options.refreshToken ? { cookies: { [REFRESH_COOKIE]: options.refreshToken } } : {}),
  });
}

export function get(app: TestApp, url: string, accessToken?: string) {
  return app.inject({
    method: 'GET',
    url,
    remoteAddress: freshIp(),
    ...(accessToken ? { headers: { authorization: `Bearer ${accessToken}` } } : {}),
  });
}

export function refreshCookieOf(response: LightMyRequestResponse): string | undefined {
  return response.cookies.find((cookie) => cookie.name === REFRESH_COOKIE)?.value;
}

export interface Registered {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export async function registerUser(
  app: TestApp,
  email = 'ada@example.com'
): Promise<Registered> {
  const response = await post(app, '/api/v1/auth/register', {
    body: { name: 'Ada Obi', email, password: PASSWORD },
  });
  if (response.statusCode !== 201) throw new Error(`register failed: ${response.body}`);
  const parsed = authSessionResponseSchema.parse(response.json());
  const refreshToken = refreshCookieOf(response);
  if (!refreshToken) throw new Error('register did not set a refresh cookie');
  return {
    accessToken: parsed.data.accessToken,
    refreshToken,
    userId: parsed.data.user.id,
  };
}

export const errorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.array(z.string())).optional(),
    requestId: z.string(),
  }),
});

export function authed(
  app: TestApp,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  accessToken: string,
  body?: unknown
): Promise<LightMyRequestResponse> {
  return app.inject({
    method,
    url,
    remoteAddress: freshIp(),
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { payload: JSON.stringify(body) } : {}),
  });
}

export const validStoreInput = {
  name: 'Roving Books & Study Hub',
  storeType: 'Both',
  description: 'Neighbourhood bookstore stocking Nigerian fiction and exam guides.',
  cityState: 'Lagos, Nigeria',
  address: '18 Allen Avenue, Ikeja, Lagos',
  phone: '+234 802 640 1980',
  whatsapp: '+234 802 640 1980',
  slug: 'roving-books',
} as const;

export const validBookInput = {
  title: 'Things Fall Apart',
  authors: 'Chinua Achebe',
  category: 'Fiction & Literature',
  audience: 'General',
  priceNgn: 4500,
  stock: 12,
} as const;
