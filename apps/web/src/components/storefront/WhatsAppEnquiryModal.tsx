import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle } from 'lucide-react';
import { Book, StoreProfile } from '../../types/bookstore';
import { ACCENT_THEMES, buildWhatsAppUrl, formatNaira } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS } from '../ui/Common';
import { Modal } from '../ui/Overlay';

interface WhatsAppEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  store: StoreProfile;
  book: Book | null; // null = general store enquiry
  onLogEnquiry: (payload: {
    customerName?: string;
    contactNumber: string;
    message: string;
    book: Book | null;
  }) => void;
}

export const WhatsAppEnquiryModal: React.FC<WhatsAppEnquiryModalProps> = ({
  open,
  onClose,
  store,
  book,
  onLogEnquiry,
}) => {
  const palette = ACCENT_THEMES[store.accentTheme];
  const [customerName, setCustomerName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    if (book) {
      const stockNote =
        book.stock > 0
          ? `listed at ${formatNaira(book.priceNgn)}`
          : `currently showing out of stock`;
      setMessage(
        `Hello ${store.name}, I saw "${book.title}" by ${book.authors} (${stockNote}) on your Shelfspace storefront. Is it available for pickup or delivery?`
      );
    } else {
      setMessage(
        `Hello ${store.name}, I am browsing your Shelfspace storefront and would like to ask about book availability.`
      );
    }
  }, [open, book, store.name]);

  const waUrl = buildWhatsAppUrl(store.whatsapp, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleContinue = () => {
    onLogEnquiry({
      customerName: customerName.trim() || undefined,
      contactNumber: contactNumber.trim() || 'WhatsApp Visitor',
      message: message.trim(),
      book,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enquire on WhatsApp"
      description={`Continue directly with ${store.name} (${store.whatsapp})`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {book && (
          <div className="rounded-md border border-zinc-200 bg-[#F8F7F4] px-4 py-3">
            <p className="text-xs text-zinc-500">Book selected</p>
            <p className="mt-0.5 font-serif text-sm font-semibold text-zinc-900">
              {book.title}
            </p>
            <p className="mt-0.5 font-mono text-xs text-zinc-700 tabular-nums">
              {formatNaira(book.priceNgn)} ·{' '}
              {book.stock > 0 ? `${book.stock} in stock` : 'Ask about restock'}
            </p>
          </div>
        )}

        <FormField
          label="Prefilled WhatsApp message"
          htmlFor="wa-modal-msg"
          helperText="You can edit this message before opening WhatsApp."
        >
          <textarea
            id="wa-modal-msg"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className={INPUT_BASE_CLASS}
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Your name" htmlFor="wa-visitor-name" optionalTag>
            <input
              id="wa-visitor-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={INPUT_BASE_CLASS}
              placeholder="e.g. Zainab Musa"
            />
          </FormField>

          <FormField
            label="Your WhatsApp number"
            htmlFor="wa-visitor-phone"
            optionalTag
          >
            <input
              id="wa-visitor-phone"
              type="tel"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className={INPUT_BASE_CLASS}
              placeholder="+234 80..."
            />
          </FormField>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="secondary" size="sm" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span>Message copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy message</span>
              </>
            )}
          </Button>

          <div className="flex items-center gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleContinue}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium text-white transition-colors whitespace-nowrap ${palette.primaryBg} ${palette.primaryHover}`}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Continue to WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
};
