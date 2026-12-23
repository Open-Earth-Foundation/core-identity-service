import { cache } from "react";
import ClientService from "@/backend/oauth/ClientService";
import { logger } from "@/lib/logger";
import { db } from "@/models";
import { IDENTITY_BRAND, type Brand } from "@/lib/brand-types";
import { safeReturnTo } from "@/lib/safe-return-to";

/** Where a returnTo hands the person back to an app once they are signed in. */
const HANDOFF_PATHS = new Set([
  "/oauth/authorize/",
  "/oauth/authorize",
  "/consent/",
  "/consent",
]);

/**
 * The name and logo of the app a sign-in request will return to, when the
 * request names a registered app and one of its registered return addresses.
 * Otherwise OpenEarth Identity's own brand: branding never blocks a sign-in.
 * Only a name and a logo are read, never a right.
 */
export const brandForApp = cache(
  async (
    clientId: string | undefined,
    redirectUri: string | undefined,
  ): Promise<Brand> => {
    if (!clientId || !redirectUri || clientId.length > 64) {
      return IDENTITY_BRAND;
    }
    try {
      if (!db.initialized) await db.initialize();
      const client = await ClientService.get(clientId);
      if (!client?.redirectUris.includes(redirectUri)) return IDENTITY_BRAND;
      const name = client.name.en ?? Object.values(client.name)[0];
      if (!name) return IDENTITY_BRAND;
      return { clientName: name, logoUri: client.logoUri };
    } catch (err) {
      logger.warn({ err: String(err) }, "Could not load the app's brand");
      return IDENTITY_BRAND;
    }
  },
);

/**
 * The brand for a page that sends the person on to `returnTo` once they are
 * signed in. It is the app's only when `returnTo` goes back to the authorize
 * endpoint or the consent page for that app, so the page shows the app the
 * person will actually land in. Anything else is OpenEarth Identity's own.
 */
export async function brandForReturnTo(
  returnTo: string | undefined,
): Promise<Brand> {
  if (!returnTo || safeReturnTo(returnTo, "") !== returnTo) {
    return IDENTITY_BRAND;
  }
  let url: URL;
  try {
    url = new URL(returnTo, "http://identity.invalid");
  } catch {
    return IDENTITY_BRAND;
  }
  if (!HANDOFF_PATHS.has(url.pathname)) return IDENTITY_BRAND;
  return brandForApp(
    url.searchParams.get("client_id") ?? undefined,
    url.searchParams.get("redirect_uri") ?? undefined,
  );
}

/** One query value from a page's searchParams: a repeated key counts as none. */
export function queryValue(
  value: string | string[] | undefined,
): string | undefined {
  return typeof value === "string" ? value : undefined;
}
