import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod';
import {
  createStoreRequestSchema,
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
  storeParamsSchema,
  updateStoreRequestSchema,
} from '@shelfspace/shared';
import { env } from '../../config/env.js';
import { AppError, unauthorized } from '../../lib/errors.js';
import { authenticate } from '../auth/auth.guards.js';
import { requireStoreOwner } from './store.guards.js';
import { createStore, listMemberships, updateStore } from './store.service.js';

export const storeRoutes: FastifyPluginAsyncZod = async (app) => {
  // Every store route needs a signed-in user.
  app.addHook('onRequest', authenticate);
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.get(
    '/',
    { schema: { response: { 200: storeMembershipListResponseSchema } } },
    async (request) => {
      if (!request.auth) throw unauthorized();
      return { data: await listMemberships(request.auth.user.id) };
    }
  );

  app.post(
    '/',
    {
      config: {
        rateLimit: {
          max: env.AUTH_RATE_LIMIT_MAX,
          timeWindow: env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000,
        },
      },
      schema: {
        body: createStoreRequestSchema,
        response: { 201: storeMembershipResponseSchema },
      },
    },
    async (request, reply) => {
      if (!request.auth) throw unauthorized();
      if (request.auth.user.isDemo) {
        throw new AppError(403, 'FORBIDDEN', 'The demo workspace cannot create more stores');
      }
      const membership = await createStore(request.auth.user.id, request.body);
      reply.code(201);
      return { data: membership };
    }
  );

  app.get(
    '/:storeId',
    {
      preHandler: requireStoreOwner,
      schema: { params: storeParamsSchema, response: { 200: storeMembershipResponseSchema } },
    },
    async (request) => {
      if (!request.storeAccess) throw new AppError(404, 'NOT_FOUND', 'Store not found');
      return { data: request.storeAccess };
    }
  );

  app.patch(
    '/:storeId',
    {
      preHandler: requireStoreOwner,
      schema: {
        params: storeParamsSchema,
        body: updateStoreRequestSchema,
        response: { 200: storeMembershipResponseSchema },
      },
    },
    async (request) => {
      if (!request.storeAccess) throw new AppError(404, 'NOT_FOUND', 'Store not found');
      // Sandbox stores stay private and keep their address; everything else can be edited freely.
      if (
        request.auth?.user.isDemo &&
        (request.body.published === true ||
          (request.body.slug !== undefined && request.body.slug !== request.storeAccess.store.slug))
      ) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'The demo store cannot be published or change its web address'
        );
      }
      const store = await updateStore(request.storeAccess.store.id, request.body);
      return { data: { store, role: request.storeAccess.role } };
    }
  );
};
