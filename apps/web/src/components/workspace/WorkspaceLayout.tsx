import React, { useState } from 'react';
import {
  BookCopy,
  Boxes,
  CheckCircle2,
  ChevronsUpDown,
  ExternalLink,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  Store,
  X,
} from 'lucide-react';
import { StoreProfile, WorkspaceTab } from '../../types/bookstore';
import { ACCENT_THEMES } from '../../utils/formatters';
import { Button } from '../ui/Button';

interface WorkspaceLayoutProps {
  stores: StoreProfile[];
  activeStore: StoreProfile;
  onSelectStore: (storeId: string) => void;
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  onPreviewStorefront: () => void;
  onSignOut: () => void;
  newEnquiriesCount: number;
  lowStockCount: number;
  /** Set for demo sandboxes: when the workspace will be deleted. */
  demoExpiresAt?: string | null;
  children: React.ReactNode;
}

export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  stores,
  activeStore,
  onSelectStore,
  activeTab,
  onChangeTab,
  onPreviewStorefront,
  onSignOut,
  newEnquiriesCount,
  lowStockCount,
  demoExpiresAt,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const palette = ACCENT_THEMES[activeStore.accentTheme];

  const navItems: Array<{
    id: WorkspaceTab | 'storefront-link';
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'books',
      label: 'Books',
      icon: <BookCopy className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: <Boxes className="h-4 w-4 shrink-0" aria-hidden="true" />,
      count: lowStockCount > 0 ? lowStockCount : undefined,
    },
    {
      id: 'enquiries',
      label: 'Enquiries',
      icon: <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />,
      count: newEnquiriesCount > 0 ? newEnquiriesCount : undefined,
    },
    {
      id: 'storefront-link',
      label: 'Storefront',
      icon: <Store className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  ];

  const handleNavClick = (id: WorkspaceTab | 'storefront-link') => {
    setMobileNavOpen(false);
    if (id === 'storefront-link') {
      onPreviewStorefront();
      return;
    }
    onChangeTab(id);
  };

  const isNavActive = (id: WorkspaceTab | 'storefront-link') => {
    if (id === 'books' && activeTab === 'book-form') return true;
    return activeTab === id;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Product Header */}
        <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-4">
          <span className="font-serif text-base font-semibold tracking-tight text-zinc-900">
            Shelfspace
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Store Identity & Switcher */}
        <div className="relative border-b border-zinc-200 p-3">
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-[#F8F7F4] px-3 py-2.5 text-left hover:border-zinc-300 transition-colors cursor-pointer"
            aria-expanded={switcherOpen}
            aria-label="Switch active bookstore"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">
                {activeStore.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-600">
                {activeStore.published ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Store published</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                    <span>Store unpublished</span>
                  </>
                )}
              </p>
            </div>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
          </button>

          {switcherOpen && (
            <div className="absolute left-3 right-3 top-[calc(100%-4px)] z-30 rounded-md border border-zinc-200 bg-white p-1.5 shadow-lg">
              <p className="px-2 py-1 text-[11px] font-medium text-zinc-500">
                Bookstore workspaces
              </p>
              {stores.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectStore(s.id);
                    setSwitcherOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    s.id === activeStore.id
                      ? 'bg-zinc-100 font-semibold text-zinc-900'
                      : 'text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <span className="truncate">{s.name}</span>
                  <span className="ml-2 shrink-0 text-[11px] text-zinc-500">
                    {s.cityState.split(',')[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Workspace navigation" className="space-y-1 p-3">
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm transition-colors cursor-pointer ${
                  active
                    ? `${palette.softBg} ${palette.primaryText} font-semibold`
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-xs tabular-nums text-zinc-600">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Workspace Actions */}
      <div className="border-t border-zinc-200 p-3 space-y-2">
        <Button
          variant="primary"
          accentTheme={activeStore.accentTheme}
          className="w-full"
          onClick={() => {
            setMobileNavOpen(false);
            onPreviewStorefront();
          }}
        >
          <span>Preview storefront</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>

        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F7F4] lg:flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-zinc-200">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 border-r border-zinc-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-50 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-sm text-zinc-500 min-w-0">
              <span className="hidden sm:inline truncate font-medium text-zinc-700">
                {activeStore.name}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-zinc-900 capitalize">
                {activeTab === 'book-form' ? 'Book Editor' : activeTab}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={onPreviewStorefront}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview storefront</span>
            </Button>
          </div>
        </header>

        {demoExpiresAt && (
          <div
            role="status"
            className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6 lg:px-8"
          >
            <strong className="font-semibold">Private demo.</strong> Your changes are yours alone
            and are deleted when you sign out or on{' '}
            {new Date(demoExpiresAt).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            .
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
