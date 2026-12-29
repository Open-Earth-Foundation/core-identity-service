"use client";

import { createContext, useContext, type ReactNode } from "react";
import { IDENTITY_BRAND, type Brand } from "@/lib/brand-types";

const BrandContext = createContext<Brand>(IDENTITY_BRAND);

/**
 * Gives a sign-in page the brand of the app it will return the person to, read
 * by the page from its own query (see brandForReturnTo). Without it, the page
 * is OpenEarth Identity's own.
 */
export function BrandProvider({
  brand,
  children,
}: {
  brand: Brand;
  children: ReactNode;
}) {
  return (
    <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>
  );
}

export function useBrand(): Brand {
  return useContext(BrandContext);
}
