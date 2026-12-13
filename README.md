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

## Demo workspace

The sign-in screen has an **Open demo workspace** button (`POST /api/v1/auth/demo`). Each click creates a private sandbox: a throwaway demo user plus its own copy of the sample store, which the visitor owns and can edit freely like any real owner. Nothing is shared between visitors, so there is no shared mutable workspace to deface or leak.

- Sandboxes are deleted on sign-out and expire after `DEMO_TTL_HOURS`. Expired ones are purged when a new demo is requested, hourly by the server, or on demand with `pnpm --filter @shelfspace/api demo:purge`.
- Demo users have no usable password and cannot use the normal login.
- Sandbox stores are never public (enforced by a database check), cannot change their slug, and demo users cannot create more stores.
- Abuse limits: per-IP rate limit (`DEMO_RATE_LIMIT_*`) and a global cap on live sandboxes (`DEMO_MAX_ACTIVE`).
- The sample store is defined in `apps/api/src/modules/demo/demo.template.ts`. Extend it as books, inventory and enquiries move into the database.

## Books

`/api/v1/stores/:storeId/books` (owner-only; non-members get `404`):

- `GET /` lists a store's books. Query: `q` (title, author or ISBN), `category`, `audience`, `visibility`, `stockStatus` (`in_stock|low_stock|out_of_stock`, relative to the store's low-stock threshold), `sort` (`recent|title|price_asc|price_desc|stock_asc`), `limit` (max 500) and `offset`. The response includes `meta.total`.
- `POST /` creates a book. `stock` is the opening quantity; a SKU is generated when none is given and must be unique among a store's live books (`409 SKU_TAKEN`).
- `PATCH /:bookId` edits a book. Sending `stock` is rejected: stock changes go through inventory adjustments. An empty string clears an optional text field and `null` clears an optional choice.
- `DELETE /:bookId` archives the book (it disappears from lists but stays in the database).
- Stores are capped at 2,000 live books, demo sandboxes at 100 (`409 LIMIT_REACHED`).
- `POST /import` creates up to 500 books in one all-or-nothing transaction. Rows are validated with the same schema as single creation; problems come back as `fields` keyed `books.<row>.<field>` (zero-based position). It also rejects duplicate SKUs within the file, SKUs already used by a live book, and imports that would pass the catalogue cap. Rows are listed in file order afterwards.
- Covers are colour presets. Uploaded cover images arrive with the uploads phase.

The web app loads a real store's catalogue from the API and keeps the sample storefront and demo sandboxes on in-memory mock data.

The web app parses CSV in the browser (`apps/web/src/utils/bookCsv.ts`: quoted fields, BOM, CRLF, loose headers) and validates each row with the shared schema before anything is sent. Nothing is guessed: a missing price or author is reported against its spreadsheet row (the header is row 1). Required columns are Title, Authors, Category, Audience, PriceNGN and Stock; ISBN, Publisher, Visibility and SKU are optional.

## Public storefront

`/api/v1/public/stores/:slug` needs no sign-in and never reads a session. A store that does not exist, is unpublished, or is a demo sandbox answers the same `404 NOT_FOUND`, so a slug reveals nothing. Slugs match case-insensitively. Responses are `Cache-Control: no-store` so unpublishing and restocking show up at once, and each client IP is limited by `PUBLIC_RATE_LIMIT_MAX` per `PUBLIC_RATE_LIMIT_WINDOW_SECONDS` (default 300 per minute, because a campus can share one address).

- `GET /` returns the public profile, the categories that have at least one published book (`name`, `audience`, `count`), and `bookCount`. A mixed category is listed under the audience most of its books share. No owner-only fields (`isDemo`, `published`, timestamps) are included.
- `GET /books` lists published, live books only; drafts and archived books are never returned, not even to the signed-in owner (owner preview uses the authenticated books API). Query: `q` (title, author, ISBN or subject), `category`, `audience`, `minPriceNgn` and `maxPriceNgn` (inclusive), `inStock`, `featured`, `sort` (`relevance|newest|price_asc|price_desc`; relevance is featured first, then in stock, then newest), `limit` (default 48, max 100) and `offset`. The response includes `meta.total`. Books carry no SKU, store ID, draft state or edit timestamp.
- `createPublicEnquiryRequestSchema` in `packages/shared` fixes the contract for `POST /enquiries` (optional name and number, a message of up to 1,000 characters, up to 10 requested book IDs). The route and its table arrive with the enquiries phase.
