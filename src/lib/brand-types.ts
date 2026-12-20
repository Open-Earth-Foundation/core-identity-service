/**
 * Who the sign-in pages are for: the app that sent the person here, or
 * OpenEarth Identity itself. Safe to import from client components.
 */
export type Brand = {
  /** The app's name, e.g. "Digital Service". Null on OpenEarth Identity's own pages. */
  clientName: string | null;
  /** The app's logo (OAuthClient.logo_uri). Null when it has none. */
  logoUri: string | null;
};

export const IDENTITY_BRAND: Brand = { clientName: null, logoUri: null };
