import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from '@fastify/type-provider-zod';
import { pool } from './db/index.js';

export function buildApp() {
  const app = Fastify({ logger: true }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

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

  app.addHook('onClose', async () => {
    await pool.end();
  });

  return app;
}
