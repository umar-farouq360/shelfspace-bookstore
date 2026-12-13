import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@shelfspace/shared';
import { ApiError, setSessionExpiredHandler } from './api/client';
import {
  archiveBook,
  createBook,
  importBooks,
  listAllBooks,
  updateBook,
} from './api/booksApi';
import { listStores, profileToUpdate, updateStore } from './api/storesApi';
import { restoreSession, signOut } from './auth/authApi';
import { describeError, fieldMessages } from './auth/formErrors';
import { useStoreScoped } from './hooks/useStoreScoped';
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
} from './data/mockData';
import {
  ActivityEvent,
  AppMode,
  Book,
  BookInput,
  BookSaveResult,
  CustomerEnquiry,
  EnquiryStatus,
  StockMovement,
  StoreProfile,
  WorkspaceTab,
} from './types/bookstore';
import { getStockStatus } from './utils/formatters';

// The only thing kept in localStorage is which store the user last had open (a UI preference).
// The server decides which stores they may open; an unknown ID is simply ignored.
const ACTIVE_STORE_KEY = 'shelfspace_active_store_id';
const LEGACY_STATE_KEY = 'shelfspace_prototype_state_v1';

function readActiveStorePreference(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_STORE_KEY);
  } catch {
    return null;
  }
}

function writeActiveStorePreference(storeId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_STORE_KEY, storeId);
  } catch {
    // Preference only; ignore storage failures.
  }
}

// Books, enquiries, stock movements and activity are not API-backed until later phases. Only the
// signed-out sample storefront gets demo records; every real store starts empty.
const EMPTY_BOOKS: Book[] = [];
const EMPTY_ENQUIRIES: CustomerEnquiry[] = [];
const EMPTY_MOVEMENTS: StockMovement[] = [];
const EMPTY_ACTIVITIES: ActivityEvent[] = [];

// Demo sandboxes start from the same sample records as the signed-out sample storefront.
const isSampleStore = (storeId: string, demoStoreIds: ReadonlySet<string>): boolean =>
  storeId === INITIAL_STORE.id || demoStoreIds.has(storeId);

