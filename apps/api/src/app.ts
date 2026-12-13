import { randomUUID } from 'node:crypto';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from '@fastify/type-provider-zod';
import { API_PREFIX } from '@shelfspace/shared';
import { env } from './config/env.js';
import { pool } from './db/index.js';
import { AppError } from './lib/errors.js';
import { registerErrorHandling } from './plugins/error-handler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { bookRoutes } from './modules/books/book.routes.js';
import { demoRoutes } from './modules/demo/demo.routes.js';
import { storefrontRoutes } from './modules/storefront/storefront.routes.js';
import { storeRoutes } from './modules/stores/store.routes.js';

export function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: 'info',
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
            ],
          },
    genReqId: () => randomUUID(),
    // Never trust a client-supplied request ID.
    requestIdHeader: false,
    trustProxy: env.TRUST_PROXY,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  app.decorateRequest('auth', null);
  app.decorateRequest('storeAccess', null);
  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  app.register(cookie);
  app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) =>
      new AppError(
        429,
        'RATE_LIMITED',
        `Too many attempts. Try again in ${Math.ceil(context.ttl / 1000)} seconds.`
      ),
  });

  app.get('/api/health', async () => ({ status: 'ok' as const }));

  app.get('/api/ready', async (_request, reply) => {
    try {
      await pool.query('select 1');
      return { status: 'ready' as const };
    } catch (error) {
      app.log.error({ err: error }, 'Database readiness check failed');
      return reply.code(503).send({ status: 'unavailable' as const });
    }
  });

  app.register(authRoutes, { prefix: `${API_PREFIX}/auth` });
  app.register(demoRoutes, { prefix: `${API_PREFIX}/auth` });
  app.register(storeRoutes, { prefix: `${API_PREFIX}/stores` });
  app.register(bookRoutes, { prefix: `${API_PREFIX}/stores/:storeId/books` });
  app.register(storefrontRoutes, { prefix: `${API_PREFIX}/public/stores/:slug` });

  app.addHook('onClose', async () => {
    await pool.end();
  });

  return app;
}
