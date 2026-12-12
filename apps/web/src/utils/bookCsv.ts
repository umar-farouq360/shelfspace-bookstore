import { MAX_IMPORT_ROWS, createBookRequestSchema } from '@shelfspace/shared';
import { COVER_PRESETS } from '../data/mockData';
import type { BookInput } from '../types/bookstore';

/**
 * Splits CSV text into rows of cells (RFC 4180): quoted cells may contain commas, line breaks
 * and doubled quotes. A leading byte-order mark and fully blank lines are ignored.
 */
export function parseCsv(text: string): Array<{ line: number; cells: string[] }> {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = '';
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  const endCell = () => {
    cells.push(cell);
    cell = '';
  };
  const endRecord = () => {
    endCell();
    if (cells.some((value) => value.trim() !== '')) records.push({ line: recordLine, cells });
    cells = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source.charAt(index);
    if (inQuotes) {
      if (char === '"') {
        if (source.charAt(index + 1) === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === '\n') line += 1;
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === '') inQuotes = true;
    else if (char === ',') endCell();
    else if (char === '\r' && source.charAt(index + 1) === '\n') continue;
    else if (char === '\n' || char === '\r') {
      endRecord();
      line += 1;
      recordLine = line;
    } else cell += char;
  }
  endRecord();
  return records;
}

type Column =
  | 'title'
  | 'authors'
  | 'category'
  | 'audience'
  | 'price'
  | 'stock'
  | 'isbn'
  | 'publisher'
  | 'visibility'
  | 'sku';

const REQUIRED_COLUMNS: Column[] = ['title', 'authors', 'category', 'audience', 'price', 'stock'];

const COLUMN_LABELS: Record<Column, string> = {
  title: 'Title',
  authors: 'Authors',
  category: 'Category',
  audience: 'Audience',
  price: 'PriceNGN',
  stock: 'Stock',
  isbn: 'ISBN',
  publisher: 'Publisher',
  visibility: 'Visibility',
  sku: 'SKU',
};

/** Header text (lower-cased, punctuation removed) to the column it means. */
const HEADER_ALIASES: Record<string, Column> = {
  title: 'title',
  authors: 'authors',
  author: 'authors',
  category: 'category',
  audience: 'audience',
  price: 'price',
  pricengn: 'price',
  priceinngn: 'price',
  pricenaira: 'price',
  priceinnaira: 'price',
  stock: 'stock',
  quantity: 'stock',
  qty: 'stock',
  isbn: 'isbn',
  publisher: 'publisher',
  visibility: 'visibility',
  sku: 'sku',
};

/** Maps a server field key (`priceNgn`, `title`, ...) to the CSV column people recognise. */
const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  authors: 'Authors',
  category: 'Category',
  audience: 'Audience',
  priceNgn: 'PriceNGN',
  stock: 'Stock',
  isbn: 'ISBN',
  publisher: 'Publisher',
  visibility: 'Visibility',
  sku: 'SKU',
};

const normaliseHeader = (header: string): string => header.toLowerCase().replace(/[^a-z0-9]/g, '');

/** "4,500", "₦4500" and "NGN 4500" are fine; anything else (including 45.5) becomes NaN. */
function parseWholeNumber(value: string): number | undefined {
  const cleaned = value.replace(/[₦,\s]|ngn/gi, '');
  if (cleaned === '') return undefined;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

function matchChoice<T extends string>(value: string, choices: readonly T[]): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return choices.find((choice) => choice.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
}

export interface BookCsvRow {
  /** Row number as it appears in a spreadsheet: the header is row 1. */
  sourceRow: number;
  /** The book to import, or null when the row has problems. */
  book: BookInput | null;
  errors: string[];
}

export interface BookCsvResult {
  rows: BookCsvRow[];
  /** Problems with the file as a whole (missing columns, too many rows). */
  fileErrors: string[];
  /** Columns in the file that Shelfspace does not use. */
  ignoredColumns: string[];
}

/**
 * Turns CSV text into validated books. Nothing is guessed: a missing price or author is a
 * problem the user fixes, not a value the importer invents. Rows are validated with the same
 * schema the server uses, so a file that passes here will pass there.
 */
export function parseBookCsv(text: string): BookCsvResult {
  const records = parseCsv(text);
  const [header, ...body] = records;
  if (!header) return { rows: [], fileErrors: [], ignoredColumns: [] };

  const columnAt: Array<Column | undefined> = header.cells.map(
    (name) => HEADER_ALIASES[normaliseHeader(name)]
  );
  const ignoredColumns = header.cells.filter(
    (name, index) => columnAt[index] === undefined && name.trim() !== ''
  );
  const fileErrors = REQUIRED_COLUMNS.filter((column) => !columnAt.includes(column)).map(
    (column) => `Missing column: ${COLUMN_LABELS[column]}`
  );
  if (body.length > MAX_IMPORT_ROWS) {
    fileErrors.push(`Import at most ${MAX_IMPORT_ROWS} books at a time (this file has ${body.length}).`);
  }
  if (fileErrors.length > 0) return { rows: [], fileErrors, ignoredColumns };

  const rows = body.map((record, position): BookCsvRow => {
    const cell = (column: Column): string => {
      const index = columnAt.indexOf(column);
      return index === -1 ? '' : (record.cells[index] ?? '').trim();
    };
    const preset = COVER_PRESETS[position % COVER_PRESETS.length]?.config;
    const visibility = matchChoice(cell('visibility'), ['Published', 'Draft'] as const);
    // Values are passed through unjudged; the shared schema decides what is valid.
    const draft: Record<string, unknown> = {
      title: cell('title'),
      authors: cell('authors'),
      category: cell('category'),
      audience: matchChoice(cell('audience'), ['General', 'Academic'] as const),
      priceNgn: parseWholeNumber(cell('price')),
      stock: parseWholeNumber(cell('stock')),
      isbn: cell('isbn'),
      publisher: cell('publisher'),
      sku: cell('sku'),
      ...(visibility ? { visibility } : {}),
      ...(preset
        ? { cover: { bg: preset.bg, accent: preset.accent, text: preset.text, style: preset.style } }
        : {}),
    };

    const parsed = createBookRequestSchema.safeParse(draft);
    if (parsed.success) {
      return { sourceRow: record.line, book: parsed.data, errors: [] };
    }
    const errors = parsed.error.issues.map((issue) => {
      const key = String(issue.path[0] ?? '');
      return `${FIELD_LABELS[key] ?? key}: ${issue.message}`;
    });
    return { sourceRow: record.line, book: null, errors };
  });

  return { rows, fileErrors: [], ignoredColumns };
}

/**
 * Turns server validation keys such as `books.3.priceNgn` into messages that name the CSV row.
 * `sourceRows[i]` is the spreadsheet row of the i-th book that was submitted.
 */
export function describeImportErrors(
  fieldErrors: Record<string, string>,
  sourceRows: readonly number[]
): string[] {
  return Object.entries(fieldErrors).map(([key, message]) => {
    const match = /^books\.(\d+)\.(.+)$/.exec(key);
    if (!match) return message;
    const row = sourceRows[Number(match[1])];
    const label = FIELD_LABELS[match[2] ?? ''] ?? match[2] ?? '';
    return `Row ${row ?? Number(match[1]) + 2}: ${label}: ${message}`;
  });
}