export default function App() {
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

  // Stores come only from the server (the user's memberships). While signed out, the sample
  // storefront falls back to INITIAL_STORE.
  const [stores, setStores] = useState<StoreProfile[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const activeStore = useMemo(
    () => stores.find((s) => s.id === activeStoreId) ?? stores[0] ?? INITIAL_STORE,
    [stores, activeStoreId]
  );
  const demoStoreIds = useMemo(
    () => new Set(stores.filter((s) => s.isDemo === true).map((s) => s.id)),
    [stores]
  );
  const seedBooks = useCallback(
    (id: string): Book[] => (isSampleStore(id, demoStoreIds) ? INITIAL_BOOKS : EMPTY_BOOKS),
    [demoStoreIds]
  );
  const seedEnquiries = useCallback(
    (id: string): CustomerEnquiry[] =>
      isSampleStore(id, demoStoreIds) ? INITIAL_ENQUIRIES : EMPTY_ENQUIRIES,
    [demoStoreIds]
  );
  const seedMovements = useCallback(
    (id: string): StockMovement[] =>
      isSampleStore(id, demoStoreIds) ? INITIAL_STOCK_MOVEMENTS : EMPTY_MOVEMENTS,
    [demoStoreIds]
  );
  const seedActivities = useCallback(
    (id: string): ActivityEvent[] =>
      isSampleStore(id, demoStoreIds) ? INITIAL_ACTIVITY : EMPTY_ACTIVITIES,
    [demoStoreIds]
  );
  const [books, setBooks, resetBooks, replaceBooks] = useStoreScoped(activeStore.id, seedBooks);
  const [enquiries, setEnquiries, resetEnquiries] = useStoreScoped(activeStore.id, seedEnquiries);
  const [movements, setMovements, resetMovements] = useStoreScoped(activeStore.id, seedMovements);
  const [activities, setActivities, resetActivities] = useStoreScoped(
    activeStore.id,
    seedActivities
  );
  // The sample storefront and demo sandboxes keep their records in memory (mock data); every
  // other store's catalogue lives on the server.
  const usesLocalData = activeStore.id === INITIAL_STORE.id || activeStore.isDemo === true;
  const [booksLoad, setBooksLoad] = useState<{
    storeId: string;
    error: string | null;
  }>({ storeId: '', error: null });
  const [booksReloadKey, setBooksReloadKey] = useState(0);
  const booksFromServer = authUser !== null && !usesLocalData && stores.length > 0;
  const booksLoading = booksFromServer && booksLoad.storeId !== activeStore.id;
  const booksLoadError =
    booksFromServer && booksLoad.storeId === activeStore.id ? booksLoad.error : null;

  // Fetch the active store's catalogue whenever it changes (or the user retries).
  useEffect(() => {
    if (!booksFromServer) return;
    const storeId = activeStore.id;
    let cancelled = false;
    setBooksLoad({ storeId: '', error: null });
    listAllBooks(storeId)
      .then((loaded) => {
        if (cancelled) return;
        replaceBooks(storeId, loaded);
        setBooksLoad({ storeId, error: null });
      })
      .catch((error: unknown) => {
        if (!cancelled) setBooksLoad({ storeId, error: describeError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [booksFromServer, activeStore.id, booksReloadKey, replaceBooks]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_STATE_KEY);
    } catch {
      // Nothing to clean up.
    }
  }, []);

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

  // Loads the user's memberships and opens the right screen: onboarding if they have no store yet.
  const enterWorkspace = useCallback(async () => {
    const memberships = await listStores();
    setStores(memberships);
    const [first] = memberships;
    if (!first) {
      setMode('onboarding');
      return;
    }
    const preferredId = readActiveStorePreference();
    const chosen = memberships.find((store) => store.id === preferredId) ?? first;
    setActiveStoreId(chosen.id);
    setWorkspaceTab('overview');
    setMode('workspace');
  }, []);

  const clearSessionState = useCallback(() => {
    setAuthUser(null);
    setStores([]);
    setActiveStoreId('');
    resetBooks();
    resetEnquiries();
    resetMovements();
    resetActivities();
    setWorkspaceTab('overview');
    setMode('auth');
  }, [resetBooks, resetEnquiries, resetMovements, resetActivities]);

  // Restore the session from the HttpOnly refresh cookie; nothing auth-related is read from storage.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const session = await restoreSession();
        if (cancelled || !session) return;
        setAuthUser(session.user);
        await enterWorkspace();
      } catch (error) {
        if (cancelled) return;
        clearSessionState();
        pushToast(describeError(error));
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enterWorkspace, clearSessionState, pushToast]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSessionState();
      pushToast('Your session expired. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [clearSessionState, pushToast]);

  // Auth & Onboarding handlers
  const handleSignedIn = async (user: AuthUser) => {
    setAuthUser(user);
    try {
      await enterWorkspace();
      pushToast(`Signed in as ${user.name}`);
    } catch (error) {
      await signOut().catch(() => undefined);
      clearSessionState();
      pushToast(describeError(error));
    }
  };

  const handleRegistered = (user: AuthUser) => {
    setAuthUser(user);
    setStores([]);
    setMode('onboarding');
    pushToast(`Welcome, ${user.name}. Let’s set up your bookstore.`);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      // The in-memory token is already cleared; the server session expires on its own.
    }
    clearSessionState();
  };

  const handleCompleteOnboarding = (newStore: StoreProfile) => {
    setStores((prev) => [...prev, newStore]);
    setActiveStoreId(newStore.id);
    writeActiveStorePreference(newStore.id);
    setWorkspaceTab('overview');
    setMode('workspace');
    pushToast(`Welcome! ${newStore.name} is ready.`);
  };

  // Book CRUD handlers
  const localSku = (audience: Book['audience']): string =>
    `NS-${audience === 'Academic' ? 'ACA' : 'GEN'}-${Math.floor(100 + Math.random() * 900)}`;

  const handleSaveBook = async (
    input: BookInput,
    saveMode: 'publish' | 'draft'
  ): Promise<BookSaveResult> => {
    const existing = editingBook;
    let savedBook: Book;

    if (usesLocalData) {
      savedBook = existing
        ? {
            ...input,
            id: existing.id,
            createdAt: existing.createdAt,
            sku: existing.sku ?? input.sku ?? localSku(input.audience),
          }
        : {
            ...input,
            id: `bk-${crypto.randomUUID()}`,
            createdAt: new Date().toISOString(),
            sku: input.sku ?? localSku(input.audience),
          };
    } else {
      try {
        savedBook = existing
          ? await updateBook(activeStore.id, existing.id, input)
          : await createBook(activeStore.id, input);
      } catch (error) {
        const fieldErrors = fieldMessages(error instanceof ApiError ? error.fields : undefined);
        const [firstProblem] = Object.values(fieldErrors);
        return {
          ok: false,
          message: firstProblem ?? describeError(error),
          fieldErrors,
        };
      }
    }

    if (existing) {
      setBooks((prev) => prev.map((b) => (b.id === savedBook.id ? savedBook : b)));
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
    return { ok: true };
  };

  const handleDeleteBook = async (bookId: string) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    if (!usesLocalData) {
      try {
        await archiveBook(activeStore.id, bookId);
      } catch (error) {
        pushToast(describeError(error));
        return;
      }
    }
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    appendActivity('book', `Removed "${target.title}"`, 'Removed from catalogue');
    pushToast(`Removed "${target.title}" from catalogue.`);
  };

  const handleBulkImportBooks = async (rows: BookInput[]): Promise<BookSaveResult> => {
    let imported: Book[];
    if (usesLocalData) {
      const importedAt = new Date().toISOString();
      imported = rows.map((row) => ({
        ...row,
        id: `bk-${crypto.randomUUID()}`,
        createdAt: importedAt,
        sku: row.sku ?? localSku(row.audience),
      }));
    } else {
      try {
        imported = await importBooks(activeStore.id, rows);
      } catch (error) {
        return {
          ok: false,
          message: describeError(error),
          fieldErrors: fieldMessages(error instanceof ApiError ? error.fields : undefined),
        };
      }
    }
    setBooks((prev) => [...imported, ...prev]);
    appendActivity(
      'book',
      `Bulk imported ${imported.length} book(s)`,
      'Added via CSV upload'
    );
    pushToast(`Imported ${imported.length} book(s) into catalogue.`);
    return { ok: true };
  };


  // Inventory adjustment handler
  const handleAdjustStock = (bookId: string, delta: number, reason: string) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    if (!usesLocalData) {
      // Stock history is saved by the server in the inventory phase; changing it only on screen
      // would be lost on reload.
      pushToast('Saving stock changes is coming in the next update.');
      return;
    }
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

  // Store settings save (persisted through the API; the server response is the source of truth)
  const handleSaveStoreSettings = async (updated: StoreProfile) => {
    try {
      const saved = await updateStore(updated.id, profileToUpdate(updated));
      setStores((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
      appendActivity(
        'store',
        'Updated store settings',
        `${saved.name} · ${saved.published ? 'Published' : 'Unpublished'}`
      );
      pushToast('Store settings saved and reflected on storefront.');
    } catch (error) {
      const [firstProblem] = Object.values(
        fieldMessages(error instanceof ApiError ? error.fields : undefined)
      );
      pushToast(firstProblem ?? describeError(error));
    }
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
          onBackToSignIn={() => void handleSignOut()}
        />
      )}

      {authChecked && mode === 'workspace' && isAuthenticated && stores.length > 0 && (
        <WorkspaceLayout
          stores={stores}
          activeStore={activeStore}
          onSelectStore={(id) => {
            const found = stores.find((s) => s.id === id);
            if (!found) return;
            setActiveStoreId(id);
            writeActiveStorePreference(id);
            setEditingBook(null);
            setWorkspaceTab('overview');
            pushToast(`Switched workspace to ${found.name}`);
          }}
          demoExpiresAt={authUser?.demoExpiresAt ?? null}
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
              isLoading={booksLoading}
              loadError={booksLoadError}
              onRetry={() => setBooksReloadKey((key) => key + 1)}
            />
          )}

          {workspaceTab === 'book-form' && (
            <BookFormScreen
              store={activeStore}
              existingBook={editingBook}
              onSave={handleSaveBook}
              stockLocked={!usesLocalData && editingBook !== null}
              allowImageUpload={usesLocalData}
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
