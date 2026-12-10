import React from 'react';
import { Book, StoreProfile } from '../../types/bookstore';
import { formatNaira, getStockStatus } from '../../utils/formatters';
import { BookCover } from '../ui/BookCover';

interface StorefrontBookCardProps {
  book: Book;
  store: StoreProfile;
  onSelect: (bookId: string) => void;
}

export const StorefrontBookCard: React.FC<StorefrontBookCardProps> = ({
  book,
  store,
  onSelect,
}) => {
  const status = getStockStatus(book.stock, store.lowStockThreshold);

  const availabilityText =
    status === 'in_stock'
      ? 'In stock'
      : status === 'low_stock'
      ? `Only ${book.stock} left`
      : 'Out of stock';

  const availabilityClass =
    status === 'in_stock'
      ? 'text-emerald-800'
      : status === 'low_stock'
      ? 'text-amber-700'
      : 'text-zinc-500';

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => onSelect(book.id)}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-md cursor-pointer"
      >
        <div className="w-full rounded-md bg-[#F2EFE9] p-5 transition-transform duration-200 group-hover:-translate-y-0.5">
          <div className="mx-auto max-w-[170px]">
            <BookCover
              title={book.title}
              authors={book.authors}
              category={book.category}
              cover={book.cover}
              size="md"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-1 flex-col justify-between space-y-2">
          <div>
            <p className="text-[11px] font-medium tracking-wide text-zinc-500 truncate">
              {book.category}
              {book.audience === 'Academic' && book.classOrYear
                ? ` · ${book.classOrYear}`
                : ''}
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold leading-snug text-zinc-900 group-hover:underline underline-offset-4 line-clamp-2">
              {book.title}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-600 truncate">
              {book.authors}
            </p>
          </div>

          <div className="flex items-baseline justify-between gap-2 pt-1">
            <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900">
              {formatNaira(book.priceNgn)}
            </span>
            <span className={`text-xs font-medium whitespace-nowrap ${availabilityClass}`}>
              {availabilityText}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
};
