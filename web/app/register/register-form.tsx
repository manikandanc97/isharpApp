"use client";

import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { Stack } from "@/components/layout/layout-primitives";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import {
  validateRegistration,
  type RegistrationFieldErrors,
} from "@/lib/validation";
import { RegistrationConfirmation } from "./register-confirmation";

const inputStyle =
  "h-10.5 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-normal text-slate-900 shadow-2xs transition-colors outline-hidden placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-blue focus:ring-3 focus:ring-brand-blue/15 aria-invalid:border-rose-500 aria-invalid:ring-3 aria-invalid:ring-rose-500/15";

export function RegisterForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegistrationFieldErrors>({});
  const [authError, setAuthError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function validate() {
    const nextErrors = validateRegistration({
      email,
      password,
      confirmPassword,
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    if (!validate()) return;

    const normalizedEmail = email.trim().toLowerCase();
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          confirmPassword,
        }),
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => null)) as {
        code?: string;
        confirmed?: boolean;
        destination?: string;
        email?: string;
        message?: string;
      } | null;

      if (!response.ok) {
        if (isMountedRef.current) {
          setAuthError(
            payload?.code === "existing-account"
              ? "existing-account"
              : payload?.message ||
                  "Something went wrong. Please try again or contact I-Sharp support.",
          );
        }
        return;
      }

      if (payload?.confirmed && payload.destination) {
        router.replace(payload.destination);
        router.refresh();
        return;
      }

      if (isMountedRef.current) {
        setConfirmationEmail(payload?.email || normalizedEmail);
      }
    } catch {
      if (isMountedRef.current) {
        setAuthError(
          "Registration failed. Please check your network connection.",
        );
      }
    } finally {
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="registration-heading"
      className="w-full rounded-2xl border border-slate-200 bg-white p-4.5 shadow-card sm:p-5.5 lg:p-6 lg:col-span-6 xl:col-span-5"
    >
      {confirmationEmail ? (
        <RegistrationConfirmation email={confirmationEmail} />
      ) : (
        <Stack>
          <div className="flex items-start justify-between gap-4">
            <Stack gap="xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-red">
                First-time setup
              </p>
              <h2 id="registration-heading" className="type-page-title">
                Create student account
              </h2>
              <p className="text-xs leading-5 text-slate-500">
                Already created a password?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-brand-blue hover:underline"
                >
                  Sign in here
                </Link>
              </p>
            </Stack>
            <div
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-brand-blue"
              aria-hidden="true"
            >
              <UserCheck className="size-5" />
            </div>
          </div>

          <Stack
            gap="sm"
            className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5"
          >
            <GoogleSignInButton
              label="Continue with Google"
              onError={setAuthError}
            />
            <p className="text-center text-xs leading-5 text-slate-500">
              I-Sharp students should use the email recorded by the academy.
            </p>
          </Stack>

          <div className="relative text-center">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200" />
            </div>
            <span className="relative bg-white px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              or create a password
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <RegisterField
              id="email"
              label="Email address"
              error={errors.email}
            >
              <div className="relative">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="student@example.com"
                  value={email}
                  disabled={isSubmitting}
                  required
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  className={cn(inputStyle, "pl-9")}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setErrors((current) => ({ ...current, email: undefined }));
                    setAuthError("");
                  }}
                />
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </RegisterField>

            <RegisterField
              id="password"
              label="Create password"
              error={errors.password}
            >
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={password}
                disabled={isSubmitting}
                required
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "password-error" : undefined
                }
                className={inputStyle}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrors((current) => ({
                    ...current,
                    password: undefined,
                  }));
                  setAuthError("");
                }}
              />
            </RegisterField>

            <RegisterField
              id="confirm-password"
              label="Confirm password"
              error={errors.confirmPassword}
            >
              <PasswordInput
                id="confirm-password"
                name="confirm-password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                disabled={isSubmitting}
                required
                hasLeftIcon
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword ? "confirm-password-error" : undefined
                }
                className={inputStyle}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setErrors((current) => ({
                    ...current,
                    confirmPassword: undefined,
                  }));
                  setAuthError("");
                }}
              />
            </RegisterField>

            {authError && (
              <div
                role="alert"
                className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                {authError === "existing-account" ? (
                  <span>
                    This email already has an account.{" "}
                    <Link
                      href="/login"
                      className="font-semibold underline hover:no-underline"
                    >
                      Sign in here
                    </Link>
                    , or use{" "}
                    <Link
                      href="/login"
                      className="font-semibold underline hover:no-underline"
                    >
                      Forgot password
                    </Link>
                    .
                  </span>
                ) : (
                  <span>{authError}</span>
                )}
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-11 w-full rounded-full bg-brand-red text-sm font-semibold text-white shadow-primary hover:bg-brand-red-hover"
            >
              {isSubmitting ? (
                <LoaderCircle
                  className="mr-2 size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <ShieldCheck className="mr-2 size-4" aria-hidden="true" />
              )}
              {isSubmitting
                ? "Creating account…"
                : "Create my student account"}
            </Button>
          </form>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
            <CheckCircle2
              className="mt-0.5 size-3.5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            Your password is handled by secure authentication. I-Sharp
            administrators cannot view it.
          </div>
        </Stack>
      )}
    </section>
  );
}

function RegisterField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${id}-error`}
          role="status"
          aria-live="polite"
          className="flex items-center gap-1 text-xs font-semibold text-rose-600"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
