"use client";

import { Alert, Button } from "@open-earth-foundation/gds-react";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useBrand } from "@/components/BrandContext";
import { IdentityBar, IdentityBrand, SkipLink } from "@/components/IdentityBar";
import { OpenEarthMark } from "@/components/OpenEarthLogo";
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
 * The page around the sign-in pages, after CityCatalyst's: the blue bar with
 * the app that sent the person here (its logo and name), and the form in one
 * narrow column on white, with "Secured by OpenEarth Identity" under it. On
 * OpenEarth Identity's own pages the bar carries its swirl and name instead, so
 * the OpenEarth mark is on the page once either way.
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
    <div className="oe-page">
      <SkipLink />
      <IdentityBar start={<BrandLockup brand={brand} />} />
      <main id="main" className="auth-main">
        {children}
        {brand.clientName ? <SecuredBy /> : null}
      </main>
    </div>
  );
}

/** A page's content in the column: its heading and text, and links at the foot. */
export function AuthPanel({
  footer,
  className,
  children,
}: {
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={["auth-panel", className].filter(Boolean).join(" ")}>
      {children}
      {footer ? <div className="auth-footer">{footer}</div> : null}
    </section>
  );
}

/** Under the form when an app sent the person here: who keeps the account safe. */
function SecuredBy() {
  return (
    <p className="auth-secured">
      <ShieldIcon />
      <span>Secured by</span>
      <span className="auth-secured__name">
        <OpenEarthMark className="auth-secured__mark" />
        OpenEarth Identity
      </span>
    </p>
  );
}

/** Loads a CSRF token and puts an auth form in the column of an AuthPage. */
export function AuthCard({
  title,
  lead,
  children,
  footer,
  identityOnly,
  className,
}: Props) {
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
      <AuthPanel className={className} footer={footer}>
        <h1 className="auth-title">{title}</h1>
        {lead ? <p className="auth-lead">{lead}</p> : null}
        {error ? (
          <Alert kind="critical" title={error} className="auth-alert" />
        ) : null}
        {children({ csrfToken, setError, busy, setBusy })}
      </AuthPanel>
    </AuthPage>
  );
}

/** The app's logo and name, its logo in a white tile; or OpenEarth Identity's on its own pages. */
function BrandLockup({ brand }: { brand: Brand }) {
  if (!brand.clientName) return <IdentityBrand />;
  return (
    <span className="oe-brand">
      <span className="oe-brand__tile" aria-hidden="true">
        {brand.logoUri ? (
          // A logo from the client's own site, any size: next/image would need
          // every client's host in next.config.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="oe-brand__logo"
            src={brand.logoUri}
            alt=""
            width={32}
            height={32}
          />
        ) : (
          brand.clientName.charAt(0).toUpperCase()
        )}
      </span>
      <span className="oe-brand__name">{brand.clientName}</span>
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
