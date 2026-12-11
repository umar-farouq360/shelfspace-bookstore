import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@shelfspace/shared';
import { setSessionExpiredHandler } from './api/client';
import { restoreSession, signOut } from './auth/authApi';
import { OnboardingScreen } from './components/auth/OnboardingScreen';
import { RegisterScreen } from './components/auth/RegisterScreen';
import { SignInScreen } from './components/auth/SignInScreen';
import { StorefrontView } from './components/storefront/StorefrontView';
import { ToastItem, ToastStack } from './components/ui/Common';
import { BookFormScreen } from './components/workspace/BookFormScreen';
import { BooksScreen } from './components/workspace/BooksScreen';
import { EnquiriesScreen } from './components/workspace/EnquiriesScreen';
import { InventoryScreen } from './components/workspace/InventoryScreen';
import { OverviewScreen } from './components/workspace/OverviewScreen';
import { SettingsScreen } from './components/workspace/SettingsScreen';
import { WorkspaceLayout } from './components/workspace/WorkspaceLayout';
import {
  INITIAL_ACTIVITY,
  INITIAL_BOOKS,
  INITIAL_ENQUIRIES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_STORE,
  SECONDARY_DEMO_STORE,
} from './data/mockData';
import {
  ActivityEvent,
  AppMode,
  Book,
  CustomerEnquiry,
  EnquiryStatus,
  StockMovement,
  StoreProfile,
  WorkspaceTab,
} from './types/bookstore';
import { getStockStatus } from './utils/formatters';

const STORAGE_KEY = 'shelfspace_prototype_state_v1';

interface PersistedState {
  stores: StoreProfile[];
  activeStoreId: string;
  books: Book[];
  enquiries: CustomerEnquiry[];
  movements: StockMovement[];
  activities: ActivityEvent[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        Array.isArray(parsed.stores) &&
        parsed.stores.length > 0 &&
        Array.isArray(parsed.books) &&
        Array.isArray(parsed.enquiries)
      ) {
        return {
          stores: parsed.stores,
          activeStoreId: parsed.activeStoreId || parsed.stores[0].id,
          books: parsed.books,
          enquiries: parsed.enquiries,
          movements: Array.isArray(parsed.movements)
            ? parsed.movements
            : INITIAL_STOCK_MOVEMENTS,
          activities: Array.isArray(parsed.activities)
            ? parsed.activities
            : INITIAL_ACTIVITY,
        };
      }
    }
  } catch {
    // Fall back cleanly to seeded demo data
  }

  return {
    stores: [INITIAL_STORE, SECONDARY_DEMO_STORE],
    activeStoreId: INITIAL_STORE.id,
    books: INITIAL_BOOKS,
    enquiries: INITIAL_ENQUIRIES,
    movements: INITIAL_STOCK_MOVEMENTS,
    activities: INITIAL_ACTIVITY,
  };
}

