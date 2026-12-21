"use client";

import { Alert, Button, Card } from "@oef/gds-react";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useBrand } from "@/components/BrandContext";
import { IDENTITY_BRAND, type Brand } from "@/lib/brand-types";

type Props = {
  title: string;
  lead?: ReactNode;
  children: (ctx: {
    csrfToken: string;
    setError: (message: string) => void;
    busy: boolean;
    setBusy: (busy: boolean) => void;
  }) => ReactNode;
  footer?: ReactNode;
  /** OpenEarth Identity's own pages (account security) never take a client's brand. */
  identityOnly?: boolean;
  className?: string;
};

/**
 * The page around the sign-in pages: the brand of the app that sent the person
 * here (its logo and name) at the top, "Secured by OpenEarth Identity" at the
 * bottom.
 */
export function AuthPage({
  identityOnly,
  children,
}: {
  /** OpenEarth Identity's own pages never take a client's brand. */
  identityOnly?: boolean;
  children: ReactNode;
}) {
  const clientBrand = useBrand();
  const brand = identityOnly ? IDENTITY_BRAND : clientBrand;
  return (
    <div className="auth-page">
      <header className="auth-header">
        <BrandLockup brand={brand} />
      </header>
      <main className="auth-main">{children}</main>
      {brand.clientName ? (
        <footer className="auth-page-footer">
          <ShieldIcon />
          <span>
            Secured by <strong>OpenEarth Identity</strong>
          </span>
        </footer>
      ) : null}
    </div>
  );
}

/** Loads a CSRF token and wraps an auth form in a card on an AuthPage. */
export function AuthCard({ title, lead, children, footer, identityOnly, className }: Props) {
  const [csrfToken, setCsrfToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Abort in-flight CSRF fetches on unmount. React Strict Mode remounts this
    // card; a late Set-Cookie from the first request would otherwise overwrite
    // op_csrf while React state still holds the second token → 403 on login.
    const ac = new AbortController();
    void fetch("/api/auth/csrf/", {
      credentials: "include",
      signal: ac.signal,
    })
      .then((r) => r.json())
      .then((data: { csrfToken?: string }) => {
        if (data.csrfToken) setCsrfToken(data.csrfToken);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Could not prepare the form. Reload and try again.");
      });
    return () => ac.abort();
  }, []);

  return (
    <AuthPage identityOnly={identityOnly}>
      <Card
        className={["auth-card", className].filter(Boolean).join(" ")}
        elevated
        footer={footer ? <div className="auth-footer">{footer}</div> : undefined}
      >
        <h1 className="auth-title">{title}</h1>
        {lead ? <p className="auth-lead">{lead}</p> : null}
        {error ? (
          <Alert kind="critical" title={error} className="auth-alert" />
        ) : null}
        {children({ csrfToken, setError, busy, setBusy })}
      </Card>
    </AuthPage>
  );
}

/** The app's logo and name, or OpenEarth Identity's on its own pages. */
function BrandLockup({ brand }: { brand: Brand }) {
  const name = brand.clientName ?? "OpenEarth Identity";
  return (
    <span className="auth-brand">
      {brand.logoUri ? (
        // A logo from the client's own site, any size: next/image would need
        // every client's host in next.config.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="auth-brand__logo" src={brand.logoUri} alt="" width={32} height={32} />
      ) : (
        <span className="auth-brand__mark" aria-hidden="true">
          {brand.clientName ? brand.clientName.charAt(0).toUpperCase() : <ShieldIcon />}
        </span>
      )}
      <span className="auth-brand__name">{name}</span>
    </span>
  );
}

function ShieldIcon() {
  return (
    <svg
      className="auth-shield"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
    </svg>
  );
}

/** Sign-in pages: "Sign in to Digital Service", or "Sign in" on OpenEarth Identity's own. */
export function useSignInTitle(): string {
  const brand = useBrand();
  return brand.clientName ? `Sign in to ${brand.clientName}` : "Sign in";
}

export async function postJson(
  path: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

export function formValues(event: FormEvent<HTMLFormElement>) {
  const form = new FormData(event.currentTarget);
  const out: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export function AuthSubmit({
  busy,
  disabled,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button type="submit" disabled={busy || disabled} className="auth-submit">
      {children}
    </Button>
  );
}
