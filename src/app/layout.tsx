import type { ReactNode } from "react";
import "@open-earth-foundation/gds-tokens/css";
import "@open-earth-foundation/gds-tokens/fonts.css";
import "@open-earth-foundation/gds-react/styles.css";
import "./globals.css";
import { BrandProvider } from "@/components/BrandContext";
import { currentBrand } from "@/lib/brand";

export const metadata = {
  title: "OpenEarth Identity",
  description: "Sign in to OpenEarth apps and the GCoM Data Service platform",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // The sign-in pages carry the name and logo of the app that sent the person here.
  const brand = await currentBrand();
  return (
    // GDS 1.0 is light only, like the apps that send people here.
    <html lang="en">
      <body>
        <BrandProvider brand={brand}>{children}</BrandProvider>
      </body>
    </html>
  );
}
