import { z } from 'zod';
import { successEnvelope } from './api.js';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long')
  .pipe(z.email('Enter a valid email address'));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

export const registerRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter your name')
    .max(80, 'Name is too long'),
  email: emailSchema,
  password: newPasswordSchema,
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  // No strength rules at login: they must never reveal anything about stored credentials.
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const authUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  createdAt: z.iso.datetime(),
  isDemo: z.boolean(),
  /** When a demo sandbox is deleted; null for real accounts. */
  demoExpiresAt: z.iso.datetime().nullable(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionSchema = z.object({
  user: authUserSchema,
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
});
export type AuthSession = z.infer<typeof authSessionSchema>;

export const authSessionResponseSchema = successEnvelope(authSessionSchema);
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const currentUserResponseSchema = successEnvelope(
  z.object({ user: authUserSchema })
);
export type CurrentUserResponse = z.infer<typeof currentUserResponseSchema>;

export const logoutResponseSchema = successEnvelope(
  z.object({ loggedOut: z.literal(true) })
);
export type LogoutResponse = z.infer<typeof logoutResponseSchema>;
