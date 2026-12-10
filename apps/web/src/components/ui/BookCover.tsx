import React from 'react';
import { BookCoverConfig } from '../../types/bookstore';

interface BookCoverProps {
  title: string;
  authors: string;
  category?: string;
  cover: BookCoverConfig;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({
  title,
  authors,
  category,
  cover,
  size = 'md',
  className = '',
}) => {
  const sizeClasses: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
    xs: 'w-10 h-14 rounded-[3px]',
    sm: 'w-14 h-20 rounded-[4px]',
    md: 'w-full aspect-[3/4] rounded-[5px]',
    lg: 'w-full max-w-[300px] aspect-[3/4] rounded-[6px]',
  };

  if (cover.customImageDataUrl) {
    return (
      <div
        className={`relative overflow-hidden border border-zinc-200 bg-zinc-100 shadow-xs ${sizeClasses[size]} ${className}`}
      >
        <img
          src={cover.customImageDataUrl}
          alt={`Cover of ${title}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[4%] bg-black/15"
        />
      </div>
    );
  }

  const isCompact = size === 'xs' || size === 'sm';
  const shortTitle = title.length > 46 && size === 'md' ? `${title.slice(0, 44)}…` : title;
  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      style={{ backgroundColor: cover.bg, color: cover.text }}
      className={`relative flex flex-col justify-between overflow-hidden select-none border border-black/10 shadow-xs ${sizeClasses[size]} ${className}`}
      aria-label={`Book cover for ${title}`}
    >
      {/* Subtle spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[6%] bg-black/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[6%] w-px bg-white/15"
      />

      {/* Style-specific geometric motif */}
      {cover.style === 'academic' && !isCompact && (
        <div
          aria-hidden="true"
          style={{ borderColor: cover.accent }}
          className="pointer-events-none absolute right-3 top-3 h-10 w-10 rounded-full border opacity-35"
        />
      )}
      {cover.style === 'editorial' && !isCompact && (
        <div
          aria-hidden="true"
          style={{ backgroundColor: cover.accent }}
          className="pointer-events-none absolute bottom-0 right-0 h-1.5 w-full opacity-85"
        />
      )}
      {cover.style === 'classic' && !isCompact && (
        <div
          aria-hidden="true"
          style={{ borderColor: cover.accent }}
          className="pointer-events-none absolute inset-2.5 border opacity-30"
        />
      )}

      {isCompact ? (
        <div className="flex h-full w-full items-center justify-center pl-1 pr-0.5">
          <span className="font-serif text-[11px] font-semibold tracking-tight opacity-95">
            {initials || 'BK'}
          </span>
        </div>
      ) : (
        <>
          <div className="relative z-10 pl-4 pr-3 pt-4">
            {category && (
              <p
                style={{ color: cover.accent }}
                className={`truncate font-sans font-medium tracking-wide opacity-90 ${
                  size === 'lg' ? 'text-[11px]' : 'text-[10px]'
                }`}
              >
                {category}
              </p>
            )}
            <div
              style={{ backgroundColor: cover.accent }}
              className="mt-1.5 h-[2px] w-7 opacity-80"
            />
          </div>

          <div className="relative z-10 flex-1 pl-4 pr-3 pt-3">
            <h4
              className={`font-serif font-semibold leading-snug tracking-tight ${
                size === 'lg'
                  ? 'text-xl sm:text-2xl line-clamp-5'
                  : 'text-[13px] sm:text-sm line-clamp-4'
              }`}
            >
              {shortTitle}
            </h4>
          </div>

          <div className="relative z-10 pl-4 pr-3 pb-4 pt-2">
            <p
              className={`truncate font-sans opacity-80 ${
                size === 'lg' ? 'text-xs' : 'text-[11px]'
              }`}
            >
              {authors}
            </p>
          </div>
        </>
      )}
    </div>
  );
};