export default function App() {
  const [initial] = useState<PersistedState>(() => loadInitialState());

  const [mode, setMode] = useState<AppMode>('auth');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const isAuthenticated = authUser !== null;
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('overview');
  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<
    'all' | 'low_and_out'
  >('all');
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [storefrontInitialBookId, setStorefrontInitialBookId] = useState<
    string | null
  >(null);

  const [stores, setStores] = useState<StoreProfile[]>(initial.stores);
  const [activeStoreId, setActiveStoreId] = useState<string>(initial.activeStoreId);
  const [books, setBooks] = useState<Book[]>(initial.books);
  const [enquiries, setEnquiries] = useState<CustomerEnquiry[]>(initial.enquiries);
  const [movements, setMovements] = useState<StockMovement[]>(initial.movements);
  const [activities, setActivities] = useState<ActivityEvent[]>(initial.activities);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        stores,
        activeStoreId,
        books,
        enquiries,
        movements,
        activities,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [stores, activeStoreId, books, enquiries, movements, activities]);

  const activeStore = useMemo(
    () => stores.find((s) => s.id === activeStoreId) ?? stores[0],
    [stores, activeStoreId]
  );

  const pushToast = useCallback((message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const appendActivity = useCallback(
    (type: ActivityEvent['type'], title: string, detail: string) => {
      const entry: ActivityEvent = {
        id: `act-${Date.now()}`,
        type,
        title,
        detail,
        timestamp: 'Just now',
      };
      setActivities((prev) => [entry, ...prev].slice(0, 12));
    },
    []
  );

  // Restore the session from the HttpOnly refresh cookie; nothing auth-related is read from storage.
  useEffect(() => {
    let cancelled = false;
    restoreSession()
      .then((session) => {
        if (cancelled || !session) return;
        setAuthUser(session.user);
        setMode('workspace');
      })
      .catch(() => {
        // Server unreachable: fall through to the sign-in screen.
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAuthUser(null);
      setMode('auth');
      pushToast('Your session expired. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [pushToast]);

  // Auth & Onboarding handlers
  const handleSignedIn = (user: AuthUser) => {
    setAuthUser(user);
    setWorkspaceTab('overview');
    setMode('workspace');
    pushToast(`Signed in as ${user.name}`);
  };

  const handleRegistered = (user: AuthUser) => {
    setAuthUser(user);
    setMode('onboarding');
    pushToast(`Welcome, ${user.name}. Let’s set up your bookstore.`);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      // The in-memory token is already cleared; the server session expires on its own.
    }
    setAuthUser(null);
    setWorkspaceTab('overview');
    setMode('auth');
  };

  const handleCompleteOnboarding = (newStore: StoreProfile) => {
    setStores((prev) => [newStore, ...prev]);
    setActiveStoreId(newStore.id);
    setWorkspaceTab('overview');
    setMode('workspace');
    appendActivity(
      'store',
      `Created bookstore: ${newStore.name}`,
      `Storefront ready at shelfspace.app/${newStore.slug}`
    );
    pushToast(`Welcome! ${newStore.name} is ready.`);
  };

  const handleSkipOnboarding = () => {
    setActiveStoreId(INITIAL_STORE.id);
    setWorkspaceTab('overview');
    setMode('workspace');
    pushToast(`Loaded sample workspace: ${INITIAL_STORE.name}`);
  };

  // Book CRUD handlers
  const handleSaveBook = (savedBook: Book, saveMode: 'publish' | 'draft') => {
    const exists = books.some((b) => b.id === savedBook.id);
    if (exists) {
      setBooks((prev) =>
        prev.map((b) => (b.id === savedBook.id ? savedBook : b))
      );
      appendActivity(
        'book',
        `Updated "${savedBook.title}"`,
        `${savedBook.category} · ₦${savedBook.priceNgn.toLocaleString('en-NG')}`
      );
      pushToast(
        saveMode === 'draft'
          ? `Saved "${savedBook.title}" as draft.`
          : `Updated "${savedBook.title}".`
      );
    } else {
      setBooks((prev) => [savedBook, ...prev]);
      appendActivity(
        'book',
        `Added "${savedBook.title}"`,
        `${savedBook.stock} units · ${savedBook.visibility}`
      );
      pushToast(
        saveMode === 'draft'
          ? `Saved "${savedBook.title}" as draft.`
          : `Added "${savedBook.title}" to catalogue.`
      );
    }
    setEditingBook(null);
    setWorkspaceTab('books');
  };

  const handleDeleteBook = (bookId: string) => {
    const target = books.find((b) => b.id === bookId);
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    if (target) {
      appendActivity('book', `Removed "${target.title}"`, 'Deleted from catalogue');
      pushToast(`Removed "${target.title}" from catalogue.`);
    }
  };

  const handleBulkImportBooks = (newBooks: Book[]) => {
    setBooks((prev) => [...newBooks, ...prev]);
    appendActivity(
      'book',
      `Bulk imported ${newBooks.length} book(s)`,
      'Added via CSV upload'
    );
    pushToast(`Imported ${newBooks.length} book(s) into catalogue.`);
  };

  // Inventory adjustment handler
  const handleAdjustStock = (bookId: string, delta: number, reason: string) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    const prevQty = target.stock;
    const nextQty = Math.max(0, prevQty + delta);
    const actualDelta = nextQty - prevQty;

    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, stock: nextQty } : b))
    );

    const movement: StockMovement = {
      id: `mov-${Date.now()}`,
      bookId,
      bookTitle: target.title,
      delta: actualDelta,
      previousQty: prevQty,
      newQty: nextQty,
      reason,
      timestamp: new Date().toISOString(),
    };
    setMovements((prev) => [movement, ...prev]);
    appendActivity(
      'stock',
      `Adjusted stock for "${target.title}"`,
      `${actualDelta >= 0 ? `+${actualDelta}` : actualDelta} units (${prevQty} → ${nextQty}) · ${reason}`
    );
    pushToast(`Stock updated: "${target.title}" is now ${nextQty} copies.`);
  };

  // Enquiry status handler
  const handleUpdateEnquiryStatus = (
    enquiryId: string,
    status: EnquiryStatus,
    notes?: string
  ) => {
    const target = enquiries.find((e) => e.id === enquiryId);
    setEnquiries((prev) =>
      prev.map((e) =>
        e.id === enquiryId ? { ...e, status, notes: notes ?? e.notes } : e
      )
    );
    if (target && target.status !== status) {
      appendActivity(
        'enquiry',
        `Marked enquiry from ${target.customerName || target.contactNumber} as ${status}`,
        target.requestedBooks.join(', ')
      );
      pushToast(`Enquiry status updated to ${status}.`);
    }
  };

  // Storefront WhatsApp enquiry logger
  const handleLogStorefrontEnquiry = (payload: {
    customerName?: string;
    contactNumber: string;
    message: string;
    book: Book | null;
  }) => {
    const newEntry: CustomerEnquiry = {
      id: `enq-${Date.now()}`,
      customerName: payload.customerName,
      contactNumber: payload.contactNumber,
      requestedBooks: payload.book
        ? [payload.book.title]
        : ['General storefront enquiry'],
      bookIds: payload.book ? [payload.book.id] : undefined,
      date: new Date().toISOString(),
      message: payload.message,
      status: 'New',
    };
    setEnquiries((prev) => [newEntry, ...prev]);
    appendActivity(
      'enquiry',
      `New storefront WhatsApp enquiry${
        payload.customerName ? ` from ${payload.customerName}` : ''
      }`,
      newEntry.requestedBooks.join(', ')
    );
    pushToast('Opening WhatsApp — enquiry also logged in your inbox.');
  };

  // Store settings save
  const handleSaveStoreSettings = (updated: StoreProfile) => {
    setStores((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    appendActivity(
      'store',
      'Updated store settings',
      `${updated.name} · ${updated.published ? 'Published' : 'Unpublished'}`
    );
    pushToast('Store settings saved and reflected on storefront.');
  };

  // Copy storefront URL
  const handleCopyStoreUrl = async () => {
    const url = `https://shelfspace.app/${activeStore.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast(`Copied ${url}`);
    } catch {
      pushToast(`Store URL: ${url}`);
    }
  };

  const newEnquiriesCount = useMemo(
    () => enquiries.filter((e) => e.status === 'New').length,
    [enquiries]
  );

  const lowStockCount = useMemo(
    () =>
      books.filter((b) => {
        const st = getStockStatus(b.stock, activeStore.lowStockThreshold);
        return st === 'low_stock' || st === 'out_of_stock';
      }).length,
    [books, activeStore.lowStockThreshold]
  );

  const openStorefrontPreview = (bookId?: string) => {
    setStorefrontInitialBookId(bookId ?? null);
    setMode('storefront');
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {!authChecked && (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-screen items-center justify-center bg-[#F8F7F4] text-sm text-zinc-600"
        >
          Loading Shelfspace…
        </div>
      )}

      {authChecked && mode === 'auth' && (
        <SignInScreen
          onSignedIn={handleSignedIn}
          onStartRegistration={() => setMode('register')}
          onPreviewStorefront={() => openStorefrontPreview()}
        />
      )}

      {authChecked && mode === 'register' && (
        <RegisterScreen
          onRegistered={handleRegistered}
          onBackToSignIn={() => setMode('auth')}
        />
      )}

      {authChecked && mode === 'onboarding' && isAuthenticated && (
        <OnboardingScreen
          onComplete={handleCompleteOnboarding}
          onSkipToDemo={handleSkipOnboarding}
          onBackToSignIn={() => void handleSignOut()}
        />
      )}

      {authChecked && mode === 'workspace' && isAuthenticated && (
        <WorkspaceLayout
          stores={stores}
          activeStore={activeStore}
          onSelectStore={(id) => {
            setActiveStoreId(id);
            const found = stores.find((s) => s.id === id);
            if (found) pushToast(`Switched workspace to ${found.name}`);
          }}
          activeTab={workspaceTab}
          onChangeTab={(tab) => {
            if (tab !== 'inventory') setInventoryInitialFilter('all');
            setEditingBook(null);
            setWorkspaceTab(tab);
          }}
          onPreviewStorefront={() => openStorefrontPreview()}
          onSignOut={() => void handleSignOut()}
          newEnquiriesCount={newEnquiriesCount}
          lowStockCount={lowStockCount}
        >
          {workspaceTab === 'overview' && (
            <OverviewScreen
              store={activeStore}
              books={books}
              enquiries={enquiries}
              activities={activities}
              onNavigate={(tab) => setWorkspaceTab(tab)}
              onAddBook={() => {
                setEditingBook(null);
                setWorkspaceTab('book-form');
              }}
              onViewLowStock={() => {
                setInventoryInitialFilter('low_and_out');
                setWorkspaceTab('inventory');
              }}
              onPreviewStorefront={() => openStorefrontPreview()}
              onCopyStoreUrl={handleCopyStoreUrl}
            />
          )}

          {workspaceTab === 'books' && (
            <BooksScreen
              store={activeStore}
              books={books}
              onAddBook={() => {
                setEditingBook(null);
                setWorkspaceTab('book-form');
              }}
              onEditBook={(book) => {
                setEditingBook(book);
                setWorkspaceTab('book-form');
              }}
              onDeleteBook={handleDeleteBook}
              onViewPublicBook={(bookId) => openStorefrontPreview(bookId)}
              onBulkImportBooks={handleBulkImportBooks}
            />
          )}

          {workspaceTab === 'book-form' && (
            <BookFormScreen
              store={activeStore}
              existingBook={editingBook}
              onSave={handleSaveBook}
              onCancel={() => {
                setEditingBook(null);
                setWorkspaceTab('books');
              }}
            />
          )}

          {workspaceTab === 'inventory' && (
            <InventoryScreen
              key={inventoryInitialFilter}
              store={activeStore}
              books={books}
              movements={movements}
              initialFilter={inventoryInitialFilter}
              onAdjustStock={handleAdjustStock}
            />
          )}

          {workspaceTab === 'enquiries' && (
            <EnquiriesScreen
              store={activeStore}
              enquiries={enquiries}
              onUpdateStatus={handleUpdateEnquiryStatus}
              onNotify={pushToast}
            />
          )}

          {workspaceTab === 'settings' && (
            <SettingsScreen
              store={activeStore}
              onSaveStore={handleSaveStoreSettings}
              onPreviewStorefront={() => openStorefrontPreview()}
            />
          )}
        </WorkspaceLayout>
      )}

      {mode === 'storefront' && (
        <StorefrontView
          key={storefrontInitialBookId ?? 'storefront-root'}
          store={activeStore}
          books={books}
          isOwnerPreview={isAuthenticated}
          initialBookId={storefrontInitialBookId}
          onBackToWorkspace={() => {
            if (isAuthenticated) {
              setMode('workspace');
            } else {
              setMode('auth');
            }
          }}
          onGoToSettings={() => {
            setWorkspaceTab('settings');
            setMode('workspace');
          }}
          onLogEnquiry={handleLogStorefrontEnquiry}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
