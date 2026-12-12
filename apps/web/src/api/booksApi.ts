import {
  archiveBookResponseSchema,
  bookListResponseSchema,
  bookResponseSchema,
  importBooksResponseSchema,
  type Book as BookDto,
  type CreateBookInput,
  type UpdateBookRequest,
} from '@shelfspace/shared';
import type { Book, BookInput } from '../types/bookstore';
import { apiRequest } from './client';

const PAGE_SIZE = 500;

export function toBook(dto: BookDto): Book {
  return {
    id: dto.id,
    title: dto.title,
    authors: dto.authors,
    isbn: dto.isbn ?? undefined,
    sku: dto.sku,
    publisher: dto.publisher ?? undefined,
    category: dto.category,
    description: dto.description ?? undefined,
    priceNgn: dto.priceNgn,
    stock: dto.stock,
    audience: dto.audience,
    visibility: dto.visibility,
    featured: dto.featured,
    createdAt: dto.createdAt,
    cover: dto.cover,
    subjectOrCourse: dto.subjectOrCourse ?? undefined,
    educationLevel: dto.educationLevel ?? undefined,
    classOrYear: dto.classOrYear ?? undefined,
    curriculumRelevance: dto.curriculumRelevance ?? undefined,
    edition: dto.edition ?? undefined,
    genre: dto.genre ?? undefined,
    format: dto.format ?? undefined,
    condition: dto.condition ?? undefined,
  };
}

/** Only the preset colours are sent. Uploaded cover images arrive with the uploads phase. */
function coverPayload(input: BookInput) {
  const { bg, accent, text, style } = input.cover;
  return { bg, accent, text, style };
}

function toCreatePayload(input: BookInput): CreateBookInput {
  return {
    title: input.title,
    authors: input.authors,
    category: input.category,
    priceNgn: input.priceNgn,
    stock: input.stock,
    audience: input.audience,
    visibility: input.visibility,
    featured: input.featured ?? false,
    cover: coverPayload(input),
    ...(input.sku ? { sku: input.sku } : {}),
    ...(input.isbn ? { isbn: input.isbn } : {}),
    ...(input.publisher ? { publisher: input.publisher } : {}),
    ...(input.description ? { description: input.description } : {}),
    ...(input.subjectOrCourse ? { subjectOrCourse: input.subjectOrCourse } : {}),
    ...(input.educationLevel ? { educationLevel: input.educationLevel } : {}),
    ...(input.classOrYear ? { classOrYear: input.classOrYear } : {}),
    ...(input.curriculumRelevance ? { curriculumRelevance: input.curriculumRelevance } : {}),
    ...(input.edition ? { edition: input.edition } : {}),
    ...(input.genre ? { genre: input.genre } : {}),
    ...(input.format ? { format: input.format } : {}),
    ...(input.condition ? { condition: input.condition } : {}),
  };
}

/** Stock is deliberately absent: after creation it changes only through inventory adjustments. */
function toUpdatePayload(input: BookInput): UpdateBookRequest {
  return {
    title: input.title,
    authors: input.authors,
    category: input.category,
    priceNgn: input.priceNgn,
    audience: input.audience,
    visibility: input.visibility,
    featured: input.featured ?? false,
    cover: coverPayload(input),
    // Cleared fields are sent explicitly so switching audience removes the other side's details.
    isbn: input.isbn ?? '',
    publisher: input.publisher ?? '',
    description: input.description ?? '',
    subjectOrCourse: input.subjectOrCourse ?? '',
    educationLevel: input.educationLevel ?? null,
    classOrYear: input.classOrYear ?? '',
    curriculumRelevance: input.curriculumRelevance ?? '',
    edition: input.edition ?? '',
    genre: input.genre ?? '',
    format: input.format ?? null,
    condition: input.condition ?? null,
  };
}

/** Loads the whole catalogue (newest first), following pages if a store has more than one. */
export async function listAllBooks(storeId: string): Promise<Book[]> {
  const loaded: Book[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await apiRequest(
      `/stores/${storeId}/books?sort=recent&limit=${PAGE_SIZE}&offset=${offset}`,
      { schema: bookListResponseSchema }
    );
    loaded.push(...page.data.map(toBook));
    if (offset + PAGE_SIZE >= page.meta.total || page.data.length === 0) return loaded;
  }
}

export async function createBook(storeId: string, input: BookInput): Promise<Book> {
  const response = await apiRequest(`/stores/${storeId}/books`, {
    method: 'POST',
    body: toCreatePayload(input),
    schema: bookResponseSchema,
  });
  return toBook(response.data);
}

export async function updateBook(
  storeId: string,
  bookId: string,
  input: BookInput
): Promise<Book> {
  const response = await apiRequest(`/stores/${storeId}/books/${bookId}`, {
    method: 'PATCH',
    body: toUpdatePayload(input),
    schema: bookResponseSchema,
  });
  return toBook(response.data);
}

/** Imports every row or none. Validation errors come back keyed `books.<row>.<field>`. */
export async function importBooks(storeId: string, rows: BookInput[]): Promise<Book[]> {
  const response = await apiRequest(`/stores/${storeId}/books/import`, {
    method: 'POST',
    body: { books: rows.map(toCreatePayload) },
    schema: importBooksResponseSchema,
  });
  return response.data.map(toBook);
}

export async function archiveBook(storeId: string, bookId: string): Promise<void> {
  await apiRequest(`/stores/${storeId}/books/${bookId}`, {
    method: 'DELETE',
    schema: archiveBookResponseSchema,
  });
}
