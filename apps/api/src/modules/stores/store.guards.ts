import type { FastifyRequest } from 'fastify';
import type { Store, StoreMembership } from '@shelfspace/shared';
import { AppError, unauthorized } from '../../lib/errors.js';
import { findMembership } from './store.service.js';

export interface StoreAccess {
  store: Store;
  role: StoreMembership['role'];
}

declare module 'fastify' {
  interface FastifyRequest {
    storeAccess: StoreAccess | null;
  }
}

/**
 * preHandler for every route under /stores/:storeId. Requires an authenticated user who owns the
 * store, and exposes it as `request.storeAccess`. A store the user does not belong to is reported
 * as 404, exactly like a store that does not exist.
 */
export async function requireStoreOwner(request: FastifyRequest): Promise<void> {
  if (!request.auth) throw unauthorized();

  const params = request.params;
  const storeId =
    typeof params === 'object' && params !== null && 'storeId' in params
      ? params.storeId
      : undefined;
  if (typeof storeId !== 'string') throw new AppError(404, 'NOT_FOUND', 'Store not found');

  const membership = await findMembership(request.auth.user.id, storeId);
  if (!membership || membership.role !== 'owner') {
    throw new AppError(404, 'NOT_FOUND', 'Store not found');
  }
  request.storeAccess = membership;
}
