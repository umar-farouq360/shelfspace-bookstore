import type { FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { AppError, unauthorized } from '../../lib/errors.js';
import { findActiveAuthContext, type AuthContext } from './auth.service.js';
import { verifyAccessToken } from './auth.tokens.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

const ALLOWED_ORIGIN = new URL(env.APP_ORIGIN).origin;

/**
 * CSRF defence for cookie-backed endpoints (SameSite=Lax is the first layer, this is the second).
 * Browsers always send Origin on POST, so a missing or different Origin is rejected.
 */
export async function requireTrustedOrigin(request: FastifyRequest): Promise<void> {
  if (request.headers.origin !== ALLOWED_ORIGIN) {
    throw new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not allowed');
  }
}

/** Requires a valid Bearer access token whose session has not been revoked. */
export async function authenticate(request: FastifyRequest): Promise<void> {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? '');
  const token = match?.[1];
  if (!token) throw unauthorized();

  const claims = await verifyAccessToken(token);
  if (!claims) throw unauthorized();

  const context = await findActiveAuthContext(claims);
  if (!context) throw unauthorized();
  request.auth = context;
}
