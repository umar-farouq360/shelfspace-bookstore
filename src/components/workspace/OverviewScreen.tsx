import React from 'react';
import {
  ArrowRight,
  BookPlus,
  Boxes,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquareText,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ActivityEvent,
  Book,
  CustomerEnquiry,
  StoreProfile,
  WorkspaceTab,
} from '../../types/bookstore';
import { ACCENT_THEMES, getStockStatus } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { PageHeader } from '../ui/Common';

interface OverviewScreenProps {
  store: StoreProfile;
  books: Book[];
  enquiries: CustomerEnquiry[];
  activities: ActivityEvent[];
  onNavigate: (tab: WorkspaceTab) => void;
  onAddBook: () => void;
  onViewLowStock: () => void;
  onPreviewStorefront: () => void;
  onCopyStoreUrl: () => void;
}

export const OverviewScreen: React.FC<OverviewScreenProps> = ({
  store,
  books,
  enquiries,
  activities,
  onNavigate,
  onAddBook,
  onViewLowStock,
  onPreviewStorefront,
  onCopyStoreUrl,
}) => {
  const palette = ACCENT_THEMES[store.accentTheme];

  const totalBooks = books.length;
  const publishedCount = books.filter((b) => b.visibility === 'Published').length;
  const totalUnits = books.reduce((sum, b) => sum + b.stock, 0);

  const inStockCount = books.filter(
    (b) => getStockStatus(b.stock, store.lowStockThreshold) === 'in_stock'
  ).length;
  const lowStockCount = books.filter(
    (b) => getStockStatus(b.stock, store.lowStockThreshold) === 'low_stock'
  ).length;
  const outOfStockCount = books.filter(
    (b) => getStockStatus(b.stock, store.lowStockThreshold) === 'out_of_stock'
  ).length;

  const newEnquiriesCount = enquiries.filter((e) => e.status === 'New').length;

  const inStockPct = totalBooks > 0 ? Math.round((inStockCount / totalBooks) * 100) : 0;
  const lowStockPct = totalBooks > 0 ? Math.round((lowStockCount / totalBooks) * 100) : 0;
  const outStockPct = totalBooks > 0 ? Math.max(0, 100 - inStockPct - lowStockPct) : 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Store overview"
        description={`Daily operations for ${store.name} · ${store.cityState}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => onNavigate('inventory')}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Adjust stock</span>
            </Button>
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              onClick={onAddBook}
            >
              <BookPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add a book</span>
            </Button>
          </>
        }
      />

      {/* Operational KPI Strip */}
      <section aria-label="Store operational summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('books')}
          className="rounded-lg border border-zinc-200 bg-white p-5 text-left hover:border-zinc-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-zinc-500">Total books in catalogue</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-900">
            {totalBooks}
          </p>
          <p className="mt-1 text-xs text-zinc-600 tabular-nums">
            {publishedCount} published · {totalBooks - publishedCount} draft
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="rounded-lg border border-zinc-200 bg-white p-5 text-left hover:border-zinc-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-zinc-500">Total units in stock</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-900">
            {totalUnits.toLocaleString('en-NG')}
          </p>
          <p className="mt-1 text-xs text-zinc-600">Across all shelf titles</p>
        </button>

        <button
          type="button"
          onClick={onViewLowStock}
          className="rounded-lg border border-zinc-200 bg-white p-5 text-left hover:border-zinc-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-zinc-500">Low & out-of-stock items</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {lowStockCount + outOfStockCount}
          </p>
          <p className="mt-1 text-xs text-zinc-600 tabular-nums">
            {lowStockCount} low (≤{store.lowStockThreshold}) · {outOfStockCount} out of stock
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('enquiries')}
          className="rounded-lg border border-zinc-200 bg-white p-5 text-left hover:border-zinc-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-zinc-500">New enquiries awaiting response</p>
          <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${palette.primaryText}`}>
            {newEnquiriesCount}
          </p>
          <p className="mt-1 text-xs text-zinc-600 tabular-nums">
            {enquiries.length} total enquiries in inbox
          </p>
        </button>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Inventory status + Quick actions */}
        <div className="space-y-6 lg:col-span-7">
          {/* Compact Inventory Status Visualisation */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  Inventory health
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Stock status across {totalBooks} catalogue titles (low-stock alert at ≤{store.lowStockThreshold} units)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className={`text-xs font-semibold ${palette.primaryText} hover:underline underline-offset-4 whitespace-nowrap cursor-pointer`}
              >
                Manage stock
              </button>
            </div>

            {/* Proportional stacked bar */}
            <div
              className="mt-4 flex h-3 w-full overflow-hidden rounded-sm bg-zinc-100"
              role="img"
              aria-label={`Inventory distribution: ${inStockCount} in stock, ${lowStockCount} low stock, ${outOfStockCount} out of stock`}
            >
              {inStockPct > 0 && (
                <div
                  style={{ width: `${inStockPct}%` }}
                  className="bg-emerald-700 transition-all"
                />
              )}
              {lowStockPct > 0 && (
                <div
                  style={{ width: `${lowStockPct}%` }}
                  className="bg-amber-500 transition-all"
                />
              )}
              {outStockPct > 0 && (
                <div
                  style={{ width: `${outStockPct}%` }}
                  className="bg-red-600 transition-all"
                />
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-4 border-t border-zinc-100 pt-4">
              <div>
                <p className="text-xs text-zinc-500">In stock</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-800">
                  {inStockCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Low stock</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-amber-700">
                  {lowStockCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Out of stock</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-red-700">
                  {outOfStockCount}
                </p>
              </div>
            </div>
          </section>

          {/* Quick Actions Area */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-semibold text-zinc-900">Quick actions</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Common tasks for keeping your shelves and enquiries up to date.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onAddBook}
                className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3 text-left hover:border-zinc-300 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <BookPlus className="h-4 w-4 text-zinc-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium text-zinc-900">Add a book</span>
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3 text-left hover:border-zinc-300 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Boxes className="h-4 w-4 text-zinc-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium text-zinc-900">Adjust stock</span>
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('enquiries')}
                className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3 text-left hover:border-zinc-300 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <MessageSquareText className="h-4 w-4 text-zinc-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium text-zinc-900">View enquiries</span>
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onPreviewStorefront}
                className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3 text-left hover:border-zinc-300 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <ExternalLink className="h-4 w-4 text-zinc-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium text-zinc-900">Preview storefront</span>
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {/* Right column: Storefront Status Card + Recent Activity */}
        <div className="space-y-6 lg:col-span-5">
          {/* Storefront Status Card */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-900">
                Public storefront
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    store.published ? 'text-emerald-700' : 'text-zinc-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{store.published ? 'Live & published' : 'Unpublished'}</span>
              </span>
            </div>

            <p className="mt-2 text-sm text-zinc-600">
              Share your storefront link on WhatsApp and social channels so readers can search what you stock.
            </p>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-[#F8F7F4] px-3 py-2.5">
              <span className="truncate font-mono text-xs text-zinc-800">
                shelfspace.app/{store.slug}
              </span>
              <button
                type="button"
                onClick={onCopyStoreUrl}
                className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-white hover:text-zinc-900 cursor-pointer shrink-0"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy link</span>
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button
                variant="primary"
                accentTheme={store.accentTheme}
                size="sm"
                onClick={onPreviewStorefront}
              >
                <span>Open storefront</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('settings')}
              >
                Edit store details
              </Button>
            </div>
          </section>

          {/* Recent Activity List */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-semibold text-zinc-900">Recent activity</h2>
            <ul className="mt-4 divide-y divide-zinc-100">
              {activities.slice(0, 5).map((act) => (
                <li key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-zinc-900">{act.title}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span>{act.detail}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{act.timestamp}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
