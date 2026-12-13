import { describe, expect, it } from 'vitest';
import { MAX_IMPORT_ROWS } from '@shelfspace/shared';
import { describeImportErrors, parseBookCsv, parseCsv } from './bookCsv';

const HEADER = 'Title,Authors,Category,Audience,PriceNGN,Stock,ISBN';

describe('parseCsv', () => {
  it('handles quoted commas, doubled quotes and line breaks inside quotes', () => {
    const records = parseCsv('a,"b, c","say ""hi""","line1\nline2"\n1,2,3,4');

    expect(records.map((record) => record.cells)).toEqual([
      ['a', 'b, c', 'say "hi"', 'line1\nline2'],
      ['1', '2', '3', '4'],
    ]);
  });

  it('accepts CRLF, a byte-order mark and blank lines, and tracks line numbers', () => {
    const records = parseCsv('\ufeffh1,h2\r\n\r\nx,y\r\n\r\nz,w\r\n');

    expect(records).toEqual([
      { line: 1, cells: ['h1', 'h2'] },
      { line: 3, cells: ['x', 'y'] },
      { line: 5, cells: ['z', 'w'] },
    ]);
  });

  it('keeps empty cells and returns nothing for empty input', () => {
    expect(parseCsv('a,,c')[0]?.cells).toEqual(['a', '', 'c']);
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('  \n\n')).toEqual([]);
  });
});

describe('parseBookCsv', () => {
  it('turns valid rows into books with their spreadsheet row numbers', () => {
    const result = parseBookCsv(
      [
        HEADER,
        'Things Fall Apart,Chinua Achebe,Fiction & Literature,General,"4,500",20,978-1',
        'Physics,M. Anyakoha,Secondary Textbooks,academic,₦8200,0,',
      ].join('\n')
    );

    expect(result.fileErrors).toEqual([]);
    expect(result.rows.map((row) => row.errors)).toEqual([[], []]);
    expect(result.rows.map((row) => row.sourceRow)).toEqual([2, 3]);
    expect(result.rows[0]?.book).toMatchObject({
      title: 'Things Fall Apart',
      authors: 'Chinua Achebe',
      priceNgn: 4500,
      stock: 20,
      audience: 'General',
      isbn: '978-1',
      visibility: 'Published',
    });
    expect(result.rows[1]?.book).toMatchObject({ audience: 'Academic', priceNgn: 8200, stock: 0 });
  });

  it('never invents missing values; it reports them against the row', () => {
    const result = parseBookCsv(
      [HEADER, 'No Author,,Fiction & Literature,General,,,', 'Bad,Someone,Cat,Kids,12.5,-3,'].join('\n')
    );

    expect(result.rows[0]?.book).toBeNull();
    expect(result.rows[0]?.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Authors:'),
        expect.stringContaining('PriceNGN:'),
        expect.stringContaining('Stock:'),
      ])
    );
    expect(result.rows[1]?.book).toBeNull();
    const second = result.rows[1]?.errors.join(' | ') ?? '';
    expect(second).toContain('Audience:');
    expect(second).toContain('PriceNGN:');
    expect(second).toContain('Stock:');
  });

  it('matches headers loosely and reports ignored columns', () => {
    const result = parseBookCsv(
      ['title , AUTHOR,category,Audience,Price (NGN),Qty,Shelf', 'A,B,C,General,100,1,Top'].join('\n')
    );

    expect(result.fileErrors).toEqual([]);
    expect(result.ignoredColumns).toEqual(['Shelf']);
    expect(result.rows[0]?.book).toMatchObject({ title: 'A', priceNgn: 100, stock: 1 });
  });

  it('reports missing required columns instead of parsing rows', () => {
    const result = parseBookCsv('Title,Authors\nA,B');

    expect(result.rows).toEqual([]);
    expect(result.fileErrors).toEqual(
      expect.arrayContaining(['Missing column: Category', 'Missing column: PriceNGN'])
    );
  });

  it('keeps spreadsheet row numbers across blank lines', () => {
    const result = parseBookCsv(`${HEADER}\n\nA,B,C,General,100,1,\n\nD,E,F,General,200,2,`);

    expect(result.rows.map((row) => row.sourceRow)).toEqual([3, 5]);
  });

  it('rejects files over the row limit', () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `T${i},A,C,General,100,1,`);

    const result = parseBookCsv([HEADER, ...rows].join('\n'));

    expect(result.rows).toEqual([]);
    expect(result.fileErrors[0]).toContain(`at most ${MAX_IMPORT_ROWS}`);
  });

  it('returns nothing for an empty file', () => {
    expect(parseBookCsv('')).toEqual({ rows: [], fileErrors: [], ignoredColumns: [] });
  });

  it('passes the optional visibility and SKU columns through', () => {
    const result = parseBookCsv(
      'Title,Authors,Category,Audience,Price,Stock,Visibility,SKU\nA,B,C,General,100,1,draft,MY-1'
    );

    expect(result.rows[0]?.book).toMatchObject({ visibility: 'Draft', sku: 'MY-1' });
  });
});

describe('describeImportErrors', () => {
  it('names the CSV row and column for server errors', () => {
    const messages = describeImportErrors(
      { 'books.1.priceNgn': 'Enter a valid price in Naira', books: 'Import at most 500 books' },
      [2, 5, 6]
    );

    expect(messages).toEqual([
      'Row 5: PriceNGN: Enter a valid price in Naira',
      'Import at most 500 books',
    ]);
  });
});
