import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import { BookVisibility, EnquiryStatus, StockStatus } from '../../types/bookstore';
import { getStockLabel } from '../../utils/formatters';

export const StockStatusLabel: React.FC<{ status: StockStatus; quantity?: number }> = ({
  status,
  quantity,
}) => {
  const config: Record<
    StockStatus,
    { icon: React.ReactNode; textClass: string }
  > = {
    in_stock: {
      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      textClass: 'text-emerald-800',
    },
    low_stock: {
      icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      textClass: 'text-amber-700',
    },
    out_of_stock: {
      icon: <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      textClass: 'text-red-700',
    },
  };

  const current = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${current.textClass}`}>
      {current.icon}
      <span>
        {getStockLabel(status)}
        {typeof quantity === 'number' ? ` (${quantity})` : ''}
      </span>
    </span>
  );
};

export const VisibilityLabel: React.FC<{ visibility: BookVisibility }> = ({ visibility }) => {
  if (visibility === 'Published') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap">
        <Eye className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
        <span>Published</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 whitespace-nowrap">
      <EyeOff className="h-3.5 w-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
      <span>Draft</span>
    </span>
  );
};

export const EnquiryStatusLabel: React.FC<{ status: EnquiryStatus }> = ({ status }) => {
  const map: Record<EnquiryStatus, { icon: React.ReactNode; cls: string }> = {
    New: {
      icon: <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      cls: 'text-emerald-800 font-semibold',
    },
    Contacted: {
      icon: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      cls: 'text-amber-700 font-medium',
    },
    Fulfilled: {
      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      cls: 'text-zinc-700 font-medium',
    },
    Closed: {
      icon: <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
      cls: 'text-zinc-500 font-medium',
    },
  };

  const entry = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${entry.cls}`}>
      {entry.icon}
      <span>{status}</span>
    </span>
  );
};
