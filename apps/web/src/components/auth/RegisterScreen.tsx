import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import {
  PASSWORD_MIN_LENGTH,
  registerRequestSchema,
  type AuthUser,
} from '@shelfspace/shared';
import { ApiError } from '../../api/client';
import { registerAccount } from '../../auth/authApi';
import {
  describeError,
  fieldMessages,
  firstMessagePerField,
} from '../../auth/formErrors';
import { Button } from '../ui/Button';
import { FormField, INPUT_BASE_CLASS } from '../ui/Common';

interface RegisterScreenProps {
  onRegistered: (user: AuthUser) => void;
  onBackToSignIn: () => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onRegistered,
  onBackToSignIn,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const parsed = registerRequestSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      setFieldErrors(firstMessagePerField(parsed.error.issues));
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const session = await registerAccount(parsed.data);
      onRegistered(session.user);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_IN_USE') {
        setFieldErrors({ email: error.message });
      } else {
        if (error instanceof ApiError && error.fields) {
          setFieldErrors(fieldMessages(error.fields));
        }
        setFormError(describeError(error));
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-md">
        <button
          type="button"
          onClick={onBackToSignIn}
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to sign in</span>
        </button>

        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#14532D] text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-serif text-lg font-semibold text-zinc-900">
            Create your account
          </span>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-6 sm:p-8">
          <p className="mb-6 text-sm text-zinc-600">
            First, your sign-in details. Next you will set up your bookstore.
          </p>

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
              label="Your name"
              htmlFor="register-name"
              required
              {...(fieldErrors.name ? { error: fieldErrors.name } : {})}
            >
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_BASE_CLASS}
                placeholder="Amina Yusuf"
              />
            </FormField>

            <FormField
              label="Email address"
              htmlFor="register-email"
              required
              {...(fieldErrors.email ? { error: fieldErrors.email } : {})}
            >
              <input
                id="register-email"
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
              htmlFor="register-password"
              required
              helperText={`At least ${PASSWORD_MIN_LENGTH} characters. A short phrase works well.`}
              {...(fieldErrors.password ? { error: fieldErrors.password } : {})}
            >
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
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
                disabled={submitting}
              >
                <span>{submitting ? 'Creating account…' : 'Create account'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
