/**
 * Accept only same-origin path redirects (blocks open redirects).
 */
export function safeReturnTo(
  value: string | null | undefined,
  fallback = "/account/security/",
): string {
  if (
    value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\")
  ) {
    return value;
  }
  return fallback;
}

/**
 * `path` with `?returnTo=` kept, so the person still ends up back in the app
 * that sent them, and the page still shows that app.
 */
export function withReturnTo(
  path: string,
  returnTo: string | null | undefined,
): string {
  return returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path;
}
