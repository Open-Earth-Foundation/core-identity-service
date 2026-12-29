import type { ReactNode } from "react";
import { OpenEarthMark } from "@/components/OpenEarthLogo";

/*
 * OpenEarth Identity's page frame, after CityCatalyst's: a blue bar across the
 * top (the Digital Service's blue), and the page in white under it. The sign-in
 * pages and the admin share it.
 */

/** The first stop for the keyboard: straight to the page's content. */
export function SkipLink({
  children = "Skip to content",
}: {
  children?: ReactNode;
}) {
  return (
    <a className="oe-skip" href="#main">
      {children}
    </a>
  );
}

/** The blue bar: a brand at the start, and the account at the end on the admin. */
export function IdentityBar({
  start,
  end,
}: {
  start: ReactNode;
  end?: ReactNode;
}) {
  return (
    <header className="oe-bar">
      <div className="oe-bar__start">{start}</div>
      {end ? <div className="oe-bar__end">{end}</div> : null}
    </header>
  );
}

/** The OpenEarth swirl and "OpenEarth Identity", white on the bar. */
export function IdentityBrand() {
  return (
    <span className="oe-brand">
      <OpenEarthMark className="oe-brand__mark" />
      <span className="oe-brand__name">OpenEarth Identity</span>
    </span>
  );
}
