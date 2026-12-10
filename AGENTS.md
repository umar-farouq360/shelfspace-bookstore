# Repository Guidelines

## Project Structure & Module Organization

This is a pnpm monorepo. The existing React/Vite app lives in `apps/web/src/`; reusable UI is in `components/ui/`, feature screens in `components/auth/`, `workspace/`, and `storefront/`, and app types/data/helpers in `types/`, `data/`, and `utils/`. The Fastify API is in `apps/api/src/`, Drizzle schema and migrations are owned by that package, and cross-package contracts belong in `packages/shared/`. Product reference files belong in `docs/`, not the web app's public assets.

## Build, Test, and Development Commands

- `pnpm dev` starts the Vite frontend on port 3000 and Fastify API on port 3001.
- `pnpm build` builds both workspace applications.
- `pnpm typecheck` runs TypeScript checks for frontend and API.
- `pnpm test` runs API tests with Vitest.
- `pnpm db:up` / `pnpm db:down` manage local PostgreSQL through Docker Compose.
- `pnpm db:generate` / `pnpm db:migrate` manage Drizzle migrations.

Install dependencies with `pnpm install`. Use pnpm for all workspace dependency changes and keep `pnpm-lock.yaml` in sync. Do not add dependencies at the repository root unless they are shared tooling.

## Coding Style & Naming Conventions

Use strict TypeScript in backend code and React functional components in the frontend. Follow the surrounding code’s two-space indentation and semicolon conventions. Name React components and screens in PascalCase (for example, `BookFormScreen.tsx`); use descriptive camelCase for functions and utility files. Keep shared API schemas/types in `packages/shared/` and avoid importing server-only code into the browser package.

## Testing Guidelines

Add focused Vitest tests for API validation, business rules, and tenant boundaries as feature modules are implemented. Keep tests with the relevant API modules and use the local Docker PostgreSQL service for database integration tests.

## Commit & Pull Request Guidelines

The available Git history contains only the initial commit, so no repository-specific commit convention is established. Use a concise imperative subject, such as `Add inventory status filter`. Pull requests should summarize the user-visible change, note validation performed, and include screenshots for visual changes. Link related issues when applicable.

## Security & Configuration

Copy `.env.example` to `.env` for local development. Never commit local credentials, JWT signing secrets, or Cloudflare R2 credentials; keep example configuration limited to safe development values and placeholders.
