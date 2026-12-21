import createHttpError from "http-errors";
import ClientService, { type ClientDto } from "@/backend/oauth/ClientService";
import { hasActiveGrant } from "@/backend/oauth/grants";
import { isAdminUser, isProtectedClient } from "@/lib/admin";
import { getOAuthAudience, getOAuthIssuer } from "@/lib/oauth-config";
import { verifyAccessToken } from "@/lib/oauth-signing";
import { User } from "@/models/User";

/** The person calling the developer API, from their access token. */
export interface DeveloperCaller {
  userId: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
}

/**
 * The portals whose users may call the developer API: client IDs in
 * `IDENTITY_DEVELOPER_PORTALS`, comma separated (for example `ds-shell`).
 */
export function isDeveloperPortal(clientId: string): boolean {
  return (process.env.IDENTITY_DEVELOPER_PORTALS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .includes(clientId);
}

/**
 * Requires an access token this server issued to one of the developer portals,
 * for a person with a verified email. The developer API takes no cookies, so a
 * page on another site can't use someone's session here.
 *
 * As with introspection, the token stops working as soon as the person's grant
 * for the portal is gone (they revoked it, or the portal was deleted), not
 * only when it expires.
 *
 * @throws a 401 without a valid token, a 403 for a token from another app or a
 * person without a verified email.
 */
export async function requireDeveloper(req: Request): Promise<DeveloperCaller> {
  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!bearer) {
    throw createHttpError.Unauthorized("Bearer access token required");
  }
  const token = verifyAccessToken(bearer[1], {
    issuer: getOAuthIssuer(req),
    audience: getOAuthAudience(req),
  });
  const clientId = typeof token.client_id === "string" ? token.client_id : "";
  if (!isDeveloperPortal(clientId)) {
    throw createHttpError.Forbidden(
      "Apps can only be registered from Digital Service.",
    );
  }

  const user = await User.findByPk(token.sub!);
  if (
    !user ||
    user.anonymizedAt ||
    !(await hasActiveGrant(clientId, user.userId))
  ) {
    throw createHttpError.Unauthorized("Invalid or expired access token");
  }
  if (!user.email || !user.emailVerifiedAt) {
    throw createHttpError.Forbidden(
      "Verify your email address before you register an app.",
    );
  }
  return {
    userId: user.userId,
    email: user.email.toLowerCase(),
    name: user.name ?? null,
    isAdmin: isAdminUser(user),
  };
}

/** @throws a 403 unless the caller is a platform admin. */
export function assertDeveloperAdmin(caller: DeveloperCaller): void {
  if (!caller.isAdmin) {
    throw createHttpError.Forbidden(
      "Only OpenEarth Identity admins can do this.",
    );
  }
}

/**
 * One of the caller's own apps. Someone else's app answers like an unknown one,
 * so the API doesn't say which ids exist.
 * @throws a 404 for an unknown app or someone else's.
 */
export async function ownClient(
  caller: DeveloperCaller,
  clientId: string,
): Promise<ClientDto> {
  const client = await ClientService.get(clientId);
  if (!client || client.ownerUserId !== caller.userId) {
    throw createHttpError.NotFound("No client with that id");
  }
  return client;
}

/**
 * In testing only an app's developer can sign in, so a protected app (the
 * platform's own) and one without a developer can't be put there.
 * @throws a 409 for either.
 */
export function assertCanBeInTesting(client: {
  clientId: string;
  ownerUserId: string | null;
}): void {
  if (isProtectedClient(client.clientId)) {
    throw createHttpError.Conflict(
      `${client.clientId} is a protected app (IDENTITY_PROTECTED_CLIENTS), so it can't be put in testing.`,
    );
  }
  if (!client.ownerUserId) {
    throw createHttpError.Conflict(
      "This app has no developer, so in testing nobody could sign in to it.",
    );
  }
}
