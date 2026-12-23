"use client";

import { Button, Tag } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { IdentityBar, IdentityBrand, SkipLink } from "@/components/IdentityBar";

export type FrameSection = "docs" | "apps" | "admin";

/** Who is looking: null when nobody is signed in (the docs are public). */
export type FrameViewer = { email: string; isAdmin: boolean } | null;

/**
 * The frame of OpenEarth Identity's pages for builders and admins, after
 * CityCatalyst's admin: the blue bar with OpenEarth Identity's name and a tag
 * for the part you are in, the way to the developer docs, your apps and (for
 * admins) the admin, and the signed-in person; the page on white under it, in
 * one centred column.
 */
export default function AccountFrame({
  viewer,
  section,
  wide = false,
  children,
}: {
  viewer: FrameViewer;
  section: FrameSection;
  /** For the docs: no column of their own, they lay out their own. */
  wide?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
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
      router.push(`/login/?returnTo=${encodeURIComponent(pathname)}`);
      router.refresh();
    }
  }

  const links: { href: string; label: string; section: FrameSection }[] = [
    { href: "/developers/", label: "Docs", section: "docs" },
    { href: "/developers/apps/", label: "Your apps", section: "apps" },
    ...(viewer?.isAdmin
      ? [{ href: "/admin/apps/", label: "Admin", section: "admin" as const }]
      : []),
  ];

  return (
    <div className="oe-page">
      <SkipLink />
      <IdentityBar
        start={
          <Link
            className="admin-brand"
            href={section === "admin" ? "/admin/apps/" : "/developers/"}
          >
            <IdentityBrand />
            <Tag on="inverse">
              {section === "admin" ? "Admin" : "Developers"}
            </Tag>
          </Link>
        }
        end={
          <>
            <nav className="oe-nav" aria-label="OpenEarth Identity">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="oe-nav__link"
                  aria-current={link.section === section ? "page" : undefined}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            {viewer ? (
              <>
                <Link className="admin-user" href="/account/security/">
                  {viewer.email ? (
                    <>
                      <span className="admin-visually-hidden">
                        Your account:{" "}
                      </span>
                      {viewer.email}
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
            ) : (
              <Button
                variant="secondary"
                on="inverse"
                size="sm"
                className="admin-sign-out"
                nativeButton={false}
                render={
                  <Link
                    href={`/login/?returnTo=${encodeURIComponent(pathname)}`}
                  />
                }
              >
                Sign in
              </Button>
            )}
          </>
        }
      />
      <main id="main" className={wide ? "docs-main" : "admin-main"}>
        {children}
      </main>
    </div>
  );
}
