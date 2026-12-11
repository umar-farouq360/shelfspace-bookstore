import { z } from 'zod';
import { successEnvelope } from './api.js';

export const STORE_TYPES = ['General', 'Academic/Educational', 'Both'] as const;
export const ACCENT_THEMES = ['forest', 'teal', 'slate', 'burgundy'] as const;
export const STORE_ROLES = ['owner'] as const;

export const storeTypeSchema = z.enum(STORE_TYPES);
export const accentThemeSchema = z.enum(ACCENT_THEMES);
export const storeRoleSchema = z.enum(STORE_ROLES);

export const SLUG_MIN_LENGTH = 2;
export const SLUG_MAX_LENGTH = 48;

/** Slugs that would collide with app routes or look official. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'api',
  'app',
  'admin',
  'assets',
  'auth',
  'dashboard',
  'health',
  'help',
  'login',
  'ready',
  'register',
  'settings',
  'signin',
  'signup',
  'static',
  'status',
  'support',
  'shelfspace',
  'www',
]);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(SLUG_MIN_LENGTH, `Use at least ${SLUG_MIN_LENGTH} characters`)
  .max(SLUG_MAX_LENGTH, `Use at most ${SLUG_MAX_LENGTH} characters`)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Use lowercase letters, numbers, and single hyphens between words'
  )
  .refine((value) => !RESERVED_SLUGS.has(value), 'This web address is reserved');

const nameSchema = z.string().trim().min(2, 'Enter a store name').max(80, 'Name is too long');
const descriptionSchema = z
  .string()
  .trim()
  .min(5, 'Add a short description')
  .max(500, 'Description is too long');
const cityStateSchema = z.string().trim().min(2, 'Enter a city').max(80, 'Location is too long');
const addressSchema = z.string().trim().max(200, 'Address is too long');
const phoneSchema = z.string().trim().min(6, 'Enter a phone number').max(32, 'Number is too long');
const openingHoursSchema = z.string().trim().min(1, 'Enter opening hours').max(80);
const storeNoticeSchema = z.string().trim().max(200, 'Notice is too long');
const lowStockThresholdSchema = z.number().int().min(1).max(1000);

export const DEFAULT_OPENING_HOURS = 'Mon – Sat, 8:30 AM – 6:30 PM';
export const DEFAULT_STORE_NOTICE = 'Message us on WhatsApp to confirm availability and pickup.';
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export const storeSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  storeType: storeTypeSchema,
  description: z.string(),
  cityState: z.string(),
  address: z.string().nullable(),
  phone: z.string(),
  whatsapp: z.string(),
  openingHours: z.string(),
  accentTheme: accentThemeSchema,
  published: z.boolean(),
  lowStockThreshold: z.number().int(),
  storeNotice: z.string().nullable(),
  isDemo: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Store = z.infer<typeof storeSchema>;

export const storeMembershipSchema = z.object({
  store: storeSchema,
  role: storeRoleSchema,
});
export type StoreMembership = z.infer<typeof storeMembershipSchema>;

export const createStoreRequestSchema = z.object({
  name: nameSchema,
  storeType: storeTypeSchema,
  description: descriptionSchema,
  cityState: cityStateSchema,
  address: addressSchema.optional(),
  phone: phoneSchema,
  whatsapp: phoneSchema,
  slug: slugSchema,
  openingHours: openingHoursSchema.default(DEFAULT_OPENING_HOURS),
  accentTheme: accentThemeSchema.default('forest'),
  published: z.boolean().default(true),
  lowStockThreshold: lowStockThresholdSchema.default(DEFAULT_LOW_STOCK_THRESHOLD),
  storeNotice: storeNoticeSchema.default(DEFAULT_STORE_NOTICE),
});
export type CreateStoreInput = z.input<typeof createStoreRequestSchema>;
export type CreateStoreRequest = z.infer<typeof createStoreRequestSchema>;

/** Every field is optional; an empty address or notice clears it. */
export const updateStoreRequestSchema = z
  .object({
    name: nameSchema,
    storeType: storeTypeSchema,
    description: descriptionSchema,
    cityState: cityStateSchema,
    address: addressSchema,
    phone: phoneSchema,
    whatsapp: phoneSchema,
    slug: slugSchema,
    openingHours: openingHoursSchema,
    accentTheme: accentThemeSchema,
    published: z.boolean(),
    lowStockThreshold: lowStockThresholdSchema,
    storeNotice: storeNoticeSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');
export type UpdateStoreRequest = z.infer<typeof updateStoreRequestSchema>;

export const storeParamsSchema = z.object({ storeId: z.uuid() });

export const storeMembershipResponseSchema = successEnvelope(storeMembershipSchema);
export type StoreMembershipResponse = z.infer<typeof storeMembershipResponseSchema>;

export const storeMembershipListResponseSchema = successEnvelope(z.array(storeMembershipSchema));
export type StoreMembershipListResponse = z.infer<typeof storeMembershipListResponseSchema>;
