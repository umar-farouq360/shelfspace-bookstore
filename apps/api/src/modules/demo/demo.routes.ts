import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod';
import { authSessionResponseSchema } from '@shelfspace/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { requireTrustedOrigin } from '../auth/auth.guards.js';
import { respondWithSession } from '../auth/auth.session-response.js';
import { createDemoSession } from './demo.service.js';

export const demoRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/demo',
    {
      config: {
        rateLimit: {
          max: env.DEMO_RATE_LIMIT_MAX,
          timeWindow: env.DEMO_RATE_LIMIT_WINDOW_SECONDS * 1000,
        },
      },
      onRequest: requireTrustedOrigin,
      schema: { response: { 201: authSessionResponseSchema } },
    },
    async (_request, reply) => {
      if (!env.DEMO_ENABLED) throw new AppError(404, 'NOT_FOUND', 'Route not found');
      const session = await createDemoSession();
      reply.code(201);
      return respondWithSession(reply, session);
    }
  );
};
