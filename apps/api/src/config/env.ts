import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

config({
  path: [
    fileURLToPath(new URL('../../.env', import.meta.url)),
    fileURLToPath(new URL('../../../../.env', import.meta.url)),
  ],
});

const SECRET_PLACEHOLDER = 'replace-with-a-long-random-secret-at-least-32-chars';

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z.string().min(1),

    // Exact browser origin of the web app. Cookie-backed auth endpoints reject any other Origin.
    APP_ORIGIN: z.url().default('http://localhost:3000'),
    // Set true when running behind a reverse proxy (Railway) so rate limits see the client IP.
    TRUST_PROXY: z.stringbool().default(false),

    JWT_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ISSUER: z.string().min(1).default('shelfspace-api'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    // Defaults to true in production. Chrome/Firefox accept Secure cookies on http://localhost,
    // Safari does not, so local development defaults to false.
    COOKIE_SECURE: z.stringbool().optional(),

    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),

    // Public storefront reads. Generous, because a campus or office can share one IP address.
    PUBLIC_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
    PUBLIC_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),

    // "Open demo" creates a private, temporary sandbox per visitor.
    DEMO_ENABLED: z.stringbool().default(true),
    DEMO_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    // Hard cap on simultaneously live sandboxes, so the endpoint cannot fill the database.
    DEMO_MAX_ACTIVE: z.coerce.number().int().min(1).default(200),
    DEMO_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
    DEMO_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(3600),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production' && value.JWT_ACCESS_SECRET === SECRET_PLACEHOLDER) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must not use the example placeholder in production',
      });
    }
  })
  .transform((value) => ({
    ...value,
    COOKIE_SECURE: value.COOKIE_SECURE ?? value.NODE_ENV === 'production',
  }));

export type Env = z.infer<typeof environmentSchema>;

export const env: Env = environmentSchema.parse(process.env);
