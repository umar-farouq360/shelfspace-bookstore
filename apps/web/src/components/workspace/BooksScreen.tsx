import React, { useMemo, useState } from 'react';
import {
  BookPlus,
  Edit3,
  ExternalLink,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ALL_CATEGORIES } from '../../data/mockData';
import {
  Book,
  BookAudience,
  BookInput,
  BookSaveResult,
  BookVisibility,
  StockStatus,
  StoreProfile,
} from '../../types/bookstore';
import { describeImportErrors, parseBookCsv } from '../../utils/bookCsv';
import { formatNaira, getStockStatus } from '../../utils/formatters';
import { BookCover } from '../ui/BookCover';
import { Button } from '../ui/Button';
import { INPUT_BASE_CLASS, PageHeader } from '../ui/Common';
import { Modal } from '../ui/Overlay';
import { StockStatusLabel, VisibilityLabel } from '../ui/StatusLabel';

interface BooksScreenProps {
  store: StoreProfile;
  books: Book[];
  onAddBook: () => void;
  onEditBook: (book: Book) => void;
  onDeleteBook: (bookId: string) => void;
  onViewPublicBook: (bookId: string) => void;
  /** Imports every row or none; resolves with the server's row-level errors if it refuses. */
  onBulkImportBooks: (rows: BookInput[]) => Promise<BookSaveResult>;
  /** True while the catalogue is being fetched from the server. */
  isLoading?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
}

type SortOption = 'recent' | 'title' | 'price_asc' | 'price_desc' | 'stock_asc';

const SAMPLE_BULK_CSV = `Title,Authors,Category,Audience,PriceNGN,Stock,ISBN
Things Fall Apart (School Edition),Chinua Achebe,Fiction & Literature,General,4500,20,978-0385474542
Essential Physics for Senior Secondary,M. W. Anyakoha,Secondary Textbooks,Academic,8200,15,978-9781754885
JAMB Chemistry Past Questions 2016-2026,Dr. C. U. Okoye,WAEC & JAMB Prep,Academic,3900,25,978-9783091558`;

