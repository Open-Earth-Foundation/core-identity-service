"use client";

import { AppShell, Button } from "@oef/gds-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { AppsIcon, ShieldIcon, UserIcon } from "./icons";

/**
 * The admin pages' frame: the GDS app shell, as in OpenEarth's other
 * products, with OpenEarth Identity's name and the signed-in admin.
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
      <AppShell.TopBar
        brand={
          <Link className="admin-brand" href="/admin/apps/">
            <span className="admin-brand__mark" aria-hidden="true">
              <ShieldIcon />
            </span>
            <span>OpenEarth Identity</span>
            <span className="admin-brand__tag">Admin</span>
          </Link>
        }
        actions={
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
              variant="ghost"
              size="sm"
              onClick={signOut}
              disabled={signingOut}
            >
              Sign out
            </Button>
          </>
        }
      />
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
