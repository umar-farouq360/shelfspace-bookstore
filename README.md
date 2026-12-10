# Shelfspace Bookstore

Shelfspace is a bookstore storefront and operations workspace for independent bookstores. The repository is a pnpm workspace with a React/Vite frontend, a Fastify API, and shared TypeScript contracts.

## Requirements

- Node.js 22 or newer
- pnpm 10
- Docker with Docker Compose

## Local development

```sh
pnpm install
cp .env.example .env
pnpm db:up
pnpm dev
```

The frontend runs at `http://localhost:3000`; the API runs at `http://localhost:3001`. Vite proxies `/api` requests to Fastify. Check `/api/health` for API liveness and `/api/ready` for API/database readiness.

The local PostgreSQL service uses the development credentials in `.env.example`. Do not reuse them in production. `pnpm db:down` stops the container while preserving its data volume.

## Workspace

- `apps/web` — Existing React/Vite storefront and workspace UI.
- `apps/api` — Fastify service, Drizzle configuration, and PostgreSQL access.
- `packages/shared` — Shared request schemas and types as API modules are added.
- `docs` — Product reference material; not served as public app assets.

## Commands

- `pnpm dev` — Run frontend and API in parallel.
- `pnpm build` — Build both workspace applications.
- `pnpm typecheck` — Typecheck frontend and API.
- `pnpm test` — Run API Vitest tests.
- `pnpm db:up` / `pnpm db:down` — Start or stop local PostgreSQL.
- `pnpm db:generate` / `pnpm db:migrate` — Generate and apply Drizzle migrations.
- `pnpm db:seed` — Check the local database connection; feature seed data is added with its modules.

Keep secrets in an untracked `.env` file. `.env.example` contains safe local defaults and placeholders only.