export const BooksScreen: React.FC<BooksScreenProps> = ({
  store,
  books,
  onAddBook,
  onEditBook,
  onDeleteBook,
  onViewPublicBook,
  onBulkImportBooks,
  isLoading = false,
  loadError = null,
  onRetry,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [audienceFilter, setAudienceFilter] = useState<'All' | BookAudience>('All');
  const [stockFilter, setStockFilter] = useState<'All' | StockStatus>('All');
  const [visibilityFilter, setVisibilityFilter] = useState<'All' | BookVisibility>('All');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const [isLoadingSim, setIsLoadingSim] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProblems, setImportProblems] = useState<string[]>([]);

  const categoriesInUse = useMemo(() => {
    const set = new Set<string>([...ALL_CATEGORIES]);
    books.forEach((b) => set.add(b.category));
    return Array.from(set);
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = books.filter((book) => {
      if (q) {
        const matchesQuery =
          book.title.toLowerCase().includes(q) ||
          book.authors.toLowerCase().includes(q) ||
          (book.isbn?.toLowerCase().includes(q) ?? false);
        if (!matchesQuery) return false;
      }
      if (categoryFilter !== 'All' && book.category !== categoryFilter) return false;
      if (audienceFilter !== 'All' && book.audience !== audienceFilter) return false;
      if (visibilityFilter !== 'All' && book.visibility !== visibilityFilter) return false;
      if (stockFilter !== 'All') {
        const st = getStockStatus(book.stock, store.lowStockThreshold);
        if (st !== stockFilter) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title);
        case 'price_asc':
          return a.priceNgn - b.priceNgn;
        case 'price_desc':
          return b.priceNgn - a.priceNgn;
        case 'stock_asc':
          return a.stock - b.stock;
        case 'recent':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
  }, [
    books,
    search,
    categoryFilter,
    audienceFilter,
    stockFilter,
    visibilityFilter,
    sortBy,
    store.lowStockThreshold,
  ]);

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('All');
    setAudienceFilter('All');
    setStockFilter('All');
    setVisibilityFilter('All');
  };

  const triggerSimulateRefresh = () => {
    setIsLoadingSim(true);
    window.setTimeout(() => setIsLoadingSim(false), 320);
  };

  const parsedCsv = useMemo(() => parseBookCsv(csvText), [csvText]);
  const rowProblems = useMemo(
    () => parsedCsv.rows.filter((row) => row.errors.length > 0),
    [parsedCsv]
  );
  const readyBooks = useMemo(
    () =>
      parsedCsv.rows.flatMap((row) => (row.book ? [{ sourceRow: row.sourceRow, book: row.book }] : [])),
    [parsedCsv]
  );
  // All-or-nothing: nothing is imported until every row is valid.
  const canImport =
    !importing &&
    parsedCsv.fileErrors.length === 0 &&
    parsedCsv.rows.length > 0 &&
    rowProblems.length === 0;

  const handleBulkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const closeBulk = () => {
    if (importing) return;
    setBulkOpen(false);
    setImportProblems([]);
  };

  const confirmBulkImport = async () => {
    if (!canImport) return;
    setImporting(true);
    setImportProblems([]);
    const result = await onBulkImportBooks(readyBooks.map((entry) => entry.book));
    setImporting(false);
    if (result.ok) {
      setBulkOpen(false);
      setCsvText('');
      return;
    }
    const detailed = describeImportErrors(
      result.fieldErrors ?? {},
      readyBooks.map((entry) => entry.sourceRow)
    );
    setImportProblems(detailed.length > 0 ? detailed : [result.message]);
  };

  const hasFilters =
    search !== '' ||
    categoryFilter !== 'All' ||
    audienceFilter !== 'All' ||
    stockFilter !== 'All' ||
    visibilityFilter !== 'All';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Books catalogue"
        description="Manage book listings, pricing in naira, visibility, and academic details."
        actions={
          <>
            <Button variant="secondary" onClick={() => setBulkOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Bulk upload</span>
            </Button>
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              onClick={onAddBook}
            >
              <BookPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add book</span>
            </Button>
          </>
        }
      />

      {/* Filter & Search Bar */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3">
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search books by title, author, or ISBN"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, author or ISBN..."
              className={`${INPUT_BASE_CLASS} pl-9`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-8">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={INPUT_BASE_CLASS}
            >
              <option value="All">All categories</option>
              {categoriesInUse.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by book type"
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value as 'All' | BookAudience)}
              className={INPUT_BASE_CLASS}
            >
              <option value="All">All types</option>
              <option value="General">General</option>
              <option value="Academic">Academic</option>
            </select>

            <select
              aria-label="Filter by stock status"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as 'All' | StockStatus)}
              className={INPUT_BASE_CLASS}
            >
              <option value="All">All stock statuses</option>
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>

            <select
              aria-label="Sort books"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                triggerSimulateRefresh();
              }}
              className={INPUT_BASE_CLASS}
            >
              <option value="recent">Sort: Recently added</option>
              <option value="title">Sort: Title (A–Z)</option>
              <option value="price_asc">Sort: Price (Low–High)</option>
              <option value="price_desc">Sort: Price (High–Low)</option>
              <option value="stock_asc">Sort: Lowest stock</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-zinc-600">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing <strong className="tabular-nums text-zinc-900">{filteredBooks.length}</strong> of{' '}
              <strong className="tabular-nums text-zinc-900">{books.length}</strong> titles
            </span>
            <span aria-hidden="true">·</span>
            <div className="inline-flex items-center gap-1 rounded-md bg-zinc-100 p-0.5">
              {(['All', 'Published', 'Draft'] as const).map((vis) => (
                <button
                  key={vis}
                  type="button"
                  onClick={() => setVisibilityFilter(vis)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    visibilityFilter === vis
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {vis}
                </button>
              ))}
            </div>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-[#14532D] hover:underline underline-offset-4 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Loading skeleton state */}
      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-6 py-10 text-center"
        >
          <h2 className="text-base font-semibold text-red-900">Could not load your books</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-red-800">{loadError}</p>
          {onRetry && (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={onRetry}>
                Try again
              </Button>
            </div>
          )}
        </div>
      ) : isLoadingSim || isLoading ? (
        <div className="rounded-lg border border-zinc-200 bg-white divide-y divide-zinc-100">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center gap-4 p-4 animate-pulse">
              <div className="h-14 w-10 rounded bg-zinc-200" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 rounded bg-zinc-200" />
                <div className="h-3 w-1/4 rounded bg-zinc-100" />
              </div>
              <div className="h-4 w-20 rounded bg-zinc-200" />
            </div>
          ))}
        </div>
      ) : books.length === 0 ? (
        /* Empty catalogue state */
        <div className="rounded-lg border border-zinc-200 bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-zinc-900">
            Your catalogue has no books yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">
            Add your first title or upload a CSV sheet to start building your public storefront.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Button variant="secondary" onClick={() => setBulkOpen(true)}>
              Bulk upload CSV
            </Button>
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              onClick={onAddBook}
            >
              Add first book
            </Button>
          </div>
        </div>
      ) : filteredBooks.length === 0 ? (
        /* No search/filter results state */
        <div className="rounded-lg border border-zinc-200 bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-zinc-900">
            No books match your current filters
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">
            Try clearing a category, audience, or stock filter, or search with another title or ISBN.
          </p>
          <div className="mt-4">
            <Button variant="secondary" onClick={clearFilters}>
              Clear all filters
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#F8F7F4] text-xs font-medium text-zinc-600">
                    <th className="py-3 pl-4 pr-3">Book</th>
                    <th className="px-3 py-3">Category & Type</th>
                    <th className="px-3 py-3 text-right">Price</th>
                    <th className="px-3 py-3">Stock</th>
                    <th className="px-3 py-3">Visibility</th>
                    <th className="py-3 pl-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredBooks.map((book) => {
                    const stockSt = getStockStatus(book.stock, store.lowStockThreshold);
                    return (
                      <tr key={book.id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center gap-3">
                            <BookCover
                              title={book.title}
                              authors={book.authors}
                              cover={book.cover}
                              size="xs"
                            />
                            <div className="min-w-0 max-w-xs">
                              <button
                                type="button"
                                onClick={() => onEditBook(book)}
                                className="block truncate text-left font-medium text-zinc-900 hover:underline underline-offset-2 cursor-pointer"
                              >
                                {book.title}
                              </button>
                              <p className="truncate text-xs text-zinc-500">
                                {book.authors}
                                {book.isbn ? ` · ${book.isbn}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-zinc-700">
                          <p className="font-medium text-zinc-800">{book.category}</p>
                          <p className="text-zinc-500">
                            {book.audience}
                            {book.audience === 'Academic' && book.educationLevel
                              ? ` · ${book.educationLevel}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sm font-medium tabular-nums text-zinc-900 whitespace-nowrap">
                          {formatNaira(book.priceNgn)}
                        </td>
                        <td className="px-3 py-3">
                          <StockStatusLabel status={stockSt} quantity={book.stock} />
                        </td>
                        <td className="px-3 py-3">
                          <VisibilityLabel visibility={book.visibility} />
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditBook(book)}
                              title="Edit book"
                              aria-label={`Edit ${book.title}`}
                              className="rounded p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onViewPublicBook(book.id)}
                              title="View public listing"
                              aria-label={`View public listing for ${book.title}`}
                              className="rounded p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(book)}
                              title="Delete book"
                              aria-label={`Delete ${book.title}`}
                              className="rounded p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredBooks.map((book) => {
              const stockSt = getStockStatus(book.stock, store.lowStockThreshold);
              return (
                <div
                  key={book.id}
                  className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3"
                >
                  <div className="flex gap-3">
                    <BookCover
                      title={book.title}
                      authors={book.authors}
                      cover={book.cover}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-zinc-900 leading-snug">
                        {book.title}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 truncate">
                        {book.authors}
                      </p>
                      <p className="mt-1 text-xs text-zinc-600">
                        {book.category} · {book.audience}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900">
                      {formatNaira(book.priceNgn)}
                    </span>
                    <div className="flex items-center gap-3">
                      <StockStatusLabel status={stockSt} quantity={book.stock} />
                      <VisibilityLabel visibility={book.visibility} />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-2.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onViewPublicBook(book.id)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Public view</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEditBook(book)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(book)}
                      aria-label={`Delete ${book.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-700" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete book from catalogue?"
        description="This removes the listing from your workspace and public storefront."
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="rounded-md border border-zinc-200 bg-[#F8F7F4] p-3">
              <p className="text-sm font-semibold text-zinc-900">{deleteTarget.title}</p>
              <p className="text-xs text-zinc-600">{deleteTarget.authors}</p>
            </div>
            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  onDeleteBook(deleteTarget.id);
                  setDeleteTarget(null);
                }}
              >
                Delete book
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Upload Modal */}
      <Modal
        open={bulkOpen}
        onClose={closeBulk}
        title="Bulk upload books via CSV"
        description="Upload a CSV file or paste rows below. Every row must be valid before anything is imported."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Choose .csv file</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleBulkFileUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_BULK_CSV)}
              className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
            >
              Load sample CSV rows
            </button>
          </div>

          <div>
            <label htmlFor="bulk-csv-input" className="block text-xs font-medium text-zinc-700 mb-1">
              CSV data. Required columns: Title, Authors, Category, Audience, PriceNGN, Stock.
              Optional: ISBN, Publisher, Visibility, SKU.
            </label>
            <textarea
              id="bulk-csv-input"
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setImportProblems([]);
              }}
              className={`${INPUT_BASE_CLASS} font-mono text-xs`}
            />
          </div>

          <div className="rounded-md border border-zinc-200 bg-[#F8F7F4] p-3" aria-live="polite">
            {parsedCsv.fileErrors.length > 0 ? (
              <ul className="space-y-1 text-xs text-red-800">
                {parsedCsv.fileErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : parsedCsv.rows.length === 0 ? (
              <p className="text-xs text-zinc-600">Add CSV rows to see a preview.</p>
            ) : (
              <>
                <p className="text-xs font-medium text-zinc-700">
                  {rowProblems.length === 0 ? (
                    <>
                      Ready to import:{' '}
                      <span className="font-mono tabular-nums">{parsedCsv.rows.length}</span> book(s)
                    </>
                  ) : (
                    <>
                      <span className="font-mono tabular-nums">{rowProblems.length}</span> of{' '}
                      <span className="font-mono tabular-nums">{parsedCsv.rows.length}</span> rows
                      need fixing. Nothing will be imported until they are fixed.
                    </>
                  )}
                </p>
                {rowProblems.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-red-800">
                    {rowProblems.slice(0, 8).map((row) => (
                      <li key={row.sourceRow}>
                        <span className="font-medium">Row {row.sourceRow}:</span>{' '}
                        {row.errors.join('; ')}
                      </li>
                    ))}
                    {rowProblems.length > 8 && <li>…and {rowProblems.length - 8} more rows.</li>}
                  </ul>
                ) : (
                  <ul className="mt-2 space-y-1 text-xs text-zinc-600">
                    {readyBooks.slice(0, 4).map((entry) => (
                      <li key={entry.sourceRow} className="flex justify-between gap-2">
                        <span className="truncate font-medium text-zinc-800">{entry.book.title}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {formatNaira(entry.book.priceNgn)} · {entry.book.stock} qty
                        </span>
                      </li>
                    ))}
                    {readyBooks.length > 4 && <li>…and {readyBooks.length - 4} more.</li>}
                  </ul>
                )}
              </>
            )}
            {parsedCsv.ignoredColumns.length > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                Ignored columns: {parsedCsv.ignoredColumns.join(', ')}
              </p>
            )}
          </div>

          {importProblems.length > 0 && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-xs font-medium text-red-900">
                The server did not import anything. Fix these and try again:
              </p>
              <ul className="mt-1 space-y-1 text-xs text-red-800">
                {importProblems.slice(0, 8).map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={closeBulk} disabled={importing}>
              Cancel
            </Button>
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              disabled={!canImport}
              onClick={() => void confirmBulkImport()}
            >
              {importing ? 'Importing…' : `Import ${readyBooks.length} book(s)`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
