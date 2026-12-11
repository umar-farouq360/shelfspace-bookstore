import type { CreateStoreRequest } from '@shelfspace/shared';

/**
 * The sample bookstore every demo sandbox starts from. When books, inventory and enquiries move
 * into the database, their sample rows are cloned from here as well.
 * `published` is false and enforced by a database check: sandbox stores are never public.
 */
export const DEMO_STORE_TEMPLATE: Omit<CreateStoreRequest, 'slug' | 'published'> = {
  name: 'Northstar Books & Learning',
  storeType: 'Both',
  description:
    'Independent Abuja bookshop curating contemporary African literature, business books, WAEC/JAMB study guides, and university textbooks.',
  cityState: 'Abuja, FCT',
  address: 'Suite 14, Aminu Kano Crescent, Wuse II, Abuja',
  phone: '+234 809 412 8830',
  whatsapp: '+234 809 412 8830',
  openingHours: 'Mon – Sat, 8:30 AM – 6:30 PM',
  accentTheme: 'forest',
  lowStockThreshold: 5,
  storeNotice: 'Same-day pickup in Wuse II or dispatch riders across Abuja & nationwide waybill.',
};
