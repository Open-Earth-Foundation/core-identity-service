"use client";

import { TextField } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useState } from "react";
import {
  AuthCard,
  AuthSubmit,
  formValues,
  postJson,
  useSignInTitle,
} from "@/components/AuthCard";
import { useBrand } from "@/components/BrandContext";
import { safeReturnTo } from "@/lib/safe-return-to";
import { useWithReturnTo } from "@/lib/use-return-to";

type Credentials = { email: string; password: string };

/**
 * Email and password first. The code step appears only when the account has an
 * authenticator: the API answers second_factor_required after a correct password.
 */
export default function LoginForm() {
  const brand = useBrand();
  const title = useSignInTitle();
  const withReturnTo = useWithReturnTo();
  // Set once the password is right and the account needs a code.
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [recovery, setRecovery] = useState(false);

  const signedIn = () => {
    // returnTo brings the user back to /oauth/authorize or /consent after
    // login. Only a path on this site is accepted.
    const returnTo = new URLSearchParams(window.location.search).get(
      "returnTo",
    );
    window.location.assign(safeReturnTo(returnTo));
  };

  if (credentials) {
    return (
      <AuthCard
        // A fresh card per step, so an error from one step doesn't stay on the next.
        key="code"
        title={recovery ? "Enter a recovery code" : "Enter your code"}
        lead={
          recovery
            ? "Use one of the recovery codes you saved when you set up your authenticator. Each works once."
            : `Open your authenticator app and enter the 6-digit code for ${credentials.email}.`
        }
        footer={
          <>
            <button
              type="button"
              className="auth-link"
              onClick={() => setRecovery(!recovery)}
            >
              {recovery
                ? "Use your authenticator instead"
                : "Use a recovery code instead"}
            </button>
            <button
              type="button"
              className="auth-link"
              onClick={() => {
                setCredentials(null);
                setRecovery(false);
              }}
            >
              Back
            </button>
          </>
        }
      >
        {({ csrfToken, setError, busy, setBusy }) => (
          <form
            className="auth-form"
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              setBusy(true);
              const { securityToken } = formValues(event);
              try {
                const result = await postJson("/api/auth/login/", {
                  ...credentials,
                  securityToken,
                  csrfToken,
                });
                if (!result.ok) {
                  const err = result.data.error as
                    { message?: string } | undefined;
                  setError(err?.message || "Sign-in failed.");
                  setBusy(false);
                  return;
                }
                signedIn();
              } catch {
                setError("Sign-in failed.");
                setBusy(false);
              }
            }}
          >
            <TextField
              key={recovery ? "recovery" : "code"}
              label={recovery ? "Recovery code" : "Authenticator code"}
              name="securityToken"
              type="text"
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode={recovery ? "text" : "numeric"}
              spellCheck={false}
            />
            <AuthSubmit busy={busy} disabled={!csrfToken}>
              {busy ? "Checking…" : "Continue"}
            </AuthSubmit>
          </form>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      key="password"
      title={title}
      lead={
        brand.clientName
          ? "Use your OpenEarth Identity account: one account for every app that uses it."
          : "Use your OpenEarth Identity account."
      }
      footer={
        <>
          <span>
            New here?{" "}
            <Link href={withReturnTo("/signup/")}>Create an account</Link>
          </span>
        </>
      }
    >
      {({ csrfToken, setError, busy, setBusy }) => (
        <form
          className="auth-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setBusy(true);
            const values = formValues(event);
            const entered = {
              email: values.email || "",
              password: values.password || "",
            };
            try {
              const result = await postJson("/api/auth/login/", {
                ...entered,
                csrfToken,
              });
              if (!result.ok) {
                const err = result.data.error as
                  { message?: string; code?: string } | undefined;
                if (err?.code === "second_factor_required") {
                  // The password was right; ask for the code next.
                  setCredentials(entered);
                  setBusy(false);
                  return;
                }
                setError(err?.message || "Sign-in failed.");
                setBusy(false);
                return;
              }
              signedIn();
            } catch {
              setError("Sign-in failed.");
              setBusy(false);
            }
          }}
        >
          <TextField
            label="Email"
            name="email"
            type="email"
            required
            autoComplete="username"
          />
          <div className="auth-field-with-link">
            <TextField
              label="Password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
            <Link
              href={withReturnTo("/forgot-password/")}
              className="auth-field-link"
            >
              Forgot password?
            </Link>
          </div>
          <AuthSubmit busy={busy} disabled={!csrfToken}>
            {busy ? "Signing in…" : "Sign in"}
          </AuthSubmit>
        </form>
      )}
    </AuthCard>
  );
}
