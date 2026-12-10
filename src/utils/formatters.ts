import { AccentTheme, StockStatus } from '../types/bookstore';

export function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function getStockStatus(stock: number, threshold: number): StockStatus {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= threshold) return 'low_stock';
  return 'in_stock';
}

export function getStockLabel(status: StockStatus): string {
  switch (status) {
    case 'in_stock':
      return 'In stock';
    case 'low_stock':
      return 'Low stock';
    case 'out_of_stock':
      return 'Out of stock';
  }
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export interface AccentPalette {
  name: string;
  primaryBg: string;
  primaryHover: string;
  primaryText: string;
  softBg: string;
  softBorder: string;
  ring: string;
  hex: string;
}

export const ACCENT_THEMES: Record<AccentTheme, AccentPalette> = {
  forest: {
    name: 'Deep Forest',
    primaryBg: 'bg-[#14532D]',
    primaryHover: 'hover:bg-[#166534]',
    primaryText: 'text-[#14532D]',
    softBg: 'bg-[#ECFDF5]',
    softBorder: 'border-[#BBF7D0]',
    ring: 'focus-visible:ring-[#14532D]',
    hex: '#14532D',
  },
  teal: {
    name: 'Muted Teal',
    primaryBg: 'bg-[#0F766E]',
    primaryHover: 'hover:bg-[#115E59]',
    primaryText: 'text-[#0F766E]',
    softBg: 'bg-[#F0FDFA]',
    softBorder: 'border-[#99F6E4]',
    ring: 'focus-visible:ring-[#0F766E]',
    hex: '#0F766E',
  },
  slate: {
    name: 'Ink Slate',
    primaryBg: 'bg-[#1E293B]',
    primaryHover: 'hover:bg-[#334155]',
    primaryText: 'text-[#1E293B]',
    softBg: 'bg-[#F1F5F9]',
    softBorder: 'border-[#CBD5E1]',
    ring: 'focus-visible:ring-[#1E293B]',
    hex: '#1E293B',
  },
  burgundy: {
    name: 'Bookcloth Burgundy',
    primaryBg: 'bg-[#7F1D1D]',
    primaryHover: 'hover:bg-[#991B1B]',
    primaryText: 'text-[#7F1D1D]',
    softBg: 'bg-[#FEF2F2]',
    softBorder: 'border-[#FECACA]',
    ring: 'focus-visible:ring-[#7F1D1D]',
    hex: '#7F1D1D',
  },
};

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
