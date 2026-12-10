import React, { useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Info,
  MessageCircle,
  Search,
} from 'lucide-react';
import {
  CustomerEnquiry,
  EnquiryStatus,
  StoreProfile,
} from '../../types/bookstore';
import { buildWhatsAppUrl, formatShortDate } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS, PageHeader } from '../ui/Common';
import { Drawer } from '../ui/Overlay';
import { EnquiryStatusLabel } from '../ui/StatusLabel';

interface EnquiriesScreenProps {
  store: StoreProfile;
  enquiries: CustomerEnquiry[];
  onUpdateStatus: (enquiryId: string, status: EnquiryStatus, notes?: string) => void;
  onNotify: (msg: string) => void;
}

const STATUS_OPTIONS: EnquiryStatus[] = ['New', 'Contacted', 'Fulfilled', 'Closed'];

export const EnquiriesScreen: React.FC<EnquiriesScreenProps> = ({
  store,
  enquiries,
  onUpdateStatus,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | EnquiryStatus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === selectedId) ?? null,
    [enquiries, selectedId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (q) {
        const match =
          (item.customerName?.toLowerCase().includes(q) ?? false) ||
          item.contactNumber.toLowerCase().includes(q) ||
          item.requestedBooks.some((b) => b.toLowerCase().includes(q)) ||
          item.message.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [enquiries, search, statusFilter]);

  const openEnquiry = (item: CustomerEnquiry) => {
    setSelectedId(item.id);
    setNotesDraft(item.notes ?? '');
    const bookList = item.requestedBooks.join(', ');
    setReplyDraft(
      `Hello ${item.customerName || 'there'}, thank you for contacting ${store.name}. Regarding "${bookList}" — yes, we can confirm availability for you. Would you prefer pickup at ${store.cityState} or dispatch delivery?`
    );
  };

  const handleCopyReply = async () => {
    try {
      await navigator.clipboard.writeText(replyDraft);
      onNotify('Reply message copied to clipboard.');
    } catch {
      onNotify('Copy ready — select and copy the message above.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer enquiries"
        description="Track book requests from your storefront and continue conversations in WhatsApp."
      />

      {/* Explicit non-sync notice */}
      <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
        <p>
          Clicking <strong>Open WhatsApp</strong> opens WhatsApp with a prefilled reply to the customer. Ongoing WhatsApp chats are not automatically synchronised back into this inbox.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-zinc-100 p-1">
          {(['All', ...STATUS_OPTIONS] as const).map((st) => {
            const count =
              st === 'All'
                ? enquiries.length
                : enquiries.filter((e) => e.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search enquiries"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or book..."
            className={`${INPUT_BASE_CLASS} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-zinc-900">
            No enquiries match this filter
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Customer enquiries from your public storefront will appear here.
          </p>
          <div className="mt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setStatusFilter('All');
                setSearch('');
              }}
            >
              Show all enquiries
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white divide-y divide-zinc-200">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openEnquiry(item)}
              className="w-full p-4 sm:px-6 sm:py-4 text-left hover:bg-zinc-50/80 transition-colors cursor-pointer block"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">
                      {item.customerName || 'Walk-in / Storefront Visitor'}
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-xs text-zinc-600">
                      {item.contactNumber}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-zinc-800">
                    Requested: {item.requestedBooks.join(', ')}
                  </p>
                  <p className="line-clamp-2 text-sm text-zinc-600">
                    {item.message}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <EnquiryStatusLabel status={item.status} />
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {formatShortDate(item.date)}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Enquiry Detail Drawer */}
      <Drawer
        open={Boolean(selectedEnquiry)}
        onClose={() => setSelectedId(null)}
        title={selectedEnquiry?.customerName || 'Customer enquiry'}
        subtitle={
          selectedEnquiry
            ? `${selectedEnquiry.contactNumber} · ${formatShortDate(selectedEnquiry.date)}`
            : undefined
        }
      >
        {selectedEnquiry && (
          <div className="space-y-6">
            {/* Status selector */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-600">
                Enquiry status
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STATUS_OPTIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      onUpdateStatus(selectedEnquiry.id, st, notesDraft)
                    }
                    className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      selectedEnquiry.status === st
                        ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Requested books & customer message */}
            <div className="rounded-md border border-zinc-200 bg-[#F8F7F4] p-4 space-y-2">
              <p className="text-xs font-medium text-zinc-500">
                Requested book(s)
              </p>
              <ul className="list-disc pl-4 text-sm font-medium text-zinc-900 space-y-0.5">
                {selectedEnquiry.requestedBooks.map((bookTitle, idx) => (
                  <li key={idx}>{bookTitle}</li>
                ))}
              </ul>
              <div className="border-t border-zinc-200 pt-2.5 mt-2.5">
                <p className="text-xs font-medium text-zinc-500">
                  Customer message
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-800">
                  {selectedEnquiry.message}
                </p>
              </div>
            </div>

            {/* WhatsApp Reply Section */}
            <div className="space-y-3 border-t border-zinc-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Continue on WhatsApp
                </h3>
                <button
                  type="button"
                  onClick={handleCopyReply}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy message</span>
                </button>
              </div>

              <FormField
                label="Prefilled WhatsApp message"
                htmlFor="enq-wa-reply"
                helperText="Opens WhatsApp externally with this reply prefilled. Not synced automatically."
              >
                <textarea
                  id="enq-wa-reply"
                  rows={4}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={buildWhatsAppUrl(selectedEnquiry.contactNumber, replyDraft)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (selectedEnquiry.status === 'New') {
                      onUpdateStatus(selectedEnquiry.id, 'Contacted', notesDraft);
                    }
                    onNotify('Opening WhatsApp with prefilled reply.');
                  }}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-[#14532D] px-4 text-sm font-medium text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Open WhatsApp</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Internal Owner Note */}
            <div className="space-y-2 border-t border-zinc-200 pt-5">
              <FormField label="Internal store note" htmlFor="enq-note" optionalTag>
                <textarea
                  id="enq-note"
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Quoted ₦1,500 dispatch to Maitama"
                />
              </FormField>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onUpdateStatus(
                    selectedEnquiry.id,
                    selectedEnquiry.status,
                    notesDraft
                  );
                  onNotify('Enquiry note saved.');
                }}
              >
                Save note
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
