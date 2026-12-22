"use client";

import { AppShell, Button, Tag, TopBar } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { OpenEarthMark } from "@/components/OpenEarthLogo";
import { AppsIcon, UserIcon } from "./icons";

/**
 * The admin pages' frame: GDS 1.0's app shell on the Digital Service's blue,
 * like the sign-in pages, with OpenEarth Identity's name and the signed-in admin
 * in the bar and the side navigation beside the pane.
 */
export default function AdminFrame({
  email,
  section,
  children,
}: {
  email: string;
  section?: "apps";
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
    <AppShell.Root className="admin-shell">
      <AppShell.Top>
        <TopBar
          type="digital-service"
          start={
            <Link className="admin-brand" href="/admin/apps/">
              <OpenEarthMark className="admin-brand__swirl" />
              <span className="admin-brand__name">OpenEarth Identity</span>
              <Tag on="inverse">Admin</Tag>
            </Link>
          }
          account={
            <div className="admin-account">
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
            </div>
          }
        />
      </AppShell.Top>
      <AppShell.SideNav aria-label="Admin">
        <AppShell.NavGroup>Manage</AppShell.NavGroup>
        <AppShell.NavItem
          href="/admin/apps/"
          icon={<AppsIcon />}
          current={section === "apps"}
        >
          Apps
        </AppShell.NavItem>
        <AppShell.NavGroup>You</AppShell.NavGroup>
        <AppShell.NavItem href="/account/security/" icon={<UserIcon />}>
          Your account
        </AppShell.NavItem>
      </AppShell.SideNav>
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell.Root>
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
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      All apps
    </Link>
  );
}
