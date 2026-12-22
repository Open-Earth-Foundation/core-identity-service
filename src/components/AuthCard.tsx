"use client";

import { Alert, AppShell, Button, Card, Footer, TopBar } from "@open-earth-foundation/gds-react";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useBrand } from "@/components/BrandContext";
import { OpenEarthLogo, OpenEarthMark } from "@/components/OpenEarthLogo";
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
 * The page around the sign-in pages, in GDS 1.0's frame like the Digital
 * Service: the app that sent the person here (its logo and name) in the bar on
 * the blue ground, the form on the pane, "Secured by OpenEarth Identity" under
 * it, and OpenEarth's logo at the foot. OpenEarth Identity's own pages carry
 * its name in the bar instead.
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
    <AppShell.Root className="auth-frame">
      <AppShell.Top>
        <TopBar type="digital-service" start={<BrandLockup brand={brand} />} />
      </AppShell.Top>
      <AppShell.Main id="main" className="auth-pane">
        <div className="auth-stage">
          {children}
          {brand.clientName ? <SecuredBy /> : null}
        </div>
      </AppShell.Main>
      <Footer
        className="auth-foot"
        brand={
          <a className="auth-foot__brand" href="https://openearth.org" aria-label="OpenEarth Foundation">
            <OpenEarthLogo label="" className="auth-foot__logo" />
          </a>
        }
      />
    </AppShell.Root>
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

/** The app's logo and name in a white tile, or OpenEarth Identity's on its own pages. */
function BrandLockup({ brand }: { brand: Brand }) {
  if (!brand.clientName) {
    return (
      <span className="auth-brand">
        <OpenEarthMark className="auth-brand__swirl" />
        <span className="auth-brand__name">OpenEarth Identity</span>
      </span>
    );
  }
  return (
    <span className="auth-brand">
      <span className="auth-brand__tile" aria-hidden="true">
        {brand.logoUri ? (
          // A logo from the client's own site, any size: next/image would need
          // every client's host in next.config.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="auth-brand__logo" src={brand.logoUri} alt="" width={32} height={32} />
        ) : (
          brand.clientName.charAt(0).toUpperCase()
        )}
      </span>
      <span className="auth-brand__name">{brand.clientName}</span>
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
