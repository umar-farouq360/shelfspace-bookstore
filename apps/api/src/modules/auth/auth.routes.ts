import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod';
import {
  authSessionResponseSchema,
  currentUserResponseSchema,
  loginRequestSchema,
  logoutResponseSchema,
  registerRequestSchema,
} from '@shelfspace/shared';
import { env } from '../../config/env.js';
import { unauthorized } from '../../lib/errors.js';
import { authenticate, requireTrustedOrigin } from './auth.guards.js';
import {
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
  respondWithSession,
} from './auth.session-response.js';
import {
  loginUser,
  registerUser,
  revokeSessionByRefreshToken,
  rotateRefreshToken,
} from './auth.service.js';

function rateLimit(multiplier = 1) {
  return {
    max: env.AUTH_RATE_LIMIT_MAX * multiplier,
    timeWindow: env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000,
  };
}

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/register',
    {
      config: { rateLimit: rateLimit() },
      onRequest: requireTrustedOrigin,
      schema: { body: registerRequestSchema, response: { 201: authSessionResponseSchema } },
    },
    async (request, reply) => {
      const session = await registerUser(request.body);
      reply.code(201);
      return respondWithSession(reply, session);
    }
  );

  app.post(
    '/login',
    {
      config: { rateLimit: rateLimit() },
      onRequest: requireTrustedOrigin,
      schema: { body: loginRequestSchema, response: { 200: authSessionResponseSchema } },
    },
    async (request, reply) => {
      const session = await loginUser(request.body);
      return respondWithSession(reply, session);
    }
  );

  app.post(
    '/refresh',
    {
      config: { rateLimit: rateLimit(3) },
      onRequest: requireTrustedOrigin,
      schema: { response: { 200: authSessionResponseSchema } },
    },
    async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE_NAME];
      if (!token) throw unauthorized('Session expired. Please sign in again.');
      try {
        const session = await rotateRefreshToken(token);
        return respondWithSession(reply, session);
      } catch (error) {
        reply.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
        throw error;
      }
    }
  );

  app.post(
    '/logout',
    {
      onRequest: requireTrustedOrigin,
      schema: { response: { 200: logoutResponseSchema } },
    },
    async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE_NAME];
      if (token) await revokeSessionByRefreshToken(token);
      reply.header('Cache-Control', 'no-store');
      reply.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
      return { data: { loggedOut: true as const } };
    }
  );

  app.get(
    '/me',
    {
      onRequest: authenticate,
      schema: { response: { 200: currentUserResponseSchema } },
    },
    async (request, reply) => {
      reply.header('Cache-Control', 'no-store');
      if (!request.auth) throw unauthorized();
      return { data: { user: request.auth.user } };
    }
  );
};
