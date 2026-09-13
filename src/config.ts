export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://taskapi:taskapi@localhost:5432/taskapi',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 100),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS ?? 10),
  logLevel: process.env.LOG_LEVEL ?? 'info',
};
