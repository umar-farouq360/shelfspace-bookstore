import { buildApp } from './app.js';
import { env } from './config/env.js';
import { purgeExpiredDemos } from './modules/demo/demo.purge.js';

const app = buildApp();

// Sandboxes are also purged whenever a new one is requested; this sweep covers quiet periods.
const purgeTimer = setInterval(
  () => {
    purgeExpiredDemos().catch((error: unknown) => {
      app.log.error({ err: error }, 'Demo sandbox purge failed');
    });
  },
  60 * 60 * 1000
);
purgeTimer.unref();

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}
