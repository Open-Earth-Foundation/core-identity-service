import { z } from "zod";

/** Two-letter language code to text, as in the OAuthClientI18N table. */
export const langMap = (maxLength: number) =>
  z.record(z.string().length(2), z.string().max(maxLength));

/** The host names of this machine, where plain http is allowed for development. */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * An https address, or http on this machine (localhost, 127.0.0.1 or [::1])
 * for development, as RFC 9700 section 2.6 and RFC 8252 section 8.3 ask. No
 * user name or password in it.
 */
export function isSecureWebUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  return (
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))
  );
}

/**
 * Where the identity service sends a person back with a sign-in code. Compared
 * exactly, so no wildcards, and no fragment (RFC 6749 section 3.1.2).
 */
export const redirectUris = z
  .array(
    z
      .string()
      .url()
      .max(2048)
      .refine((uri) => !uri.includes("#"), "No fragment allowed")
      .refine(
        isSecureWebUrl,
        "Use an https address. Plain http is only for localhost, 127.0.0.1 or [::1].",
      ),
  )
  .min(1)
  .max(20);

/** Shown on the sign-in pages. https, or http on localhost for development. */
export const logoUri = z
  .string()
  .url()
  .max(2048)
  .refine(isSecureWebUrl, "Use an https address");

/** POST /api/admin/clients/ */
export const newClientRequest = z.object({
  redirectUris,
  name: langMap(64).refine(
    (names) => Boolean(names.en),
    "An English name is required",
  ),
  description: langMap(2000).optional(),
  // Send a secret to make a confidential client, or ask for one with
  // generateSecret. Leave both out for PKCE only.
  secret: z.string().min(16).max(256).optional(),
  generateSecret: z.boolean().optional(),
  firstParty: z.boolean().optional(),
  logoUri: logoUri.optional(),
});

/** PATCH /api/admin/clients/{clientId}/: a field left out stays as it is. */
export const updateClientRequest = z.object({
  redirectUris: redirectUris.optional(),
  name: langMap(64).optional(),
  description: langMap(2000).optional(),
  firstParty: z.boolean().optional(),
  logoUri: logoUri.nullable().optional(),
  // In testing, only the app's developer can sign in. Opening it is its review.
  testing: z.boolean().optional(),
  // Why it goes back to testing, kept with the decision.
  reason: z.string().trim().max(2000).optional(),
});

/**
 * POST /api/developer/clients/: what a developer sets on their own app. Trust,
 * test mode and the secret are not theirs to choose, so any other field is
 * refused.
 */
export const developerNewClientRequest = z.strictObject({
  redirectUris,
  name: langMap(64).refine(
    (names) => Boolean(names.en),
    "An English name is required",
  ),
  description: langMap(2000).optional(),
  logoUri: logoUri.optional(),
});

/** PATCH /api/developer/clients/{clientId}/: a field left out stays as it is. */
export const developerUpdateClientRequest = z.strictObject({
  redirectUris: redirectUris.optional(),
  name: langMap(64).optional(),
  description: langMap(2000).optional(),
  logoUri: logoUri.nullable().optional(),
});
