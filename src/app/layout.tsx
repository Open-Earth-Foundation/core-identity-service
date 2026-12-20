import type { ReactNode } from "react";
import "@oef/gds-tokens/css";
import "@oef/gds-react/styles.css";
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
    // Light only, like GDS 1.0 and the apps that send people here: without
    // data-theme, GDS follows the device's dark setting.
    <html lang="en" data-theme="light">
      <body>
        <BrandProvider brand={brand}>{children}</BrandProvider>
      </body>
    </html>
  );
}
