import type { ReactNode } from "react";
import "@open-earth-foundation/gds-tokens/css";
import "@open-earth-foundation/gds-tokens/fonts.css";
import "@open-earth-foundation/gds-react/styles.css";
import "./globals.css";

export const metadata = {
  title: "OpenEarth Identity",
  description: "Sign in to OpenEarth apps and the GCoM Data Service platform",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // GDS 1.0 is light only, like the apps that send people here.
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
