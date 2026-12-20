"use client";

import { createContext, useContext, type ReactNode } from "react";
import { IDENTITY_BRAND, type Brand } from "@/lib/brand-types";

const BrandContext = createContext<Brand>(IDENTITY_BRAND);

/** Gives the sign-in pages the brand the root layout read from the request. */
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
