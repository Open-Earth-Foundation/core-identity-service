"use client";

import { AppShell } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import type { ReactNode } from "react";
import AccountFrame from "@/components/AccountFrame";

/** The admin pages' frame: OpenEarth Identity's frame, with the Admin tag. */
export default function AdminFrame({
  email,
  isAdmin = true,
  children,
}: {
  email: string;
  /** False only on the page that tells someone they aren't an admin. */
  isAdmin?: boolean;
  children: ReactNode;
}) {
  return (
    <AccountFrame viewer={{ email, isAdmin }} section="admin">
      {children}
    </AccountFrame>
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
    <AdminFrame email={email} isAdmin={false}>
      <AppShell.Empty title="This page is for OpenEarth Identity admins">
        <p>
          You&apos;re signed in as {email || "an account without an email"}. Ask
          an admin to add your address to the admin list.
        </p>
      </AppShell.Empty>
    </AdminFrame>
  );
}

/** Above an app's title: back to the list of apps (the admin's, or your own). */
export function BackToApps({
  href = "/admin/apps/",
  label = "All apps",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link className="admin-back" href={href}>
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
      {label}
    </Link>
  );
}
