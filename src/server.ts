import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';
import { migrate } from './db.js';
import { redis } from './redis.js';
import { registerRoutes } from './routes.js';
import { registerMetrics } from './metrics.js';

export async function buildServer() {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      transport:
        process.env.NODE_ENV === 'production'
          ? undefined
          : { target: 'pino-pretty', options: { colorize: true } },
    },
  });

  await app.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowMs,
    redis,
    nameSpace: 'rate-limit:',
  });

  await registerMetrics(app);
  await registerRoutes(app);

  return app;
}

async function main() {
  await migrate();
  const app = await buildServer();
  await app.listen({ port: config.port, host: '0.0.0.0' });
}

if (process.env.NODE_ENV !== 'test') {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
