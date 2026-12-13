import { z } from 'zod';
import { successEnvelope } from './api.js';
import {
  bookAudienceSchema,
  bookConditionSchema,
  bookFormatSchema,
  coverConfigSchema,
  educationLevelSchema,
} from './books.js';
import { accentThemeSchema, storeTypeSchema } from './stores.js';

/**
 * Public storefront contract. Everything here is readable by anyone with the link, so these
 * shapes are deliberately narrower than the owner-facing `Store` and `Book`: no SKU, draft
 * state, archive state, sandbox flag or edit timestamps.
 */

export const PUBLIC_BOOK_SORTS = ['relevance', 'newest', 'price_asc', 'price_desc'] as const;
export const publicBookSortSchema = z.enum(PUBLIC_BOOK_SORTS);
export type PublicBookSort = z.infer<typeof publicBookSortSchema>;

export const PUBLIC_BOOKS_DEFAULT_LIMIT = 48;
export const PUBLIC_BOOKS_MAX_LIMIT = 100;

export const publicStoreSchema = z.object({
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
  // Customers see "low stock" labels, so the owner's threshold is part of the public profile.
  lowStockThreshold: z.number().int(),
  storeNotice: z.string().nullable(),
});
export type PublicStore = z.infer<typeof publicStoreSchema>;

export const publicBookSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  authors: z.string(),
  isbn: z.string().nullable(),
  publisher: z.string().nullable(),
  category: z.string(),
  description: z.string().nullable(),
  priceNgn: z.number().int(),
  stock: z.number().int(),
  audience: bookAudienceSchema,
  featured: z.boolean(),
  cover: coverConfigSchema,
  subjectOrCourse: z.string().nullable(),
  educationLevel: educationLevelSchema.nullable(),
  classOrYear: z.string().nullable(),
  curriculumRelevance: z.string().nullable(),
  edition: z.string().nullable(),
  genre: z.string().nullable(),
  format: bookFormatSchema.nullable(),
  condition: bookConditionSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type PublicBook = z.infer<typeof publicBookSchema>;

/** A category that has at least one published book, with the audience most of its books share. */
export const publicCategorySchema = z.object({
  name: z.string(),
  audience: bookAudienceSchema,
  count: z.number().int(),
});
export type PublicCategory = z.infer<typeof publicCategorySchema>;

export const publicStoreParamsSchema = z.object({
  // Lenient on purpose: any slug that does not match a published store is simply "not found".
  slug: z.string().trim().toLowerCase().min(1).max(64),
});

export const publicStoreResponseSchema = successEnvelope(
  z.object({
    store: publicStoreSchema,
    categories: z.array(publicCategorySchema),
    bookCount: z.number().int(),
  })
);
export type PublicStoreResponse = z.infer<typeof publicStoreResponseSchema>;

export const publicBookListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(80).optional(),
    audience: bookAudienceSchema.optional(),
    minPriceNgn: z.coerce.number().int().min(0).optional(),
    maxPriceNgn: z.coerce.number().int().min(0).optional(),
    inStock: z.stringbool().optional(),
    featured: z.stringbool().optional(),
    sort: publicBookSortSchema.default('relevance'),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PUBLIC_BOOKS_MAX_LIMIT)
      .default(PUBLIC_BOOKS_DEFAULT_LIMIT),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine(
    (value) =>
      value.minPriceNgn === undefined ||
      value.maxPriceNgn === undefined ||
      value.minPriceNgn <= value.maxPriceNgn,
    { path: ['minPriceNgn'], message: 'Minimum price cannot be above the maximum price' }
  );
export type PublicBookListQuery = z.infer<typeof publicBookListQuerySchema>;
export type PublicBookListInput = z.input<typeof publicBookListQuerySchema>;

export const publicBookListResponseSchema = z.object({
  data: z.array(publicBookSchema),
  meta: z.object({
    total: z.number().int(),
    limit: z.number().int(),
    offset: z.number().int(),
  }),
});
export type PublicBookListResponse = z.infer<typeof publicBookListResponseSchema>;

/**
 * Contract for `POST /api/v1/public/stores/:slug/enquiries`. The route and its table arrive with
 * the enquiries phase; the shape is fixed now so the storefront can be built against it.
 * The server resolves `bookIds` to a title snapshot so the history survives book archival.
 */
export const ENQUIRY_MAX_BOOKS = 10;
export const ENQUIRY_MAX_MESSAGE_LENGTH = 1000;

export const createPublicEnquiryRequestSchema = z.object({
  customerName: z.string().trim().max(80, 'Name is too long').optional(),
  // Optional: the WhatsApp conversation itself carries the visitor's number.
  contactNumber: z.string().trim().max(32, 'Number is too long').optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Write a message')
    .max(ENQUIRY_MAX_MESSAGE_LENGTH, 'Message is too long'),
  bookIds: z.array(z.uuid()).max(ENQUIRY_MAX_BOOKS).default([]),
});
export type CreatePublicEnquiryInput = z.input<typeof createPublicEnquiryRequestSchema>;
export type CreatePublicEnquiryRequest = z.infer<typeof createPublicEnquiryRequestSchema>;

export const publicEnquiryResponseSchema = successEnvelope(
  z.object({
    id: z.uuid(),
    status: z.literal('New'),
    createdAt: z.iso.datetime(),
  })
);
export type PublicEnquiryResponse = z.infer<typeof publicEnquiryResponseSchema>;
