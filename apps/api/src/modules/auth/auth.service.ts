import { and, eq, gt, isNull } from 'drizzle-orm';
import type { AuthUser } from '@shelfspace/shared';
import { env } from '../../config/env.js';
import { db } from '../../db/index.js';
import { authSessions, refreshTokens, users, type UserRow } from '../../db/schema/index.js';
import { isUniqueViolation } from '../../lib/db-errors.js';
import { AppError, unauthorized } from '../../lib/errors.js';
import { deleteDemoUser } from '../demo/demo.purge.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './auth.passwords.js';
import {
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
  type AccessClaims,
} from './auth.tokens.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface IssuedSession {
  user: AuthUser;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface AuthContext {
  user: AuthUser;
  sessionId: string;
}

const INVALID_CREDENTIALS = new AppError(
  401,
  'INVALID_CREDENTIALS',
  'Invalid email or password'
);

export function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    isDemo: row.isDemo,
    demoExpiresAt: row.demoExpiresAt?.toISOString() ?? null,
  };
}

/** A sandbox session can never outlive the sandbox itself. */
function refreshExpiry(user: UserRow): Date {
  const normal = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  return user.isDemo && user.demoExpiresAt && user.demoExpiresAt < normal
    ? user.demoExpiresAt
    : normal;
}

export async function startSession(tx: Transaction, user: UserRow): Promise<IssuedSession> {
  const refreshTokenExpiresAt = refreshExpiry(user);
  const [session] = await tx
    .insert(authSessions)
    .values({ userId: user.id, expiresAt: refreshTokenExpiresAt })
    .returning({ id: authSessions.id });
  if (!session) throw new Error('Failed to create auth session');

  const refreshToken = generateRefreshToken();
  await tx.insert(refreshTokens).values({
    sessionId: session.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiresAt,
  });

  const access = await signAccessToken({ userId: user.id, sessionId: session.id });
  return {
    user: toAuthUser(user),
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken,
    refreshTokenExpiresAt,
  };
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<IssuedSession> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash })
        .returning();
      if (!user) throw new Error('Failed to create user');
      return startSession(tx, user);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Without email verification there is no way to hide this from the person registering.
      // The registration rate limit is what bounds enumeration.
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
    }
    throw error;
  }
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<IssuedSession> {
  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  const valid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await burnPasswordCheck(input.password);
  // Demo sandboxes have no usable password; they can only be entered through the demo endpoint.
  if (!user || !valid || user.isDemo) throw INVALID_CREDENTIALS;
  return db.transaction((tx) => startSession(tx, user));
}

type RotationOutcome =
  | { kind: 'rotated'; session: IssuedSession }
  | { kind: 'rejected' }
  | { kind: 'replayed' };

/**
 * Exchanges a refresh token for a new access token and a new refresh token.
 * Presenting a token that was already exchanged revokes the whole session (token family).
 */
export async function rotateRefreshToken(rawToken: string): Promise<IssuedSession> {
  const tokenHash = hashRefreshToken(rawToken);

  const outcome = await db.transaction(async (tx): Promise<RotationOutcome> => {
    const [row] = await tx
      .select({ token: refreshTokens, session: authSessions, user: users })
      .from(refreshTokens)
      .innerJoin(authSessions, eq(refreshTokens.sessionId, authSessions.id))
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!row || row.session.revokedAt) return { kind: 'rejected' };

    const now = new Date();
    const revokeSession = async (): Promise<void> => {
      await tx
        .update(authSessions)
        .set({ revokedAt: now, revokedReason: 'reuse_detected' })
        .where(and(eq(authSessions.id, row.session.id), isNull(authSessions.revokedAt)));
    };

    if (row.token.usedAt) {
      await revokeSession();
      return { kind: 'replayed' };
    }
    if (row.token.expiresAt <= now || row.session.expiresAt <= now) {
      return { kind: 'rejected' };
    }

    // Atomic claim: if two requests race with the same token, only one update matches.
    const claimed = await tx
      .update(refreshTokens)
      .set({ usedAt: now })
      .where(and(eq(refreshTokens.id, row.token.id), isNull(refreshTokens.usedAt)))
      .returning({ id: refreshTokens.id });
    if (claimed.length === 0) {
      await revokeSession();
      return { kind: 'replayed' };
    }

    const refreshTokenExpiresAt = refreshExpiry(row.user);
    const refreshToken = generateRefreshToken();
    await tx.insert(refreshTokens).values({
      sessionId: row.session.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: refreshTokenExpiresAt,
    });
    // Sliding idle timeout: an active session stays alive, an abandoned one expires.
    await tx
      .update(authSessions)
      .set({ expiresAt: refreshTokenExpiresAt })
      .where(eq(authSessions.id, row.session.id));

    const access = await signAccessToken({ userId: row.user.id, sessionId: row.session.id });
    return {
      kind: 'rotated',
      session: {
        user: toAuthUser(row.user),
        accessToken: access.token,
        accessTokenExpiresAt: access.expiresAt,
        refreshToken,
        refreshTokenExpiresAt,
      },
    };
  });

  // Thrown after the transaction so the revocation above is committed, not rolled back.
  if (outcome.kind !== 'rotated') throw unauthorized('Session expired. Please sign in again.');
  return outcome.session;
}

/** Revokes the session that owns the given refresh token. Unknown tokens are ignored. */
export async function revokeSessionByRefreshToken(rawToken: string): Promise<void> {
  const [row] = await db
    .select({
      sessionId: refreshTokens.sessionId,
      userId: authSessions.userId,
      isDemo: users.isDemo,
    })
    .from(refreshTokens)
    .innerJoin(authSessions, eq(refreshTokens.sessionId, authSessions.id))
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(eq(refreshTokens.tokenHash, hashRefreshToken(rawToken)))
    .limit(1);
  if (!row) return;
  await db
    .update(authSessions)
    .set({ revokedAt: new Date(), revokedReason: 'logout' })
    .where(and(eq(authSessions.id, row.sessionId), isNull(authSessions.revokedAt)));
  // Leaving the demo discards the sandbox right away instead of waiting for it to expire.
  if (row.isDemo) await deleteDemoUser(row.userId);
}

/** Resolves access-token claims to a user, but only while the session is still active. */
export async function findActiveAuthContext(claims: AccessClaims): Promise<AuthContext | null> {
  const [row] = await db
    .select({ user: users })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(
      and(
        eq(authSessions.id, claims.sessionId),
        eq(authSessions.userId, claims.userId),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, new Date())
      )
    )
    .limit(1);
  return row ? { user: toAuthUser(row.user), sessionId: claims.sessionId } : null;
}
