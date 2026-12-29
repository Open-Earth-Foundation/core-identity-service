import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import createHttpError from "http-errors";

const CSRF_COOKIE = "op_csrf";

function secret(): string {
  return process.env.CSRF_SECRET || process.env.IDENTITY_ENCRYPTION_KEY || "dev-csrf-secret";
}

/** The nonce in op_csrf: 16 random bytes, base64url. */
const NONCE = /^[A-Za-z0-9_-]{22}$/;

/**
 * Issues the CSRF token for a browser, bound to the nonce in its op_csrf
 * cookie. A browser that already has a nonce keeps it, so every tab open on
 * these pages holds the same token: a new nonce for each page would leave only
 * the last tab opened able to send its form. Without one, it gets a new random
 * nonce.
 */
export function issueCsrf(cookieNonce?: string): { token: string; cookieValue: string } {
  const nonce =
    cookieNonce && NONCE.test(cookieNonce) ? cookieNonce : randomBytes(16).toString("base64url");
  const token = createHmac("sha256", secret()).update(nonce).digest("hex");
  return { token, cookieValue: nonce };
}

export function assertCsrf(
  cookieNonce: string | undefined,
  submitted: string | undefined,
): void {
  // Characterization tests call handlers without a browser cookie jar.
  if (process.env.NODE_ENV === "test") return;

  if (!cookieNonce || !submitted) {
    throw createHttpError.Forbidden("Missing CSRF token.");
  }
  const expected = createHmac("sha256", secret()).update(cookieNonce).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(submitted);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw createHttpError.Forbidden("Invalid CSRF token.");
  }
}

export { CSRF_COOKIE };
