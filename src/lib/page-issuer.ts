import { headers } from "next/headers";

/**
 * The issuer, as /.well-known/openid-configuration reports it
 * (getOAuthIssuer), for a page, which has no Request: OAUTH_ISSUER, else
 * PUBLIC_ORIGIN, else the address the page was asked for.
 */
export async function pageIssuer(): Promise<string> {
  const configured = process.env.OAUTH_ISSUER || process.env.PUBLIC_ORIGIN;
  if (configured) return configured.replace(/\/+$/, "");
  const head = await headers();
  const host = head.get("host") ?? "localhost:3000";
  const proto = head.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
