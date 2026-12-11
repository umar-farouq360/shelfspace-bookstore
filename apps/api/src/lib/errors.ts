import type { ApiErrorCode, FieldErrors } from '@shelfspace/shared';

/** An error that is safe to show to API clients: status, stable code and message. */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly fields: FieldErrors | undefined;

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    fields?: FieldErrors
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}

export const unauthorized = (message = 'Authentication required'): AppError =>
  new AppError(401, 'UNAUTHORIZED', message);
