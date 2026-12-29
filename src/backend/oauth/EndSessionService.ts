import ClientService from "@/backend/oauth/ClientService";
import { db } from "@/models";
import { OAuthTokenType, verifyOAuthToken } from "@/lib/oauth-signing";

/** What an app sends to end_session_endpoint (OIDC RP-Initiated Logout 1.0, section 2). */
export interface EndSessionInput {
  client_id?: string | null;
  id_token_hint?: string | null;
  post_logout_redirect_uri?: string | null;
  state?: string | null;
}

/** How to answer an end-session request. */
export interface EndSessionPlan {
  /** The app that asked: `client_id`, or the audience of the ID token hint. */
  clientId: string | null;
  /**
   * Where the browser goes afterwards: `post_logout_redirect_uri` with the
   * app's `state` when it is one of that app's registered redirect URIs,
   * otherwise the sign-in page.
   */
  redirectUrl: string;
  /** The person the ID token hint was issued for. Null without a valid hint. */
  hintSub: string | null;
}

/** Longer than any ID token this service signs. */
const MAX_HINT_LENGTH = 8192;

/**
 * Reads `id_token_hint`: an ID token this service issued, to `clientId` when
 * the request names one. An expired one still counts, as the specification
 * allows: it only says who the app signed in.
 * @returns the token's audience and subject, or null when it isn't valid.
 */
function readHint(
  hint: string | null | undefined,
  clientId: string | null,
  issuer: string,
): { aud: string; sub: string } | null {
  if (!hint || hint.length > MAX_HINT_LENGTH) return null;
  try {
    const payload = verifyOAuthToken(hint, OAuthTokenType.Id, {
      issuer,
      ignoreExpiration: true,
      ...(clientId ? { audience: clientId } : {}),
    });
    const aud = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
    if (typeof aud !== "string" || typeof payload.sub !== "string") return null;
    return { aud, sub: payload.sub };
  } catch {
    return null;
  }
}

/**
 * Works out an end-session request: which app asked, where to send the
 * browser, and whose sign-in the app says it is ending. The caller decides
 * whether that is proof enough to end the session (it is when `hintSub` is
 * the signed-in person) or whether to ask the person first.
 */
export async function planEndSession(
  input: EndSessionInput,
  issuer: string,
): Promise<EndSessionPlan> {
  const named = input.client_id || null;
  const hint = readHint(input.id_token_hint, named, issuer);
  const clientId = named ?? hint?.aud ?? null;

  let redirectUrl = `${issuer}/login/`;
  const postLogout = input.post_logout_redirect_uri;
  if (clientId && postLogout && clientId.length <= 64) {
    if (!db.initialized) await db.initialize();
    if (await ClientService.findClientByRedirectUri(clientId, postLogout)) {
      const url = new URL(postLogout);
      if (input.state) url.searchParams.set("state", input.state);
      redirectUrl = url.toString();
    }
  }

  return { clientId, redirectUrl, hintSub: hint?.sub ?? null };
}
