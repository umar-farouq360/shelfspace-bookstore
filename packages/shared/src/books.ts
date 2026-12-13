import { z } from 'zod';

export const BOOK_AUDIENCES = ['General', 'Academic'] as const;
export const BOOK_VISIBILITIES = ['Published', 'Draft'] as const;
export const EDUCATION_LEVELS = [
  'Primary',
  'Secondary',
  'Undergraduate',
  'Postgraduate',
  'Professional',
  'Other',
] as const;
export const BOOK_FORMATS = ['Paperback', 'Hardcover', 'E-book', 'Other'] as const;
export const BOOK_CONDITIONS = ['New', 'Used'] as const;
export const COVER_STYLES = ['editorial', 'academic', 'minimal', 'classic'] as const;
export const STOCK_STATUSES = ['in_stock', 'low_stock', 'out_of_stock'] as const;
export const BOOK_SORTS = ['recent', 'title', 'price_asc', 'price_desc', 'stock_asc'] as const;

export const MAX_BOOKS_PER_STORE = 2000;
export const MAX_BOOKS_PER_DEMO_STORE = 100;
export const MAX_PRICE_NGN = 100_000_000;
export const MAX_STOCK = 1_000_000;

export const bookAudienceSchema = z.enum(BOOK_AUDIENCES);
export const bookVisibilitySchema = z.enum(BOOK_VISIBILITIES);
export const educationLevelSchema = z.enum(EDUCATION_LEVELS);
export const bookFormatSchema = z.enum(BOOK_FORMATS);
export const bookConditionSchema = z.enum(BOOK_CONDITIONS);
export const coverStyleSchema = z.enum(COVER_STYLES);
export const stockStatusSchema = z.enum(STOCK_STATUSES);
export const bookSortSchema = z.enum(BOOK_SORTS);

const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex colour like #164232');

/** A cover is a preset colour scheme. Uploaded cover images arrive with the uploads phase. */
export const coverConfigSchema = z.object({
  bg: hexColour,
  accent: hexColour,
  text: hexColour,
  style: coverStyleSchema,
});
export type CoverConfig = z.infer<typeof coverConfigSchema>;

export const DEFAULT_COVER: CoverConfig = {
  bg: '#164232',
  accent: '#D4A373',
  text: '#F8F7F4',
  style: 'editorial',
};

const title = z.string().trim().min(1, 'Enter the book title').max(200, 'Title is too long');
const authors = z.string().trim().min(1, 'Enter at least one author').max(200, 'Authors are too long');
const isbn = z.string().trim().max(32, 'ISBN is too long');
const sku = z
  .string()
  .trim()
  .max(40, 'SKU is too long')
  .regex(/^[A-Za-z0-9._-]*$/, 'Use letters, numbers, dots, dashes and underscores');
const shortText = (label: string, max = 120) =>
  z.string().trim().max(max, `${label} is too long`);
const category = z.string().trim().min(1, 'Choose a category').max(80, 'Category is too long');
const description = z.string().trim().max(2000, 'Description is too long');
const priceNgn = z
  .number('Enter a valid price in Naira')
  .int('Use a whole number of Naira')
  .min(1, 'Enter a valid price in Naira')
  .max(MAX_PRICE_NGN, 'Price is too high');
const stock = z
  .number('Enter 0 or a positive stock quantity')
  .int('Use a whole number')
  .min(0, 'Enter 0 or a positive stock quantity')
  .max(MAX_STOCK, 'Quantity is too high');

export const bookSchema = z.object({
  id: z.uuid(),
  storeId: z.uuid(),
  title: z.string(),
  authors: z.string(),
  isbn: z.string().nullable(),
  sku: z.string(),
  publisher: z.string().nullable(),
  category: z.string(),
  description: z.string().nullable(),
  priceNgn: z.number().int(),
  stock: z.number().int(),
  audience: bookAudienceSchema,
  visibility: bookVisibilitySchema,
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
  updatedAt: z.iso.datetime(),
});
export type Book = z.infer<typeof bookSchema>;

