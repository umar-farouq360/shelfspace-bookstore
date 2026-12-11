import type { FieldErrors } from '@shelfspace/shared';
import { ApiError } from '../api/client';

export interface FormIssue {
  path: ReadonlyArray<PropertyKey>;
  message: string;
}

/** Collapses validation issues into the first message per field name. */
export function firstMessagePerField(issues: ReadonlyArray<FormIssue>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '_');
    result[key] ??= issue.message;
  }
  return result;
}

export function fieldMessages(fields: FieldErrors | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, messages] of Object.entries(fields ?? {})) {
    const first = messages[0];
    if (first) result[key] = first;
  }
  return result;
}

export function describeError(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}
