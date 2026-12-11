import { z } from 'zod';

export const API_PREFIX = '/api/v1';

export const API_ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'INVALID_CREDENTIALS',
  'EMAIL_IN_USE',
  'SLUG_TAKEN',
  'SKU_TAKEN',
  'LIMIT_REACHED',
  'FORBIDDEN_ORIGIN',
  'FORBIDDEN',
  'DEMO_UNAVAILABLE',
  'RATE_LIMITED',
  'NOT_FOUND',
  'INTERNAL_ERROR',
] as const;

export const apiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const fieldErrorsSchema = z.record(z.string(), z.array(z.string()));
export type FieldErrors = z.infer<typeof fieldErrorsSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
    fields: fieldErrorsSchema.optional(),
    requestId: z.string(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

export const metaSchema = z.record(z.string(), z.unknown());

/** Wraps a payload schema in the `{ data, meta? }` success envelope. */
export function successEnvelope<T extends z.ZodType>(data: T) {
  return z.object({ data, meta: metaSchema.optional() });
}
