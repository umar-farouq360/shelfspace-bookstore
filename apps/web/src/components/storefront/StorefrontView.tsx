import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  GraduationCap,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  X,
} from 'lucide-react';
import {
  Book,
  BookAudience,
  StorefrontPage,
  StoreProfile,
} from '../../types/bookstore';
import {
  ACCENT_THEMES,
  formatNaira,
  getStockStatus,
} from '../../utils/formatters';
import { BookCover } from '../ui/BookCover';
import { Button } from '../ui/Button';
import { INPUT_BASE_CLASS } from '../ui/Common';
import { StorefrontBookCard } from './StorefrontBookCard';
import { WhatsAppEnquiryModal } from './WhatsAppEnquiryModal';

interface StorefrontViewProps {
  store: StoreProfile;
  books: Book[];
  isOwnerPreview: boolean;
  initialBookId?: string | null;
  onBackToWorkspace: () => void;
  onGoToSettings: () => void;
  onLogEnquiry: (payload: {
    customerName?: string;
    contactNumber: string;
    message: string;
    book: Book | null;
  }) => void;
}

type PriceFilter = 'all' | 'under_5k' | '5k_15k' | 'above_15k';
type SortMode = 'relevance' | 'newest' | 'price_asc' | 'price_desc';

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  store,
  books,
  isOwnerPreview,
  initialBookId,
  onBackToWorkspace,
  onGoToSettings,
  onLogEnquiry,
}) => {
  const palette = ACCENT_THEMES[store.accentTheme];

  const [page, setPage] = useState<StorefrontPage>(
    initialBookId ? 'book-detail' : 'home'
  );
  const [selectedBookId, setSelectedBookId] = useState<string | null>(
    initialBookId ?? null
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewUnpublishedAnyway, setPreviewUnpublishedAnyway] = useState(false);

  // Catalogue search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [audienceFilter, setAudienceFilter] = useState<'All' | BookAudience>('All');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('relevance');

  // WhatsApp modal state
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waTargetBook, setWaTargetBook] = useState<Book | null>(null);

  const publishedBooks = useMemo(
    () => books.filter((b) => b.visibility === 'Published'),
    [books]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, { count: number; audience: BookAudience }>();
    publishedBooks.forEach((b) => {
      const existing = map.get(b.category);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(b.category, { count: 1, audience: b.audience });
      }
    });
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      count: info.count,
      audience: info.audience,
    }));
  }, [publishedBooks]);

  const featuredBooks = useMemo(() => {
    const explicit = publishedBooks.filter((b) => b.featured);
    return (explicit.length >= 4 ? explicit : publishedBooks).slice(0, 4);
  }, [publishedBooks]);

  const newArrivals = useMemo(() => {
    return [...publishedBooks]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 4);
  }, [publishedBooks]);

  const filteredCatalogue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = publishedBooks.filter((b) => {
      if (q) {
        const match =
          b.title.toLowerCase().includes(q) ||
          b.authors.toLowerCase().includes(q) ||
          (b.isbn?.toLowerCase().includes(q) ?? false) ||
          (b.subjectOrCourse?.toLowerCase().includes(q) ?? false);
        if (!match) return false;
      }
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (audienceFilter !== 'All' && b.audience !== audienceFilter) return false;
      if (inStockOnly && b.stock <= 0) return false;
      if (priceFilter === 'under_5k' && b.priceNgn >= 5000) return false;
      if (priceFilter === '5k_15k' && (b.priceNgn < 5000 || b.priceNgn > 15000))
        return false;
      if (priceFilter === 'above_15k' && b.priceNgn <= 15000) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortMode === 'price_asc') return a.priceNgn - b.priceNgn;
      if (sortMode === 'price_desc') return b.priceNgn - a.priceNgn;
      // relevance: featured first, then in-stock
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.stock - a.stock;
    });
  }, [
    publishedBooks,
    searchQuery,
    selectedCategory,
    audienceFilter,
    inStockOnly,
    priceFilter,
    sortMode,
  ]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? null,
    [books, selectedBookId]
  );

  const openBookDetail = (bookId: string) => {
    setSelectedBookId(bookId);
    setPage('book-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCatalogueWithCategory = (cat: string) => {
    setSelectedCategory(cat);
    setPage('catalogue');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage('catalogue');
  };

  const openWhatsAppFor = (book: Book | null) => {
    setWaTargetBook(book);
    setWaModalOpen(true);
  };

  // Unpublished store screen
  if (!store.published && !previewUnpublishedAnyway) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
        {isOwnerPreview && (
          <div className="border-b border-zinc-200 bg-zinc-900 px-4 py-2 text-xs text-white flex items-center justify-between gap-4">
            <span className="truncate">
              Owner preview · <span className="font-mono">shelfspace.app/{store.slug}</span>
            </span>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="font-medium text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back to workspace
            </button>
          </div>
        )}
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-zinc-200 bg-white p-8 text-center space-y-4">
            <p className="font-serif text-xl font-semibold text-zinc-900">
              {store.name} is currently unpublished
            </p>
            <p className="text-sm text-zinc-600">
              Your public storefront is hidden from customers right now. You can publish it anytime from Store Settings.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {isOwnerPreview && (
                <>
                  <Button variant="secondary" onClick={onGoToSettings}>
                    Go to Settings
                  </Button>
                  <Button
                    variant="primary"
                    accentTheme={store.accentTheme}
                    onClick={() => setPreviewUnpublishedAnyway(true)}
                  >
                    Preview anyway
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900 flex flex-col">
      {/* Slim Owner Preview Bar (only shown when switching from owner workspace) */}
      {isOwnerPreview && (
        <div className="border-b border-zinc-800 bg-zinc-900 px-4 py-2 text-xs text-zinc-200">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <span className="truncate">
              Storefront preview ·{' '}
              <span className="font-mono text-zinc-400">
                shelfspace.app/{store.slug}
              </span>
              {!store.published && ' (Unpublished draft preview)'}
            </span>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-1.5 font-medium text-white hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to workspace</span>
            </button>
          </div>
        </div>
      )}

      {/* Storefront Top Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FAF8F5]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Store Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setPage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-serif text-lg font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {store.name}
          </button>

          {/* Zone 2: 4 concise nav links */}
          <nav
            aria-label="Storefront navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
          >
            {[
              { id: 'home', label: 'Home' },
              { id: 'catalogue', label: 'All Books' },
              { id: 'categories', label: 'Categories' },
              { id: 'about', label: 'About / Contact' },
            ].map((item) => {
              const active =
                page === item.id ||
                (page === 'book-detail' && item.id === 'catalogue');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPage(item.id as StorefrontPage);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`whitespace-nowrap shrink-0 underline-offset-8 transition-colors cursor-pointer ${
                    active
                      ? 'text-zinc-950 underline'
                      : 'hover:text-zinc-950 hover:underline'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action + mobile menu button */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              accentTheme={store.accentTheme}
              size="sm"
              onClick={() => openWhatsAppFor(null)}
              className="hidden sm:inline-flex"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WhatsApp store</span>
            </Button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle storefront menu"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-800 md:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden space-y-1">
            {[
              { id: 'home', label: 'Home' },
              { id: 'catalogue', label: 'All Books' },
              { id: 'categories', label: 'Categories' },
              { id: 'about', label: 'About / Contact' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id as StorefrontPage);
                  setMobileMenuOpen(false);
                }}
                className="block w-full rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2">
              <Button
                variant="primary"
                accentTheme={store.accentTheme}
                className="w-full"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openWhatsAppFor(null);
                }}
              >
                <MessageCircle className="h-4 w-4" />
                <span>Message on WhatsApp</span>
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HOME PAGE */}
        {page === 'home' && (
          <div>
            {/* Editorial Store Hero */}
            <section className="border-b border-zinc-200 bg-white">
              <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                  <div className="lg:col-span-8 space-y-5">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md font-serif text-base font-semibold text-white ${palette.primaryBg}`}
                      >
                        {store.initials}
                      </div>
                      <div className="text-xs text-zinc-600 flex flex-wrap items-center gap-2">
                        <span className="font-medium text-zinc-900">
                          {store.cityState}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{store.openingHours}</span>
                      </div>
                    </div>

                    <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl lg:text-[42px] lg:leading-[1.15] [text-wrap:balance]">
                      {store.name}
                    </h1>

                    <p className="max-w-2xl text-base leading-relaxed text-zinc-600">
                      {store.description}
                    </p>

                    {/* Prominent Search Bar */}
                    <form
                      onSubmit={handleHeroSearch}
                      className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:max-w-xl"
                    >
                      <div className="relative flex-1">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label="Search books, authors or ISBN"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search books, authors or ISBN"
                          className="h-11 w-full rounded-md border border-zinc-300 bg-[#FAF8F5] pl-10 pr-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-zinc-900"
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        accentTheme={store.accentTheme}
                        size="lg"
                      >
                        Search catalogue
                      </Button>
                    </form>
                  </div>

                  {/* Store contact snapshot */}
                  <div className="lg:col-span-4 rounded-lg border border-zinc-200 bg-[#FAF8F5] p-5 space-y-3 text-sm">
                    <div className="flex items-start gap-2.5 text-zinc-700">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                      <span>{store.address || store.cityState}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-700">
                      <Clock className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                      <span>{store.openingHours}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-700">
                      <Phone className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                      <a
                        href={`tel:${store.phone}`}
                        className="font-mono text-xs hover:underline"
                      >
                        {store.phone}
                      </a>
                    </div>
                    {store.storeNotice && (
                      <p className="border-t border-zinc-200 pt-2.5 text-xs text-zinc-600">
                        {store.storeNotice}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Section 1: Featured Books */}
            <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
              <div className="mb-6 flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-zinc-900">
                    Featured books
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Popular reading and essential study titles currently highlighted on our shelves.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPage('catalogue')}
                  className={`inline-flex items-center gap-1 text-sm font-semibold ${palette.primaryText} hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer`}
                >
                  <span>Browse all ({publishedBooks.length})</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-5 sm:gap-6 lg:grid-cols-4">
                {featuredBooks.map((book) => (
                  <StorefrontBookCard
                    key={book.id}
                    book={book}
                    store={store}
                    onSelect={openBookDetail}
                  />
                ))}
              </div>
            </section>

            {/* Section 2: Browse Categories */}
            <section className="border-y border-zinc-200 bg-white">
              <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                <div className="mb-6 flex items-baseline justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-zinc-900">
                      Browse categories
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      Explore general reading or jump straight to textbooks and exam prep.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPage('categories')}
                    className="text-sm font-medium text-zinc-700 hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                  >
                    All categories
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {categoryCounts.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => openCatalogueWithCategory(cat.name)}
                      className="flex items-center justify-between rounded-md border border-zinc-200 bg-[#FAF8F5] px-4 py-3.5 text-left hover:border-zinc-400 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900">
                          {cat.name}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {cat.audience} · {cat.count}{' '}
                          {cat.count === 1 ? 'title' : 'titles'}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 3: New Arrivals */}
            <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
              <div className="mb-6 flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-zinc-900">
                    New arrivals
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Recently added books and updated exam editions in stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSortMode('newest');
                    setPage('catalogue');
                  }}
                  className="text-sm font-medium text-zinc-700 hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  View newest
                </button>
              </div>

              <div className="grid grid-cols-2 gap-5 sm:gap-6 lg:grid-cols-4">
                {newArrivals.map((book) => (
                  <StorefrontBookCard
                    key={book.id}
                    book={book}
                    store={store}
                    onSelect={openBookDetail}
                  />
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ALL BOOKS / CATALOGUE PAGE */}
        {page === 'catalogue' && (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
            <div>
              <h1 className="font-serif text-3xl font-semibold text-zinc-900">
                All books
              </h1>
              <p className="mt-1 text-sm text-zinc-600">
                Search our live shelf inventory and enquire directly on WhatsApp to reserve or order.
              </p>
            </div>

            {/* Search & Filters */}
            <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-4">
              <div className="grid gap-3 lg:grid-cols-12">
                <div className="relative lg:col-span-5">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search books, authors or ISBN"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search books, authors or ISBN"
                    className={`${INPUT_BASE_CLASS} pl-9`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
                  <select
                    aria-label="Filter by book type"
                    value={audienceFilter}
                    onChange={(e) =>
                      setAudienceFilter(e.target.value as 'All' | BookAudience)
                    }
                    className={INPUT_BASE_CLASS}
                  >
                    <option value="All">All types</option>
                    <option value="General">General reading</option>
                    <option value="Academic">Academic & textbooks</option>
                  </select>

                  <select
                    aria-label="Filter by price range"
                    value={priceFilter}
                    onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
                    className={INPUT_BASE_CLASS}
                  >
                    <option value="all">Any price</option>
                    <option value="under_5k">Under ₦5,000</option>
                    <option value="5k_15k">₦5,000 – ₦15,000</option>
                    <option value="above_15k">Above ₦15,000</option>
                  </select>

                  <select
                    aria-label="Sort catalogue"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className={`${INPUT_BASE_CLASS} col-span-2 sm:col-span-1`}
                  >
                    <option value="relevance">Sort: Relevance</option>
                    <option value="newest">Sort: Newest</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>
                </div>
              </div>

              {/* Category Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selectedCategory === 'All'
                      ? `${palette.primaryBg} text-white`
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  All categories
                </button>
                {categoryCounts.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedCategory === cat.name
                        ? `${palette.primaryBg} text-white`
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                <div className="flex items-center gap-4">
                  <span>
                    <strong className="font-mono tabular-nums text-zinc-900">
                      {filteredCatalogue.length}
                    </strong>{' '}
                    {filteredCatalogue.length === 1 ? 'book found' : 'books found'}
                  </span>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
                    />
                    <span>In stock only</span>
                  </label>
                </div>

                {(searchQuery ||
                  selectedCategory !== 'All' ||
                  audienceFilter !== 'All' ||
                  priceFilter !== 'all' ||
                  inStockOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setAudienceFilter('All');
                      setPriceFilter('all');
                      setInStockOnly(false);
                    }}
                    className={`font-medium ${palette.primaryText} hover:underline cursor-pointer`}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </div>

            {filteredCatalogue.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 bg-white px-6 py-14 text-center space-y-3">
                <h2 className="font-serif text-xl font-semibold text-zinc-900">
                  No books matched your search
                </h2>
                <p className="mx-auto max-w-md text-sm text-zinc-600">
                  Can’t find a specific textbook or title on the list? Message us on WhatsApp — we often source titles directly from publishers.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setAudienceFilter('All');
                      setPriceFilter('all');
                      setInStockOnly(false);
                    }}
                  >
                    Clear filters
                  </Button>
                  <Button
                    variant="primary"
                    accentTheme={store.accentTheme}
                    onClick={() => openWhatsAppFor(null)}
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Ask store on WhatsApp</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
                {filteredCatalogue.map((book) => (
                  <StorefrontBookCard
                    key={book.id}
                    book={book}
                    store={store}
                    onSelect={openBookDetail}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* CATEGORIES PAGE */}
        {page === 'categories' && (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
            <div>
              <h1 className="font-serif text-3xl font-semibold text-zinc-900">
                Categories
              </h1>
              <p className="mt-1 text-sm text-zinc-600">
                Browse {store.name} by general interest or academic level.
              </p>
            </div>

            <div className="grid gap-8 md:grid-cols-2">
              <div className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="font-serif text-xl font-semibold text-zinc-900">
                  General reading
                </h2>
                <div className="divide-y divide-zinc-100">
                  {categoryCounts
                    .filter((c) => c.audience === 'General')
                    .map((cat) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => openCatalogueWithCategory(cat.name)}
                        className="flex w-full items-center justify-between py-3 text-left hover:text-zinc-950 cursor-pointer"
                      >
                        <span className="text-sm font-medium text-zinc-800">
                          {cat.name}
                        </span>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {cat.count} {cat.count === 1 ? 'book' : 'books'} →
                        </span>
                      </button>
                    ))}
                </div>
              </div>

              <div className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="font-serif text-xl font-semibold text-zinc-900">
                  Academic & educational
                </h2>
                <div className="divide-y divide-zinc-100">
                  {categoryCounts
                    .filter((c) => c.audience === 'Academic')
                    .map((cat) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => openCatalogueWithCategory(cat.name)}
                        className="flex w-full items-center justify-between py-3 text-left hover:text-zinc-950 cursor-pointer"
                      >
                        <span className="text-sm font-medium text-zinc-800">
                          {cat.name}
                        </span>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {cat.count} {cat.count === 1 ? 'book' : 'books'} →
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ABOUT / CONTACT PAGE */}
        {page === 'about' && (
          <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
            <div>
              <h1 className="font-serif text-3xl font-semibold text-zinc-900">
                About {store.name}
              </h1>
              <p className="mt-2 text-base leading-relaxed text-zinc-600">
                {store.description}
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-zinc-900">
                  Visit our bookshop
                </h2>
                <div className="space-y-3 text-sm text-zinc-700">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                    <div>
                      <p className="font-medium text-zinc-900">{store.cityState}</p>
                      {store.address && <p className="text-zinc-600">{store.address}</p>}
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                    <p>{store.openingHours}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-zinc-900">
                  Order or enquire directly
                </h2>
                <p className="text-sm text-zinc-600">
                  Send us a message on WhatsApp to check shelf availability, reserve copies for pickup, or arrange rider delivery.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Button
                    variant="primary"
                    accentTheme={store.accentTheme}
                    onClick={() => openWhatsAppFor(null)}
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Enquire on WhatsApp</span>
                  </Button>
                  <a
                    href={`tel:${store.phone}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                  >
                    <Phone className="h-4 w-4" />
                    <span>Call {store.phone}</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* BOOK DETAIL VIEW */}
        {page === 'book-detail' && activeBook && (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <button
              type="button"
              onClick={() => setPage('catalogue')}
              className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-950 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to all books</span>
            </button>

            <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
              {/* Sticky Left Cover */}
              <div className="lg:col-span-5 lg:sticky lg:top-24">
                <div className="flex justify-center rounded-lg border border-zinc-200 bg-[#F2EFE9] p-8 sm:p-12">
                  <BookCover
                    title={activeBook.title}
                    authors={activeBook.authors}
                    category={activeBook.category}
                    cover={activeBook.cover}
                    size="lg"
                  />
                </div>
              </div>

              {/* Contiguous Details & Enquiry Module */}
              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-2 border-b border-zinc-200 pb-6">
                  <p className="text-xs font-medium text-zinc-500">
                    {activeBook.category}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    {activeBook.audience}
                    {activeBook.format ? ` · ${activeBook.format}` : ''}
                    {activeBook.condition ? ` · ${activeBook.condition}` : ''}
                  </p>

                  <h1 className="font-serif text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl [text-wrap:balance]">
                    {activeBook.title}
                  </h1>

                  <p className="text-base text-zinc-700">
                    By <span className="font-medium text-zinc-900">{activeBook.authors}</span>
                  </p>

                  <div className="flex flex-wrap items-baseline gap-4 pt-3">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-zinc-950">
                      {formatNaira(activeBook.priceNgn)}
                    </span>
                    {(() => {
                      const st = getStockStatus(
                        activeBook.stock,
                        store.lowStockThreshold
                      );
                      if (st === 'in_stock') {
                        return (
                          <span className="text-sm font-medium text-emerald-800">
                            In stock ({activeBook.stock} copies available)
                          </span>
                        );
                      }
                      if (st === 'low_stock') {
                        return (
                          <span className="text-sm font-medium text-amber-700">
                            Low stock — only {activeBook.stock} left
                          </span>
                        );
                      }
                      return (
                        <span className="text-sm font-medium text-red-700">
                          Currently out of stock — enquire for restock
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="primary"
                    accentTheme={store.accentTheme}
                    size="lg"
                    onClick={() => openWhatsAppFor(activeBook)}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Enquire on WhatsApp</span>
                  </Button>

                  <a
                    href={`tel:${store.phone}`}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>Call bookstore</span>
                  </a>
                </div>

                {activeBook.description && (
                  <div className="space-y-2 pt-2">
                    <h2 className="text-sm font-semibold text-zinc-900">
                      About this book
                    </h2>
                    <p className="text-sm leading-relaxed text-zinc-700">
                      {activeBook.description}
                    </p>
                  </div>
                )}

                {/* Conditional Academic Details */}
                {activeBook.audience === 'Academic' && (
                  <div className="rounded-lg border border-zinc-200 bg-white p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                      <GraduationCap className="h-4 w-4 text-zinc-600" aria-hidden="true" />
                      <span>Academic & curriculum details</span>
                    </div>
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      {activeBook.subjectOrCourse && (
                        <div>
                          <dt className="text-xs text-zinc-500">Subject / course</dt>
                          <dd className="font-medium text-zinc-900">
                            {activeBook.subjectOrCourse}
                          </dd>
                        </div>
                      )}
                      {activeBook.educationLevel && (
                        <div>
                          <dt className="text-xs text-zinc-500">Education level</dt>
                          <dd className="font-medium text-zinc-900">
                            {activeBook.educationLevel}
                          </dd>
                        </div>
                      )}
                      {activeBook.classOrYear && (
                        <div>
                          <dt className="text-xs text-zinc-500">Class / year</dt>
                          <dd className="font-medium text-zinc-900">
                            {activeBook.classOrYear}
                          </dd>
                        </div>
                      )}
                      {activeBook.curriculumRelevance && (
                        <div>
                          <dt className="text-xs text-zinc-500">
                            Curriculum / exam relevance
                          </dt>
                          <dd className="font-medium text-zinc-900">
                            {activeBook.curriculumRelevance}
                          </dd>
                        </div>
                      )}
                      {activeBook.edition && (
                        <div>
                          <dt className="text-xs text-zinc-500">Edition</dt>
                          <dd className="font-medium text-zinc-900">
                            {activeBook.edition}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {/* Bibliographic Metadata */}
                <dl className="grid gap-4 border-t border-zinc-200 pt-5 text-sm sm:grid-cols-3">
                  {activeBook.publisher && (
                    <div>
                      <dt className="text-xs text-zinc-500">Publisher</dt>
                      <dd className="mt-0.5 font-medium text-zinc-900">
                        {activeBook.publisher}
                      </dd>
                    </div>
                  )}
                  {activeBook.isbn && (
                    <div>
                      <dt className="text-xs text-zinc-500">ISBN</dt>
                      <dd className="mt-0.5 font-mono text-xs text-zinc-900">
                        {activeBook.isbn}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-zinc-500">Pickup & delivery</dt>
                    <dd className="mt-0.5 text-zinc-700">{store.cityState}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Storefront Footer */}
      <footer className="mt-16 border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-serif text-base font-semibold text-zinc-900">
              {store.name}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              {store.address ? `${store.address} · ` : ''}
              {store.cityState} · {store.openingHours}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600">
            <a href={`tel:${store.phone}`} className="hover:text-zinc-900 font-mono">
              {store.phone}
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openWhatsAppFor(null)}
              className="font-medium text-zinc-900 hover:underline cursor-pointer"
            >
              WhatsApp: {store.whatsapp}
            </button>
            {!isOwnerPreview && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onBackToWorkspace}
                  className="font-medium text-zinc-600 hover:text-zinc-900 hover:underline cursor-pointer"
                >
                  Store owner sign in
                </button>
              </>
            )}
          </div>
        </div>
      </footer>

      <WhatsAppEnquiryModal
        open={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        store={store}
        book={waTargetBook}
        onLogEnquiry={onLogEnquiry}
      />
    </div>
  );
};
