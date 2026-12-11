import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check } from 'lucide-react';
import { createStoreRequestSchema } from '@shelfspace/shared';
import { ApiError } from '../../api/client';
import { createStore } from '../../api/storesApi';
import { describeError, fieldMessages, firstMessagePerField } from '../../auth/formErrors';
import { StoreProfile, StoreType } from '../../types/bookstore';
import { slugify } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS } from '../ui/Common';

interface OnboardingScreenProps {
  onComplete: (newStore: StoreProfile) => void;
  onBackToSignIn: () => void;
}

const STEPS = [
  { number: 1, label: 'Store details' },
  { number: 2, label: 'Location & contact' },
  { number: 3, label: 'Store URL' },
  { number: 4, label: 'Confirm & launch' },
];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onComplete,
  onBackToSignIn,
}) => {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('Roving Books & Study Hub');
  const [storeType, setStoreType] = useState<StoreType>('Both');
  const [description, setDescription] = useState(
    'Neighbourhood bookstore stocking Nigerian fiction, children’s readers, and WAEC/JAMB exam guides.'
  );
  const [cityState, setCityState] = useState('Lagos, Nigeria');
  const [address, setAddress] = useState('18 Allen Avenue, Ikeja, Lagos');
  const [phone, setPhone] = useState('+234 802 640 1980');
  const [whatsapp, setWhatsapp] = useState('+234 802 640 1980');
  const [slug, setSlug] = useState('roving-books');
  const [slugEdited, setSlugEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugEdited) {
      setSlug(slugify(val) || 'my-bookstore');
    }
  };

  const handleFinish = async () => {
    if (submitting) return;

    const parsed = createStoreRequestSchema.safeParse({
      name,
      storeType,
      description,
      cityState,
      address,
      phone,
      whatsapp,
      slug: slugify(slug).replace(/^-+|-+$/g, ''),
    });
    if (!parsed.success) {
      showProblems(firstMessagePerField(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSlugError(null);
    try {
      onComplete(await createStore(parsed.data));
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        showProblems(fieldMessages(error.fields));
      } else {
        setFormError(describeError(error));
      }
      setSubmitting(false);
    }
  };

  /** Shows the first problem and moves back to the step that owns the field. */
  const showProblems = (problems: Record<string, string>) => {
    const [field, message] = Object.entries(problems)[0] ?? ['_', 'Check your details and try again.'];
    setFormError(message);
    setSlugError(problems.slug ?? null);
    if (field === 'slug') setStep(3);
    else if (['name', 'storeType', 'description'].includes(field)) setStep(1);
    else if (['cityState', 'address', 'phone', 'whatsapp'].includes(field)) setStep(2);
  };

  const canContinueStep1 = name.trim().length >= 2 && description.trim().length >= 5;
  const canContinueStep2 =
    cityState.trim().length >= 2 && phone.trim().length >= 6 && whatsapp.trim().length >= 6;
  const canContinueStep3 = slugify(slug).length >= 2;

  return (
    <div className="min-h-screen bg-[#F8F7F4] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToSignIn}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to sign in</span>
          </button>

        </div>

        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#14532D] text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-serif text-lg font-semibold text-zinc-900">
            Create your bookstore
          </span>
        </div>

        {/* Step Indicator */}
        <nav aria-label="Setup steps" className="mb-8">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((item) => {
              const isDone = step > item.number;
              const isCurrent = step === item.number;
              return (
                <li
                  key={item.number}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${
                    isCurrent
                      ? 'border-[#14532D] bg-white text-zinc-900'
                      : isDone
                      ? 'border-zinc-200 bg-zinc-50 text-emerald-800'
                      : 'border-zinc-200 bg-transparent text-zinc-500'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums ${
                      isCurrent
                        ? 'bg-[#14532D] text-white'
                        : isDone
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-zinc-200 text-zinc-600'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : item.number}
                  </span>
                  <span className="truncate">{item.label}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="rounded-lg border border-zinc-200 bg-white p-6 sm:p-8">
          {formError && (
            <div
              role="alert"
              className="mb-5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {formError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-zinc-900">
                  Tell us about your bookstore
                </h1>
                <p className="mt-1 text-sm text-zinc-600">
                  This sets up your storefront header and tailors book entry fields.
                </p>
              </div>

              <FormField label="Bookstore name" htmlFor="ob-name" required>
                <input
                  id="ob-name"
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Roving Books & Study Hub"
                />
              </FormField>

              <FormField
                label="What type of books do you mainly stock?"
                htmlFor="ob-type"
                required
              >
                <div className="grid gap-2.5 sm:grid-cols-3" id="ob-type">
                  {(['General', 'Academic/Educational', 'Both'] as StoreType[]).map(
                    (typeOpt) => {
                      const active = storeType === typeOpt;
                      return (
                        <button
                          key={typeOpt}
                          type="button"
                          onClick={() => setStoreType(typeOpt)}
                          className={`rounded-md border px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                            active
                              ? 'border-[#14532D] bg-[#ECFDF5] font-medium text-[#14532D]'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                          }`}
                        >
                          {typeOpt}
                        </button>
                      );
                    }
                  )}
                </div>
              </FormField>

              <FormField
                label="Short description"
                htmlFor="ob-desc"
                helperText="Shown at the top of your public storefront."
                required
              >
                <textarea
                  id="ob-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-zinc-900">
                  Location & customer contact
                </h1>
                <p className="mt-1 text-sm text-zinc-600">
                  Customers use these details to message you on WhatsApp or visit in person.
                </p>
              </div>

              <FormField label="City / State" htmlFor="ob-city" required>
                <input
                  id="ob-city"
                  type="text"
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Abuja, FCT"
                />
              </FormField>

              <FormField label="Shop street address" htmlFor="ob-address" optionalTag>
                <input
                  id="ob-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="e.g. Suite 14, Aminu Kano Crescent, Wuse II"
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Phone number" htmlFor="ob-phone" required>
                  <input
                    id="ob-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={INPUT_BASE_CLASS}
                    placeholder="+234 802 000 0000"
                  />
                </FormField>

                <FormField label="WhatsApp number" htmlFor="ob-whatsapp" required>
                  <input
                    id="ob-whatsapp"
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className={INPUT_BASE_CLASS}
                    placeholder="+234 802 000 0000"
                  />
                </FormField>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-zinc-900">
                  Choose your storefront web address
                </h1>
                <p className="mt-1 text-sm text-zinc-600">
                  Share this link on Instagram, WhatsApp statuses, and flyers so customers can browse your shelves anytime.
                </p>
              </div>

              <FormField
                label="Store URL slug"
                htmlFor="ob-slug"
                helperText="Lowercase letters, numbers, and hyphens only."
                required
                {...(slugError ? { error: slugError } : {})}
              >
                <div className="flex items-center overflow-hidden rounded-md border border-zinc-300 bg-white focus-within:border-zinc-900 focus-within:ring-1 focus-within:ring-zinc-900">
                  <span className="border-r border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-500 whitespace-nowrap">
                    shelfspace.app/
                  </span>
                  <input
                    id="ob-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setSlug(slugify(e.target.value));
                      setSlugError(null);
                    }}
                    className="w-full px-3 py-2 font-mono text-sm text-zinc-900 focus:outline-none"
                    placeholder="roving-books"
                  />
                </div>
              </FormField>

              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4">
                <p className="text-xs text-zinc-500">Public storefront preview URL</p>
                <p className="mt-1 font-mono text-sm font-medium text-[#14532D]">
                  https://shelfspace.app/{slugify(slug) || 'your-store'}
                </p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-zinc-900">
                  Ready to open your workspace
                </h1>
                <p className="mt-1 text-sm text-zinc-600">
                  Review your store setup. Your catalogue starts empty, so you can add your first books right after launch.
                </p>
              </div>

              <dl className="divide-y divide-zinc-200 rounded-md border border-zinc-200 bg-zinc-50/70 px-4">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-zinc-500">Bookstore name</dt>
                  <dd className="text-sm font-medium text-zinc-900">{name}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-zinc-500">Catalogue segment</dt>
                  <dd className="text-sm font-medium text-zinc-900">{storeType}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-zinc-500">Location</dt>
                  <dd className="text-sm font-medium text-zinc-900">{cityState}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-zinc-500">WhatsApp number</dt>
                  <dd className="font-mono text-sm text-zinc-900">{whatsapp}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                  <dt className="text-xs text-zinc-500">Public URL</dt>
                  <dd className="font-mono text-sm text-[#14532D]">
                    shelfspace.app/{slugify(slug) || 'roving-books'}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-zinc-200 pt-5">
            {step > 1 ? (
              <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </Button>
            ) : (
              <div />
            )}

            {step < 4 ? (
              <Button
                variant="primary"
                onClick={() => setStep((s) => s + 1)}
                disabled={
                  (step === 1 && !canContinueStep1) ||
                  (step === 2 && !canContinueStep2) ||
                  (step === 3 && !canContinueStep3)
                }
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="primary" onClick={() => void handleFinish()} disabled={submitting}>
                <span>{submitting ? 'Creating your store…' : 'Finish setup & enter dashboard'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
