import { cookies } from "next/headers";
import { cache } from "react";
import ClientService from "@/backend/oauth/ClientService";
import { logger } from "@/lib/logger";
import { db } from "@/models";
import { IDENTITY_BRAND, type Brand } from "@/lib/brand-types";

/**
 * Set by /oauth/authorize when it sends someone to sign in or to the consent
 * page: the id of the client that asked. Only a name and a logo are read from
 * it, never a right.
 */
export const CLIENT_COOKIE = "op_client";

/** Long enough to sign in, create an account or reset a password. */
export const CLIENT_COOKIE_MAX_AGE = 60 * 60;

/**
 * The brand for the sign-in pages, from the client that sent the person here.
 * Falls back to OpenEarth Identity: branding never blocks a sign-in. Read once
 * per request, though the layout and the page's metadata both ask.
 */
export const currentBrand = cache(async (): Promise<Brand> => {
  const clientId = (await cookies()).get(CLIENT_COOKIE)?.value;
  if (!clientId || clientId.length > 64) return IDENTITY_BRAND;
  try {
    if (!db.initialized) await db.initialize();
    const client = await ClientService.get(clientId);
    const name = client
      ? (client.name.en ?? Object.values(client.name)[0])
      : undefined;
    if (!client || !name) return IDENTITY_BRAND;
    return { clientName: name, logoUri: client.logoUri };
  } catch (err) {
    logger.warn({ err: String(err) }, "Could not load the client's brand");
    return IDENTITY_BRAND;
  }
});
