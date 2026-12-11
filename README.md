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
pnpm db:migrate
pnpm dev
```

The frontend runs at `http://localhost:3000`; the API runs at `http://localhost:3001`. Vite proxies `/api` requests to Fastify. Check `/api/health` for API liveness and `/api/ready` for API/database readiness.

The local PostgreSQL service uses the development credentials in `.env.example`. Do not reuse them in production. `pnpm db:down` stops the container while preserving its data volume.

## Workspace

- `apps/web` — Existing React/Vite storefront and workspace UI.
- `apps/api` — Fastify service, Drizzle configuration, and PostgreSQL access.
- `packages/shared` — Shared Zod request/response contracts and inferred types. It compiles to `dist/`; the root scripts build it before everything else.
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

## Authentication

The API exposes `/api/v1/auth/{register,login,refresh,logout,me}`.

- Passwords are hashed with Argon2id.
- Access tokens are short-lived JWTs (15 minutes by default) that the web app keeps in memory only.
- Refresh tokens are opaque, single-use, and rotated on every refresh. Only their SHA-256 hashes are stored. Reusing an already-rotated token revokes the whole session.
- The refresh token travels in an `HttpOnly`, `SameSite=Lax` cookie scoped to `/api/v1/auth`. Cookie-backed endpoints also require the request `Origin` to equal `APP_ORIGIN`.
- Registration and login are rate limited per client IP. Set `TRUST_PROXY=true` behind a reverse proxy.

Tests run against a separate `shelfspace_test` database, created and migrated automatically by `pnpm test` (requires `pnpm db:up`).

## Stores and workspace access

`/api/v1/stores` (all routes require a signed-in user):

- `GET /` lists the stores the caller belongs to. `POST /` creates a store and the caller's owner membership in one transaction; a taken slug returns `409 SLUG_TAKEN`.
- `GET|PATCH /:storeId` read and update a store. Every `/stores/:storeId/...` route must use the `requireStoreOwner` pre-handler, which checks the caller's membership. A store the caller does not belong to returns `404`, the same as one that does not exist.

The web app loads its store list from the API after sign-in. The only value kept in `localStorage` is the last-opened store ID, which is ignored unless it matches one of the user's memberships. Books, enquiries, stock movements and the activity feed are still in-memory placeholders (empty for real stores) until their phases land.
