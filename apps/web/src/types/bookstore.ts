export type StoreType = 'General' | 'Academic/Educational' | 'Both';
export type BookAudience = 'General' | 'Academic';
export type BookVisibility = 'Published' | 'Draft';
export type EducationLevel =
  | 'Primary'
  | 'Secondary'
  | 'Undergraduate'
  | 'Postgraduate'
  | 'Professional'
  | 'Other';
export type BookFormat = 'Paperback' | 'Hardcover' | 'E-book' | 'Other';
export type BookCondition = 'New' | 'Used';

export type AccentTheme = 'forest' | 'teal' | 'slate' | 'burgundy';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type EnquiryStatus = 'New' | 'Contacted' | 'Fulfilled' | 'Closed';

export type CoverStyle = 'editorial' | 'academic' | 'minimal' | 'classic';

export interface BookCoverConfig {
  bg: string;
  accent: string;
  text: string;
  style: CoverStyle;
  customImageDataUrl?: string;
}

export interface Book {
  id: string;
  title: string;
  authors: string;
  isbn?: string;
  sku?: string;
  publisher?: string;
  category: string;
  description?: string;
  priceNgn: number;
  stock: number;
  audience: BookAudience;
  visibility: BookVisibility;
  featured?: boolean;
  createdAt: string;
  cover: BookCoverConfig;
  // Optional Academic fields
  subjectOrCourse?: string;
  educationLevel?: EducationLevel;
  classOrYear?: string;
  curriculumRelevance?: string;
  edition?: string;
  // Optional General fields
  genre?: string;
  format?: BookFormat;
  condition?: BookCondition;
}

/** What the book form produces: a book before the server (or local store) assigns its identity. */
export type BookInput = Omit<Book, 'id' | 'createdAt'>;

export type BookSaveResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

export interface StoreProfile {
  id: string;
  name: string;
  initials: string;
  storeType: StoreType;
  description: string;
  cityState: string;
  address?: string;
  phone: string;
  whatsapp: string;
  openingHours: string;
  slug: string;
  accentTheme: AccentTheme;
  published: boolean;
  lowStockThreshold: number;
  storeNotice?: string;
  /** Private sandbox store from "Open demo": never public, deleted when the demo expires. */
  isDemo?: boolean;
}

export interface CustomerEnquiry {
  id: string;
  customerName?: string;
  contactNumber: string;
  requestedBooks: string[];
  bookIds?: string[];
  date: string;
  message: string;
  status: EnquiryStatus;
  notes?: string;
}

export interface StockMovement {
  id: string;
  bookId: string;
  bookTitle: string;
  delta: number;
  previousQty: number;
  newQty: number;
  reason: string;
  timestamp: string;
}

export interface ActivityEvent {
  id: string;
  type: 'book' | 'stock' | 'enquiry' | 'store';
  title: string;
  detail: string;
  timestamp: string;
}

export type AppMode = 'auth' | 'register' | 'onboarding' | 'workspace' | 'storefront';

export type WorkspaceTab =
  | 'overview'
  | 'books'
  | 'book-form'
  | 'inventory'
  | 'enquiries'
  | 'settings';

export type StorefrontPage = 'home' | 'catalogue' | 'categories' | 'about' | 'book-detail';