/** Fields shared by creating and editing a book (everything except stock, which only creation sets). */
const editableFields = {
  title,
  authors,
  isbn,
  sku,
  publisher: shortText('Publisher'),
  category,
  description,
  priceNgn,
  audience: bookAudienceSchema,
  visibility: bookVisibilitySchema,
  featured: z.boolean(),
  cover: coverConfigSchema,
  subjectOrCourse: shortText('Subject or course'),
  classOrYear: shortText('Class or year', 60),
  curriculumRelevance: shortText('Curriculum relevance', 200),
  edition: shortText('Edition', 60),
  genre: shortText('Genre', 60),
};

/**
 * Creating a book. `stock` is the opening quantity; afterwards stock changes only through
 * inventory adjustments. Optional text fields treat an empty string as "not set".
 */
export const createBookRequestSchema = z.object({
  title: editableFields.title,
  authors: editableFields.authors,
  category: editableFields.category,
  priceNgn: editableFields.priceNgn,
  stock,
  audience: bookAudienceSchema,
  visibility: bookVisibilitySchema.default('Published'),
  featured: z.boolean().default(false),
  cover: coverConfigSchema.default(DEFAULT_COVER),
  isbn: editableFields.isbn.optional(),
  sku: editableFields.sku.optional(),
  publisher: editableFields.publisher.optional(),
  description: editableFields.description.optional(),
  subjectOrCourse: editableFields.subjectOrCourse.optional(),
  educationLevel: educationLevelSchema.optional(),
  classOrYear: editableFields.classOrYear.optional(),
  curriculumRelevance: editableFields.curriculumRelevance.optional(),
  edition: editableFields.edition.optional(),
  genre: editableFields.genre.optional(),
  format: bookFormatSchema.optional(),
  condition: bookConditionSchema.optional(),
});
export type CreateBookInput = z.input<typeof createBookRequestSchema>;
export type CreateBookRequest = z.infer<typeof createBookRequestSchema>;

/**
 * Editing a book. Every field is optional; an empty string clears an optional text field and
 * `null` clears an optional choice. `stock` is rejected: use an inventory adjustment.
 */
export const updateBookRequestSchema = z
  .strictObject({
    ...editableFields,
    sku: sku.min(1, 'SKU cannot be empty'),
    educationLevel: educationLevelSchema.nullable(),
    format: bookFormatSchema.nullable(),
    condition: bookConditionSchema.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');
export type UpdateBookRequest = z.infer<typeof updateBookRequestSchema>;

export const bookListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  audience: bookAudienceSchema.optional(),
  visibility: bookVisibilitySchema.optional(),
  stockStatus: stockStatusSchema.optional(),
  sort: bookSortSchema.default('recent'),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type BookListQuery = z.infer<typeof bookListQuerySchema>;

export const bookParamsSchema = z.object({ storeId: z.uuid(), bookId: z.uuid() });
export const storeBooksParamsSchema = z.object({ storeId: z.uuid() });

export const bookResponseSchema = z.object({ data: bookSchema });
export type BookResponse = z.infer<typeof bookResponseSchema>;

export const bookListResponseSchema = z.object({
  data: z.array(bookSchema),
  meta: z.object({
    total: z.number().int(),
    limit: z.number().int(),
    offset: z.number().int(),
  }),
});
export type BookListResponse = z.infer<typeof bookListResponseSchema>;

export const archiveBookResponseSchema = z.object({
  data: z.object({ id: z.uuid(), archived: z.literal(true) }),
});

export const MAX_IMPORT_ROWS = 500;

/**
 * Bulk import is all-or-nothing. Validation problems are reported per row using field keys like
 * `books.3.priceNgn`, where 3 is the zero-based position in the submitted array.
 */
export const importBooksRequestSchema = z.object({
  books: z
    .array(createBookRequestSchema)
    .min(1, 'Add at least one book')
    .max(MAX_IMPORT_ROWS, `Import at most ${MAX_IMPORT_ROWS} books at a time`),
});
export type ImportBooksInput = z.input<typeof importBooksRequestSchema>;
export type ImportBooksRequest = z.infer<typeof importBooksRequestSchema>;

export const importBooksResponseSchema = z.object({
  data: z.array(bookSchema),
  meta: z.object({ imported: z.number().int() }),
});
export type ImportBooksResponse = z.infer<typeof importBooksResponseSchema>;
