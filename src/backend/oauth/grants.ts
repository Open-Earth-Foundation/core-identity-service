import { QueryTypes } from "sequelize";
import { OAuthClientAuthz } from "@/models/OAuthClientAuthz";

/** The scopes in a space-separated scope string, each once, sorted. */
export function scopeList(scope: string): string[] {
  return [...new Set(scope.split(" ").filter(Boolean))].sort();
}

/**
 * The scopes a user allowed a client, or null without a grant. Reads only.
 */
export async function grantedScopes(
  clientId: string,
  userId: string,
): Promise<string[] | null> {
  const grant = await OAuthClientAuthz.findOne({ where: { clientId, userId } });
  return grant ? scopeList(grant.scope) : null;
}

/**
 * Whether a user already allowed a client every scope in `scope`. Reads only.
 * A request for a scope they never allowed needs their consent again.
 */
export async function grantCovers(
  clientId: string,
  userId: string,
  scope: string,
): Promise<boolean> {
  const granted = await grantedScopes(clientId, userId);
  return (
    granted !== null && scopeList(scope).every((item) => granted.includes(item))
  );
}

/**
 * Whether a user's authorization of an OAuth client is still in place. Reads
 * only. Use this to answer a question about a token (introspection), where
 * asking must not count as the app being used.
 *
 * Deleting an OAuth client deletes its grants (ON DELETE CASCADE), so an
 * active grant also means the client still exists.
 */
export async function hasActiveGrant(
  clientId: string,
  userId: string,
): Promise<boolean> {
  const grant = await OAuthClientAuthz.findOne({ where: { clientId, userId } });
  return grant !== null;
}

/**
 * Whether a user's authorization of an OAuth client is still in place, and
 * records that it was just used.
 *
 * This is what makes revoking an app take effect on the next refresh, even
 * though access tokens stay valid until they expire.
 */
export async function isGrantActive(
  clientId: string,
  userId: string,
): Promise<boolean> {
  const grant = await OAuthClientAuthz.findOne({ where: { clientId, userId } });
  if (!grant) return false;
  await grant.update({ lastUsed: new Date() });
  return true;
}

/**
 * Records a user's consent for a client to `scope`, adding it to what they
 * allowed before, and refreshes `lastUsed`. Called when a code is issued.
 * One statement, so two sign-ins at once both keep their scopes.
 */
export async function recordGrant(
  clientId: string,
  userId: string,
  scope: string,
): Promise<void> {
  await OAuthClientAuthz.sequelize!.query(
    `INSERT INTO "OAuthClientAuthz" (client_id, user_id, scope, last_used, created)
          VALUES (:clientId, :userId, :scope, now(), now())
     ON CONFLICT (client_id, user_id) DO UPDATE
             SET last_used = now(),
                 scope = (
                   SELECT string_agg(DISTINCT item, ' ' ORDER BY item)
                     FROM unnest(string_to_array(
                            "OAuthClientAuthz".scope || ' ' || EXCLUDED.scope, ' '
                          )) AS item
                    WHERE item <> ''
                 )`,
    {
      replacements: { clientId, userId, scope: scopeList(scope).join(" ") },
      type: QueryTypes.INSERT,
    },
  );
}
