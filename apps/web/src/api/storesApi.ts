import {
  storeMembershipListResponseSchema,
  storeMembershipResponseSchema,
  type CreateStoreInput,
  type Store,
  type UpdateStoreRequest,
} from '@shelfspace/shared';
import type { StoreProfile } from '../types/bookstore';
import { getInitials } from '../utils/formatters';
import { apiRequest } from './client';

export function toStoreProfile(store: Store): StoreProfile {
  return {
    id: store.id,
    name: store.name,
    initials: getInitials(store.name),
    storeType: store.storeType,
    description: store.description,
    cityState: store.cityState,
    address: store.address ?? undefined,
    phone: store.phone,
    whatsapp: store.whatsapp,
    openingHours: store.openingHours,
    slug: store.slug,
    accentTheme: store.accentTheme,
    published: store.published,
    lowStockThreshold: store.lowStockThreshold,
    storeNotice: store.storeNotice ?? undefined,
    isDemo: store.isDemo,
  };
}

/** The stores the signed-in user belongs to. The server is the only source of this list. */
export async function listStores(): Promise<StoreProfile[]> {
  const response = await apiRequest('/stores', { schema: storeMembershipListResponseSchema });
  return response.data.map((membership) => toStoreProfile(membership.store));
}

export async function createStore(input: CreateStoreInput): Promise<StoreProfile> {
  const response = await apiRequest('/stores', {
    method: 'POST',
    body: input,
    schema: storeMembershipResponseSchema,
  });
  return toStoreProfile(response.data.store);
}

export async function updateStore(
  storeId: string,
  changes: UpdateStoreRequest
): Promise<StoreProfile> {
  const response = await apiRequest(`/stores/${storeId}`, {
    method: 'PATCH',
    body: changes,
    schema: storeMembershipResponseSchema,
  });
  return toStoreProfile(response.data.store);
}

export function profileToUpdate(profile: StoreProfile): UpdateStoreRequest {
  return {
    name: profile.name,
    storeType: profile.storeType,
    description: profile.description,
    cityState: profile.cityState,
    address: profile.address ?? '',
    phone: profile.phone,
    whatsapp: profile.whatsapp,
    openingHours: profile.openingHours,
    slug: profile.slug,
    accentTheme: profile.accentTheme,
    published: profile.published,
    lowStockThreshold: profile.lowStockThreshold,
    storeNotice: profile.storeNotice ?? '',
  };
}
