/**
 * One cookie from a request's Cookie header. For route handlers that take the
 * request itself, so they also run outside Next.js, as in the tests.
 */
export function requestCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return undefined;
}
