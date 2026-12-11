import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { env } from '../../config/env.js';

const ACCESS_TOKEN_AUDIENCE = 'shelfspace-web';
const signingKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

const accessClaimsSchema = z.object({ sub: z.uuid(), sid: z.uuid() });
export type AccessClaims = { userId: string; sessionId: string };

export async function signAccessToken(
  claims: AccessClaims
): Promise<{ token: string; expiresAt: Date }> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAtSeconds = issuedAt + env.ACCESS_TOKEN_TTL_SECONDS;
  const token = await new SignJWT({ sid: claims.sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(ACCESS_TOKEN_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAtSeconds)
    .sign(signingKey);
  return { token, expiresAt: new Date(expiresAtSeconds * 1000) };
}

/** Returns the claims of a valid, unexpired access token, or null for anything else. */
export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, signingKey, {
      algorithms: ['HS256'],
      issuer: env.JWT_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    const parsed = accessClaimsSchema.safeParse(payload);
    return parsed.success ? { userId: parsed.data.sub, sessionId: parsed.data.sid } : null;
  } catch {
    return null;
  }
}

/** 256 bits of randomness; opaque to the client and meaningless without the database row. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
