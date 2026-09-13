# task-api-hardened

A small task-list REST API used as a vehicle for production-grade API hardening: Redis-backed rate limiting, Redis response caching with write-through invalidation, and structured (pino) logging on top of Fastify + Postgres.

The CRUD surface is intentionally tiny — the point of this project is the hardening around it, not the domain.

## Stack

- Node 22 + TypeScript (strict) + Fastify
- PostgreSQL (task storage)
- Redis (rate-limit counters + `GET /tasks` response cache)
- `@fastify/rate-limit` (Redis-backed, so limits hold across multiple instances)
- pino structured logging

## Run locally

```bash
cp .env.example .env
docker compose up --build
```

API is available at `http://localhost:3000`.

```bash
# create a task
curl -X POST localhost:3000/tasks -H 'content-type: application/json' -d '{"title":"ship it"}'

# list tasks (first call is a cache miss, second is a hit — check the x-cache header)
curl -i localhost:3000/tasks

# update a task
curl -X PATCH localhost:3000/tasks/1 -H 'content-type: application/json' -d '{"done":true}'

# delete a task
curl -X DELETE localhost:3000/tasks/1
```

## Design notes

- **Rate limiting**: `@fastify/rate-limit` is configured with a Redis store (`RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_MS`, default 100/min per IP). Using Redis instead of the in-memory default means the limit is shared correctly if the API ever runs as more than one instance behind a load balancer.
- **Caching**: `GET /tasks` is cached in Redis for `CACHE_TTL_SECONDS` (default 10s) and returns an `x-cache: hit|miss` header so the behavior is observable. Any write (`POST`/`PATCH`/`DELETE`) invalidates the cache immediately rather than waiting out the TTL, so reads are never stale after a write from the same API.
- **Structured logging**: Fastify's built-in pino logger emits one JSON line per request (method, path, status, response time) in production; `pino-pretty` is used in development for readability.
- **Metrics**: `GET /metrics` exposes Prometheus-format metrics (default Node.js process metrics plus an `http_request_duration_seconds` histogram labeled by method/route/status) — scraped by the separate `observability-stack` project.

## Tests

```bash
npm install
docker compose up -d postgres redis
npm run build && npm start &
SMOKE_BASE_URL=http://localhost:3000 npm test
```

The smoke test exercises the full CRUD flow and asserts the cache actually hits on a repeat `GET` and is invalidated after a write.

## Deploying

Target: Fly.io (a `fly.toml` is included). This was scaffolded and tested locally via Docker Compose; deploying it live requires a Fly.io account and `flyctl auth login`, which wasn't available in this automated session — do this manually:

```bash
flyctl launch --no-deploy   # reuses fly.toml, creates the app on your account
flyctl secrets set DATABASE_URL=... REDIS_URL=...
flyctl deploy
```

Provision a managed Postgres and Redis (Fly Postgres + Upstash Redis, or any hosted equivalent) and set their connection strings as secrets before deploying.

## What this project intentionally does not do

- No auth/authorization — every request can read and write every task (add an auth microservice in front of it, which is project #7 of this sprint, if that's ever needed).
- No pagination on `GET /tasks` — fine at small scale, would need a `LIMIT`/cursor for a real dataset.
- No distributed tracing — structured logs only, no OpenTelemetry (that's covered by the separate observability project).
