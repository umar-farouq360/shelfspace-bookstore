import React, { useState } from 'react';
import { ArrowRight, BookOpen, ExternalLink } from 'lucide-react';
import { loginRequestSchema, type AuthUser } from '@shelfspace/shared';
import { signIn, startDemo } from '../../auth/authApi';
import {
  describeError,
  fieldMessages,
  firstMessagePerField,
} from '../../auth/formErrors';
import { ApiError } from '../../api/client';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS } from '../ui/Common';

interface SignInScreenProps {
  onSignedIn: (user: AuthUser) => void;
  onStartRegistration: () => void;
  onPreviewStorefront: () => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onSignedIn,
  onStartRegistration,
  onPreviewStorefront,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openingDemo, setOpeningDemo] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleOpenDemo = async () => {
    if (submitting || openingDemo) return;
    setOpeningDemo(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const session = await startDemo();
      onSignedIn(session.user);
    } catch (error) {
      setFormError(describeError(error));
      setOpeningDemo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const parsed = loginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(firstMessagePerField(parsed.error.issues));
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const session = await signIn(parsed.data);
      onSignedIn(session.user);
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setFieldErrors(fieldMessages(error.fields));
      }
      setFormError(describeError(error));
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#14532D] text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-serif text-xl font-semibold tracking-tight text-zinc-900">
            Shelfspace
          </span>
        </div>

        <button
          type="button"
          onClick={onPreviewStorefront}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-700 hover:text-zinc-900 underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>View sample storefront</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </header>

      <main className="mx-auto my-10 grid w-full max-w-5xl items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-6">
          <p className="text-xs font-medium tracking-wide text-[#14532D]">
            For independent Nigerian bookstores
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl [text-wrap:balance]">
            Your bookshop catalogue online, ready for WhatsApp enquiries.
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-zinc-600">
            Shelfspace gives general and academic bookstores a searchable public storefront and a calm daily workspace to track stock, manage titles, and reply to customer enquiries.
          </p>

          <div className="grid gap-4 border-t border-zinc-200 pt-6 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                General & Academic Inventory
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Keep fiction, children’s books, WAEC/JAMB guides, and university texts organized in one catalogue.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                WhatsApp-First Buying
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Let customers check availability and message your shop directly on WhatsApp without forced checkout.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 lg:pl-8">
          <div className="rounded-lg border border-zinc-200 bg-white p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-zinc-900">
                Sign in to your store workspace
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Use the email and password you registered with.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {formError}
                </div>
              )}

              <FormField
                label="Email address"
                htmlFor="signin-email"
                required
                {...(fieldErrors.email ? { error: fieldErrors.email } : {})}
              >
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT_BASE_CLASS}
                  placeholder="you@bookstore.ng"
                />
              </FormField>

              <FormField
                label="Password"
                htmlFor="signin-password"
                required
                {...(fieldErrors.password ? { error: fieldErrors.password } : {})}
              >
                <input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={submitting || openingDemo}
                >
                  <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </form>

            <div className="mt-6 flex flex-col gap-3 border-t border-zinc-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-zinc-600">
                New bookstore on Shelfspace?
              </span>
              <button
                type="button"
                onClick={onStartRegistration}
                className="text-sm font-semibold text-[#14532D] hover:underline underline-offset-4 text-left sm:text-right cursor-pointer"
              >
                Create a bookstore
              </button>
            </div>

            <div className="mt-5 border-t border-zinc-200 pt-5">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => void handleOpenDemo()}
                disabled={submitting || openingDemo}
              >
                <span>{openingDemo ? 'Preparing your demo…' : 'Open demo workspace'}</span>
              </Button>
              <p className="mt-2 text-xs text-zinc-500">
                A private sandbox with sample data. Edit anything; it is deleted when you sign out
                or after 24 hours.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-zinc-200 pt-4 text-xs text-zinc-500 flex flex-wrap items-center justify-between gap-2">
        <span>Shelfspace Prototype · Built for independent bookstores</span>
        <span>Sample storefront available without an account</span>
      </footer>
    </div>
  );
};
