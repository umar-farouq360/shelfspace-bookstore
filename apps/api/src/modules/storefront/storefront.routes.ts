import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod';
import {
  publicBookListQuerySchema,
  publicBookListResponseSchema,
  publicStoreParamsSchema,
  publicStoreResponseSchema,
} from '@shelfspace/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import {
  findPublishedStore,
  listPublicBooks,
  summariseCatalogue,
  toPublicStore,
} from './storefront.service.js';

// One message for every reason a storefront is unavailable, so a slug reveals nothing.
const storefrontNotFound = () => new AppError(404, 'NOT_FOUND', 'Storefront not found');

/**
 * Registered under /api/v1/public/stores/:slug. No authentication: these routes expose only
 * published books of published stores, and never accept or look at a user session.
 */
export const storefrontRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onSend', async (_request, reply) => {
    // Owners publish, unpublish and restock at any moment; customers must not see stale shelves.
    reply.header('Cache-Control', 'no-store');
  });

  const rateLimit = {
    max: env.PUBLIC_RATE_LIMIT_MAX,
    timeWindow: env.PUBLIC_RATE_LIMIT_WINDOW_SECONDS * 1000,
  };

  app.get(
    '/',
    {
      config: { rateLimit },
      schema: { params: publicStoreParamsSchema, response: { 200: publicStoreResponseSchema } },
    },
    async (request) => {
      const store = await findPublishedStore(request.params.slug);
      if (!store) throw storefrontNotFound();
      const summary = await summariseCatalogue(store.id);
      return { data: { store: toPublicStore(store), ...summary } };
    }
  );

  app.get(
    '/books',
    {
      config: { rateLimit },
      schema: {
        params: publicStoreParamsSchema,
        querystring: publicBookListQuerySchema,
        response: { 200: publicBookListResponseSchema },
      },
    },
    async (request) => {
      const store = await findPublishedStore(request.params.slug);
      if (!store) throw storefrontNotFound();
      const { books, total } = await listPublicBooks(store.id, request.query);
      return {
        data: books,
        meta: { total, limit: request.query.limit, offset: request.query.offset },
      };
    }
  );
};
