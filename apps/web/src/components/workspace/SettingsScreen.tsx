import React, { useEffect, useState } from 'react';
import { ExternalLink, Users } from 'lucide-react';
import { AccentTheme, StoreProfile, StoreType } from '../../types/bookstore';
import { ACCENT_THEMES, getInitials, slugify } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS, PageHeader } from '../ui/Common';

interface SettingsScreenProps {
  store: StoreProfile;
  onSaveStore: (updated: StoreProfile) => void;
  onPreviewStorefront: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  store,
  onSaveStore,
  onPreviewStorefront,
}) => {
  const [name, setName] = useState(store.name);
  const [storeType, setStoreType] = useState<StoreType>(store.storeType);
  const [description, setDescription] = useState(store.description);
  const [cityState, setCityState] = useState(store.cityState);
  const [address, setAddress] = useState(store.address ?? '');
  const [phone, setPhone] = useState(store.phone);
  const [whatsapp, setWhatsapp] = useState(store.whatsapp);
  const [openingHours, setOpeningHours] = useState(store.openingHours);
  const [slug, setSlug] = useState(store.slug);
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(store.accentTheme);
  const [published, setPublished] = useState(store.published);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(store.lowStockThreshold)
  );
  const [storeNotice, setStoreNotice] = useState(store.storeNotice ?? '');

  useEffect(() => {
    setName(store.name);
    setStoreType(store.storeType);
    setDescription(store.description);
    setCityState(store.cityState);
    setAddress(store.address ?? '');
    setPhone(store.phone);
    setWhatsapp(store.whatsapp);
    setOpeningHours(store.openingHours);
    setSlug(store.slug);
    setAccentTheme(store.accentTheme);
    setPublished(store.published);
    setLowStockThreshold(String(store.lowStockThreshold));
    setStoreNotice(store.storeNotice ?? '');
  }, [store]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || store.name;
    onSaveStore({
      ...store,
      name: cleanName,
      initials: getInitials(cleanName),
      storeType,
      description: description.trim(),
      cityState: cityState.trim(),
      address: address.trim() || undefined,
      phone: phone.trim(),
      whatsapp: whatsapp.trim(),
      openingHours: openingHours.trim(),
      slug: slugify(slug) || store.slug,
      accentTheme,
      published,
      lowStockThreshold: Math.max(1, Math.round(Number(lowStockThreshold) || 5)),
      storeNotice: storeNotice.trim() || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PageHeader
        title="Store settings"
        description="Changes here immediately update your public bookstore storefront."
        actions={
          <>
            <Button variant="secondary" onClick={onPreviewStorefront}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Preview storefront</span>
            </Button>
            <Button type="submit" variant="primary" accentTheme={accentTheme}>
              Save settings
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Store Profile */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              Store profile & description
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Bookstore name" htmlFor="set-name" required>
                <input
                  id="set-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField label="Store catalogue focus" htmlFor="set-type">
                <select
                  id="set-type"
                  value={storeType}
                  onChange={(e) => setStoreType(e.target.value as StoreType)}
                  className={INPUT_BASE_CLASS}
                >
                  <option value="General">General</option>
                  <option value="Academic/Educational">Academic / Educational</option>
                  <option value="Both">Both (General & Academic)</option>
                </select>
              </FormField>
            </div>

            <FormField label="About the store" htmlFor="set-desc">
              <textarea
                id="set-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_BASE_CLASS}
              />
            </FormField>

            <FormField
              label="Storefront pickup / delivery note"
              htmlFor="set-notice"
              optionalTag
            >
              <input
                id="set-notice"
                type="text"
                value={storeNotice}
                onChange={(e) => setStoreNotice(e.target.value)}
                className={INPUT_BASE_CLASS}
                placeholder="e.g. Same-day pickup or dispatch across Abuja"
              />
            </FormField>
          </section>

          {/* Contact & WhatsApp */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              Contact details & WhatsApp
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Phone number" htmlFor="set-phone" required>
                <input
                  id="set-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField
                label="WhatsApp number"
                htmlFor="set-whatsapp"
                helperText="Used for all storefront book enquiry buttons."
                required
              >
                <input
                  id="set-whatsapp"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>
          </section>

          {/* Location & Opening Hours */}
          <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              Location & opening hours
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="City / State" htmlFor="set-city" required>
                <input
                  id="set-city"
                  type="text"
                  required
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField label="Opening hours" htmlFor="set-hours" required>
                <input
                  id="set-hours"
                  type="text"
                  required
                  value={openingHours}
                  onChange={(e) => setOpeningHours(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>

            <FormField label="Street address" htmlFor="set-addr" optionalTag>
              <input
                id="set-addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={INPUT_BASE_CLASS}
              />
            </FormField>
          </section>

          {/* Store Staff (Future capability placeholder per Section 3 of spec) */}
          <section className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-5 w-5 text-zinc-400 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-800">
                    Store staff accounts
                  </h2>
                  <p className="mt-1 text-xs text-zinc-600">
                    Invite shop assistants to update stock and answer customer enquiries. Available in a future release.
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs font-medium text-zinc-500">
                Coming soon
              </span>
            </div>
          </section>
        </div>

        {/* Right Column: URL, Appearance, Visibility */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-lg border border-zinc-200 bg-white p-5 space-y-4">
            <h2 className="text-base font-semibold text-zinc-900">
              Store URL & visibility
            </h2>

            <FormField
              label="Storefront URL slug"
              htmlFor="set-slug"
              required
              {...(store.isDemo
                ? { helperText: 'The demo store keeps its own address and is never public.' }
                : {})}
            >
              <div className="flex items-center overflow-hidden rounded-md border border-zinc-300 bg-white focus-within:border-zinc-900">
                <span className="border-r border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-500">
                  shelfspace.app/
                </span>
                <input
                  id="set-slug"
                  type="text"
                  value={slug}
                  disabled={store.isDemo === true}
                  onChange={(e) => setSlug(slugify(e.target.value))}
                  className="w-full px-2.5 py-2 font-mono text-xs text-zinc-900 focus:outline-none"
                />
              </div>
            </FormField>

            <div className="space-y-2 pt-1">
              <span className="block text-sm font-medium text-zinc-800">
                Store visibility
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPublished(true)}
                  disabled={store.isDemo === true}
                  className={`rounded-md disabled:cursor-not-allowed disabled:opacity-50 border px-3 py-2 text-xs font-medium cursor-pointer ${
                    published
                      ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                      : 'border-zinc-200 bg-white text-zinc-600'
                  }`}
                >
                  Published
                </button>
                <button
                  type="button"
                  onClick={() => setPublished(false)}
                  className={`rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                    !published
                      ? 'border-zinc-900 bg-zinc-100 text-zinc-900'
                      : 'border-zinc-200 bg-white text-zinc-600'
                  }`}
                >
                  Unpublished
                </button>
              </div>
            </div>

            <FormField
              label="Low-stock alert threshold"
              htmlFor="set-threshold"
              helperText="Books at or below this count show a Low stock warning."
            >
              <input
                id="set-threshold"
                type="number"
                min="1"
                max="50"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className={`${INPUT_BASE_CLASS} font-mono tabular-nums`}
              />
            </FormField>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-semibold text-zinc-900">
              Storefront accent colour
            </h2>
            <p className="text-xs text-zinc-500">
              Applied to buttons and highlights on your public storefront.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {(Object.keys(ACCENT_THEMES) as AccentTheme[]).map((themeKey) => {
                const theme = ACCENT_THEMES[themeKey];
                const active = accentTheme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setAccentTheme(themeKey)}
                    className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-zinc-900 bg-zinc-50 text-zinc-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: theme.hex }}
                      className="h-3.5 w-3.5 shrink-0 rounded-sm"
                    />
                    <span className="truncate">{theme.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
};
