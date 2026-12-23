"use client";

import { AppShell, Button, Tag } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { IdentityBar, IdentityBrand, SkipLink } from "@/components/IdentityBar";

/**
 * The admin pages' frame, after CityCatalyst's admin: the blue bar with
 * OpenEarth Identity's name, an Admin tag and the signed-in admin, and the page
 * on white under it, in one centred column.
 */
export default function AdminFrame({
  email,
  children,
}: {
  email: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      const res = await fetch("/api/auth/csrf/", { credentials: "include" });
      const { csrfToken } = (await res.json()) as { csrfToken?: string };
      await fetch("/api/auth/logout/", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ csrfToken }),
      });
    } finally {
      router.push("/login/?returnTo=%2Fadmin%2Fapps%2F");
      router.refresh();
    }
  }

  return (
    <div className="oe-page">
      <SkipLink />
      <IdentityBar
        start={
          <Link className="admin-brand" href="/admin/apps/">
            <IdentityBrand />
            <Tag on="inverse">Admin</Tag>
          </Link>
        }
        end={
          <>
            <Link className="admin-user" href="/account/security/">
              {email ? (
                <>
                  <span className="admin-visually-hidden">Your account: </span>
                  {email}
                </>
              ) : (
                "Your account"
              )}
            </Link>
            <Button
              variant="secondary"
              on="inverse"
              size="sm"
              className="admin-sign-out"
              onClick={signOut}
              disabled={signingOut}
            >
              Sign out
            </Button>
          </>
        }
      />
      <main id="main" className="admin-main">
        {children}
      </main>
    </div>
  );
}

/**
 * A page's heading, as on CityCatalyst's admin: a way back above it, the title
 * and what the page is for, and the page's main action on the right.
 */
export function AdminHeader({
  title,
  description,
  context,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="admin-header">
      {context ? <div className="admin-header__context">{context}</div> : null}
      <div className="admin-header__row">
        <div className="admin-header__text">
          <h1 className="admin-header__title">{title}</h1>
          {description ? (
            <p className="admin-header__description">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="admin-header__actions">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

/** For someone signed in without admin rights. */
export function NotAllowed({ email }: { email: string }) {
  return (
    <AdminFrame email={email}>
      <AppShell.Empty title="This page is for OpenEarth Identity admins">
        <p>
          You&apos;re signed in as {email || "an account without an email"}. Ask
          an admin to add your address to the admin list.
        </p>
      </AppShell.Empty>
    </AdminFrame>
  );
}

/** Above an app's title: back to the list of apps. */
export function BackToApps() {
  return (
    <Link className="admin-back" href="/admin/apps/">
      <svg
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
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      All apps
    </Link>
  );
}
