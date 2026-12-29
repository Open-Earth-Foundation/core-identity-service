import createHttpError from "http-errors";
import SessionService, { SESSION_COOKIE } from "@/backend/SessionService";
import { requestCookie } from "@/lib/request-cookie";
import { User } from "@/models/User";

/**
 * Requires a signed-in platform admin.
 *
 * Admins are listed in `IDENTITY_ADMIN_EMAILS`, comma separated. An entry is
 * either a full address (`ops@example.org`) or a domain suffix starting with
 * `@` (`@example.org`). The address must be verified, so nobody gains admin
 * rights by registering an admin's address first.
 *
 * Pass the request from an API route, which reads the session cookie from it;
 * pages leave it out and read the cookie Next has for them.
 *
 * @throws a 401 without a session and a 403 for a non-admin.
 */
export async function requireAdmin(
  req?: Request,
): Promise<{ userId: string; email: string }> {
  const user = req
    ? await sessionUserFrom(req)
    : (await SessionService.requireUser()).user;
  if (!isAdminUser(user)) {
    throw createHttpError.Forbidden("Admin access required.");
  }
  return { userId: user.userId, email: user.email!.toLowerCase() };
}

/**
 * Whether a user is a platform admin: a verified email in
 * `IDENTITY_ADMIN_EMAILS`, as an address or an `@domain` suffix.
 */
export function isAdminUser(user: {
  email?: string | null;
  emailVerifiedAt?: Date | null;
}): boolean {
  const email = user.email?.toLowerCase();
  if (!email || !user.emailVerifiedAt) return false;
  return (process.env.IDENTITY_ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .some((entry) =>
      entry.startsWith("@") ? email.endsWith(entry) : email === entry,
    );
}

/**
 * Apps listed in `IDENTITY_PROTECTED_CLIENTS`, comma separated client IDs: the
 * ones the platform itself signs in with, such as the Digital Service shell.
 * Deleting one, or giving it a new secret, would stop everyone signing in to it
 * until its own settings changed too, so the admin pages and API refuse both.
 * Its name, logo and redirect URIs can still be changed.
 */
export function isProtectedClient(clientId: string): boolean {
  return (process.env.IDENTITY_PROTECTED_CLIENTS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .includes(clientId);
}

/** @throws a 409 when the client is protected. */
export function assertNotProtected(clientId: string, change: string): void {
  if (isProtectedClient(clientId)) {
    throw createHttpError.Conflict(
      `${clientId} is a protected app (IDENTITY_PROTECTED_CLIENTS), so it can't be ${change}.`,
    );
  }
}

/**
 * Refuses a change sent from another site's page. Browsers send Origin with
 * every POST, PATCH and DELETE; a script such as curl sends none and still
 * needs an admin's session cookie.
 *
 * @throws a 403 when the Origin is not this server's.
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const own = [process.env.PUBLIC_ORIGIN, new URL(req.url).origin]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.replace(/\/+$/, ""));
  if (!own.includes(origin)) {
    throw createHttpError.Forbidden("Cross-site request refused.");
  }
}

/** The person a request's session cookie belongs to. @throws a 401. */
async function sessionUserFrom(req: Request): Promise<User> {
  const session = await SessionService.resolve(
    requestCookie(req, SESSION_COOKIE),
  );
  const user = session ? await User.findByPk(session.userId) : null;
  if (!user) throw createHttpError.Unauthorized("Not signed in");
  return user;
}
