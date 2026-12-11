import {
  authSessionResponseSchema,
  logoutResponseSchema,
  type AuthSession,
  type LoginRequest,
  type RegisterRequest,
} from '@shelfspace/shared';
import { apiRequest, refreshSession, setAccessToken } from '../api/client';

export async function registerAccount(input: RegisterRequest): Promise<AuthSession> {
  const response = await apiRequest('/auth/register', {
    method: 'POST',
    body: input,
    schema: authSessionResponseSchema,
    authenticated: false,
  });
  setAccessToken(response.data.accessToken);
  return response.data;
}

export async function signIn(input: LoginRequest): Promise<AuthSession> {
  const response = await apiRequest('/auth/login', {
    method: 'POST',
    body: input,
    schema: authSessionResponseSchema,
    authenticated: false,
  });
  setAccessToken(response.data.accessToken);
  return response.data;
}

/** Opens a private, temporary sandbox with sample data. Writable, never shared, auto-deleted. */
export async function startDemo(): Promise<AuthSession> {
  const response = await apiRequest('/auth/demo', {
    method: 'POST',
    schema: authSessionResponseSchema,
    authenticated: false,
  });
  setAccessToken(response.data.accessToken);
  return response.data;
}

/** Restores a session on page load from the HttpOnly refresh cookie. Null means signed out. */
export function restoreSession(): Promise<AuthSession | null> {
  return refreshSession();
}

/** Always clears the in-memory token, even if the server cannot be reached. */
export async function signOut(): Promise<void> {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
      schema: logoutResponseSchema,
      authenticated: false,
    });
  } finally {
    setAccessToken(null);
  }
}
