import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from '@fastify/type-provider-zod';
import type { ApiErrorBody, ApiErrorCode, FieldErrors } from '@shelfspace/shared';
import { AppError } from '../lib/errors.js';

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  code: ApiErrorCode,
  message: string,
  fields?: FieldErrors
) {
  const body: ApiErrorBody = {
    error: {
      code,
      message,
      ...(fields ? { fields } : {}),
      requestId: request.id,
    },
  };
  return reply.code(statusCode).send(body);
}

function statusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const { statusCode } = error;
    return typeof statusCode === 'number' ? statusCode : undefined;
  }
  return undefined;
}

export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) =>
    sendError(request, reply, 404, 'NOT_FOUND', 'Route not found')
  );

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return sendError(request, reply, error.statusCode, error.code, error.message, error.fields);
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      const fields: FieldErrors = {};
      for (const issue of error.validation) {
        const key = issue.instancePath.replace(/^\//, '').replaceAll('/', '.') || '_';
        (fields[key] ??= []).push(issue.message ?? 'Invalid value');
      }
      return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Request validation failed', fields);
    }

    if (isResponseSerializationError(error)) {
      request.log.error({ err: error }, 'Response failed schema validation');
      return sendError(request, reply, 500, 'INTERNAL_ERROR', 'Something went wrong');
    }

    const statusCode = statusOf(error);
    if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
      // Malformed JSON, oversized bodies, unsupported content types, etc.
      const code: ApiErrorCode = statusCode === 429 ? 'RATE_LIMITED' : 'VALIDATION_ERROR';
      return sendError(request, reply, statusCode, code, 'The request could not be processed');
    }

    request.log.error({ err: error }, 'Unhandled error');
    return sendError(request, reply, 500, 'INTERNAL_ERROR', 'Something went wrong');
  });
}
