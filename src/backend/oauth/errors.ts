import createHttpError from "http-errors";

/**
 * A code, refresh token or grant that can't be used (RFC 6749 section 5.2):
 * unknown, expired, spent, for another client or redirect URI, failing PKCE,
 * or for an app the person removed. The token endpoint answers it as
 * `{ "error": "invalid_grant" }`.
 */
export function invalidGrant(description: string) {
  return createHttpError(400, description, { code: "invalid_grant" });
}
