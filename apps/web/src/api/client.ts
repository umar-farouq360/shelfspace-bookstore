import {
  API_PREFIX,
  apiErrorSchema,
  authSessionResponseSchema,
  type ApiErrorCode,
  type AuthSession,
  type FieldErrors,
} from '@shelfspace/shared';

export type ClientErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'UNEXPECTED_RESPONSE';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly fields: FieldErrors | undefined;
  readonly requestId: string | undefined;

  constructor(
    status: number,
    code: ClientErrorCode,
    message: string,
    fields?: FieldErrors,
    requestId?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.requestId = requestId;
  }
}

interface Parser<T> {
  parse(input: unknown): T;
}

interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  schema: Parser<T>;
  /** Attach the in-memory access token and retry once after a silent refresh. Default: true. */
  authenticated?: boolean;
}

// The access token lives only in this module's memory. It is never written to localStorage,
// sessionStorage, or a cookie; the refresh token is an HttpOnly cookie the page cannot read.
let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Called when a signed-in session can no longer be refreshed (expired, revoked, logged out elsewhere). */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

async function send<T>(path: string, options: RequestOptions<T>, token: string | null): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'same-origin',
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach Shelfspace. Check your connection.');
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(payload);
    if (parsed.success) {
      const { code, message, fields, requestId } = parsed.data.error;
      throw new ApiError(response.status, code, message, fields, requestId);
    }
    throw new ApiError(response.status, 'UNEXPECTED_RESPONSE', 'Something went wrong. Try again.');
  }

  try {
    return options.schema.parse(payload);
  } catch {
    throw new ApiError(response.status, 'UNEXPECTED_RESPONSE', 'Received an unexpected response.');
  }
}

let refreshInFlight: Promise<AuthSession | null> | null = null;

/**
 * Exchanges the refresh cookie for a new access token. Concurrent callers share one request:
 * refresh tokens are single-use, so two parallel calls would look like token replay to the server.
 * Resolves null when there is no valid session; rejects only on network or server failures.
 */
export function refreshSession(): Promise<AuthSession | null> {
  refreshInFlight ??= send(
    '/auth/refresh',
    { method: 'POST', schema: authSessionResponseSchema },
    null
  )
    .then((response) => {
      accessToken = response.data.accessToken;
      return response.data;
    })
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        accessToken = null;
        return null;
      }
      throw error;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  if (options.authenticated === false) return send(path, options, null);

  try {
    return await send(path, options, accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }

  const session = await refreshSession();
  if (!session) {
    onSessionExpired?.();
    throw new ApiError(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.');
  }
  return send(path, options, session.accessToken);
}
