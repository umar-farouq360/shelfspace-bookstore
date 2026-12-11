import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod';
import {
  archiveBookResponseSchema,
  bookListQuerySchema,
  bookListResponseSchema,
  bookParamsSchema,
  bookResponseSchema,
  createBookRequestSchema,
  storeBooksParamsSchema,
  updateBookRequestSchema,
} from '@shelfspace/shared';
import { AppError } from '../../lib/errors.js';
import { authenticate } from '../auth/auth.guards.js';
import { requireStoreOwner } from '../stores/store.guards.js';
import { archiveBook, createBook, findBook, listBooks, updateBook } from './book.service.js';

const notFound = () => new AppError(404, 'NOT_FOUND', 'Book not found');

/** Registered under /api/v1/stores/:storeId/books. Every route is owner-only for that store. */
export const bookRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', authenticate);
  app.addHook('preHandler', requireStoreOwner);
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.get(
    '/',
    {
      schema: {
        params: storeBooksParamsSchema,
        querystring: bookListQuerySchema,
        response: { 200: bookListResponseSchema },
      },
    },
    async (request) => {
      if (!request.storeAccess) throw notFound();
      const { books, total } = await listBooks(request.storeAccess.store, request.query);
      return {
        data: books,
        meta: { total, limit: request.query.limit, offset: request.query.offset },
      };
    }
  );

  app.post(
    '/',
    {
      schema: {
        params: storeBooksParamsSchema,
        body: createBookRequestSchema,
        response: { 201: bookResponseSchema },
      },
    },
    async (request, reply) => {
      if (!request.storeAccess) throw notFound();
      const book = await createBook(request.storeAccess.store, request.body);
      reply.code(201);
      return { data: book };
    }
  );

  app.get(
    '/:bookId',
    { schema: { params: bookParamsSchema, response: { 200: bookResponseSchema } } },
    async (request) => {
      const book = await findBook(request.params.storeId, request.params.bookId);
      if (!book) throw notFound();
      return { data: book };
    }
  );

  app.patch(
    '/:bookId',
    {
      schema: {
        params: bookParamsSchema,
        body: updateBookRequestSchema,
        response: { 200: bookResponseSchema },
      },
    },
    async (request) => ({
      data: await updateBook(request.params.storeId, request.params.bookId, request.body),
    })
  );

  app.delete(
    '/:bookId',
    { schema: { params: bookParamsSchema, response: { 200: archiveBookResponseSchema } } },
    async (request) => {
      await archiveBook(request.params.storeId, request.params.bookId);
      return { data: { id: request.params.bookId, archived: true as const } };
    }
  );
};
