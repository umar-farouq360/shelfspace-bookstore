import React, { useMemo, useState } from 'react';
import {
  History,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Book, StockMovement, StockStatus, StoreProfile } from '../../types/bookstore';
import { formatShortDate, getStockStatus } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS, PageHeader } from '../ui/Common';
import { Drawer, Modal } from '../ui/Overlay';
import { StockStatusLabel } from '../ui/StatusLabel';

interface InventoryScreenProps {
  store: StoreProfile;
  books: Book[];
  movements: StockMovement[];
  initialFilter?: 'all' | 'low_and_out';
  onAdjustStock: (bookId: string, delta: number, reason: string) => void;
}

const ADJUSTMENT_REASONS = [
  'New stock delivery',
  'Walk-in sale',
  'WhatsApp order fulfilled',
  'Stock count correction',
  'Damaged or returned copy',
];

export const InventoryScreen: React.FC<InventoryScreenProps> = ({
  store,
  books,
  movements,
  initialFilter = 'all',
  onAdjustStock,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'low_and_out' | StockStatus
  >(initialFilter);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<Book | null>(null);
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const [quantityDelta, setQuantityDelta] = useState('5');
  const [reason, setReason] = useState(ADJUSTMENT_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  const counts = useMemo(() => {
    let inStock = 0;
    let low = 0;
    let out = 0;
    books.forEach((b) => {
      const st = getStockStatus(b.stock, store.lowStockThreshold);
      if (st === 'in_stock') inStock += 1;
      else if (st === 'low_stock') low += 1;
      else out += 1;
    });
    return { inStock, low, out };
  }, [books, store.lowStockThreshold]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (q) {
        const match =
          b.title.toLowerCase().includes(q) ||
          (b.sku?.toLowerCase().includes(q) ?? false) ||
          (b.isbn?.toLowerCase().includes(q) ?? false);
        if (!match) return false;
      }
      const st = getStockStatus(b.stock, store.lowStockThreshold);
      if (filterMode === 'low_and_out') {
        return st === 'low_stock' || st === 'out_of_stock';
      }
      if (filterMode !== 'all') {
        return st === filterMode;
      }
      return true;
    });
  }, [books, search, filterMode, store.lowStockThreshold]);

  const openAdjustModal = (book: Book, defaultDir: 'add' | 'remove' = 'add') => {
    setAdjustTarget(book);
    setDirection(defaultDir);
    setQuantityDelta(defaultDir === 'add' ? '5' : '1');
    setReason(
      defaultDir === 'add' ? 'New stock delivery' : 'Walk-in sale'
    );
    setCustomReason('');
  };

  const handleConfirmAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const amt = Math.max(1, Math.round(Number(quantityDelta) || 0));
    const delta = direction === 'add' ? amt : -amt;
    const finalReason = customReason.trim() || reason;
    onAdjustStock(adjustTarget.id, delta, finalReason);
    setAdjustTarget(null);
  };

  const previewNewQty = adjustTarget
    ? Math.max(
        0,
        adjustTarget.stock +
          (direction === 'add'
            ? Math.max(0, Math.round(Number(quantityDelta) || 0))
            : -Math.max(0, Math.round(Number(quantityDelta) || 0)))
      )
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description={`Track shelf quantities and restock alerts. Low-stock threshold: ≤${store.lowStockThreshold} copies.`}
        actions={
          <Button variant="secondary" onClick={() => setHistoryOpen(true)}>
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Stock history</span>
          </Button>
        }
      />

      {/* Filter Tabs & Search */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-zinc-100 p-1">
          {[
            { id: 'all', label: `All (${books.length})` },
            { id: 'low_and_out', label: `Needs attention (${counts.low + counts.out})` },
            { id: 'low_stock', label: `Low stock (${counts.low})` },
            { id: 'out_of_stock', label: `Out of stock (${counts.out})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setFilterMode(tab.id as 'all' | 'low_and_out' | StockStatus)
              }
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search inventory by title, SKU, or ISBN"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter title, SKU or ISBN..."
            className={`${INPUT_BASE_CLASS} pl-9`}
          />
        </div>
      </div>

      {filteredBooks.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-zinc-900">
            No titles in this inventory view
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            All filtered titles are healthy or try clearing your search filter.
          </p>
          <div className="mt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setFilterMode('all');
                setSearch('');
              }}
            >
              Show all inventory
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-[#F8F7F4] text-xs font-medium text-zinc-600">
                  <th className="py-3 pl-4 pr-3">Book title</th>
                  <th className="px-3 py-3">SKU / ISBN</th>
                  <th className="px-3 py-3 text-right">Current qty</th>
                  <th className="px-3 py-3">Stock status</th>
                  <th className="py-3 pl-3 pr-4 text-right">Quick adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredBooks.map((book) => {
                  const status = getStockStatus(book.stock, store.lowStockThreshold);
                  return (
                    <tr key={book.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pl-4 pr-3">
                        <p className="font-medium text-zinc-900">{book.title}</p>
                        <p className="text-xs text-zinc-500">{book.category}</p>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-zinc-600">
                        <div>{book.sku || '—'}</div>
                        {book.isbn && (
                          <div className="text-zinc-400">{book.isbn}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-zinc-900">
                        {book.stock}
                      </td>
                      <td className="px-3 py-3">
                        <StockStatusLabel status={status} />
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAdjustModal(book, 'remove')}
                            disabled={book.stock === 0}
                            aria-label={`Decrease stock for ${book.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(book, 'add')}
                            aria-label={`Increase stock for ${book.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openAdjustModal(book, 'add')}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Adjust</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile List */}
          <div className="space-y-3 md:hidden">
            {filteredBooks.map((book) => {
              const status = getStockStatus(book.stock, store.lowStockThreshold);
              return (
                <div
                  key={book.id}
                  className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3"
                >
                  <div>
                    <p className="font-medium text-zinc-900">{book.title}</p>
                    <p className="mt-0.5 font-mono text-xs text-zinc-500">
                      {book.sku || book.isbn || book.category}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                    <div>
                      <span className="font-mono text-base font-semibold tabular-nums text-zinc-900">
                        {book.stock}
                      </span>{' '}
                      <span className="text-xs text-zinc-500">in stock</span>
                    </div>
                    <StockStatusLabel status={status} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openAdjustModal(book, 'remove')}
                      disabled={book.stock === 0}
                    >
                      - Remove
                    </Button>
                    <Button
                      variant="primary"
                      accentTheme={store.accentTheme}
                      size="sm"
                      onClick={() => openAdjustModal(book, 'add')}
                    >
                      + Restock
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Quick Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title="Adjust stock level"
        description={adjustTarget?.title}
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjustment} className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3 text-sm">
              <span className="text-zinc-600">Current quantity</span>
              <span className="font-mono font-semibold tabular-nums text-zinc-900">
                {adjustTarget.stock} copies
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDirection('add');
                  setReason('New stock delivery');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md border py-2 text-sm font-medium cursor-pointer ${
                  direction === 'add'
                    ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                    : 'border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                <Plus className="h-4 w-4" />
                <span>Increase (+)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDirection('remove');
                  setReason('Walk-in sale');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md border py-2 text-sm font-medium cursor-pointer ${
                  direction === 'remove'
                    ? 'border-red-700 bg-red-50 text-red-800'
                    : 'border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                <Minus className="h-4 w-4" />
                <span>Decrease (-)</span>
              </button>
            </div>

            <FormField label="Quantity" htmlFor="adj-qty" required>
              <input
                id="adj-qty"
                type="number"
                min="1"
                required
                value={quantityDelta}
                onChange={(e) => setQuantityDelta(e.target.value)}
                className={`${INPUT_BASE_CLASS} font-mono tabular-nums`}
              />
            </FormField>

            <FormField label="Reason" htmlFor="adj-reason" required>
              <select
                id="adj-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={INPUT_BASE_CLASS}
              >
                {ADJUSTMENT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Additional note" htmlFor="adj-note" optionalTag>
              <input
                id="adj-note"
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                className={INPUT_BASE_CLASS}
                placeholder="e.g. Receipt #412 or school order"
              />
            </FormField>

            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm">
              <span className="text-zinc-600">Updated stock after save</span>
              <span className="font-mono font-semibold tabular-nums text-zinc-900">
                {previewNewQty} copies
              </span>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                accentTheme={store.accentTheme}
              >
                Update stock
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stock History Drawer */}
      <Drawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Recent stock movements"
        subtitle="Latest additions and sales deductions"
      >
        {movements.length === 0 ? (
          <p className="text-sm text-zinc-600">No stock adjustments recorded yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-200">
            {movements.map((mov) => (
              <li key={mov.id} className="py-3.5 first:pt-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900">
                      {mov.bookTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600">{mov.reason}</p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {formatShortDate(mov.timestamp)} · {mov.previousQty} → {mov.newQty}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                      mov.delta >= 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {mov.delta >= 0 ? `+${mov.delta}` : mov.delta}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </div>
  );
};
