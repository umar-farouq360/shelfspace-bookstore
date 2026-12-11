import type { FastifyReply } from 'fastify';
import { env } from '../../config/env.js';
import type { IssuedSession } from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'shelfspace_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export const refreshCookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax',
  path: REFRESH_COOKIE_PATH,
} as const;

export function respondWithSession(reply: FastifyReply, session: IssuedSession) {
  reply.header('Cache-Control', 'no-store');
  reply.setCookie(REFRESH_COOKIE_NAME, session.refreshToken, {
    ...refreshCookieOptions,
    expires: session.refreshTokenExpiresAt,
  });
  return {
    data: {
      user: session.user,
      accessToken: session.accessToken,
      accessTokenExpiresAt: session.accessTokenExpiresAt.toISOString(),
    },
  };
}
