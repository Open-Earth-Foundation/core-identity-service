import { NextResponse } from "next/server";
import { planEndSession } from "@/backend/oauth/EndSessionService";
import SessionService, { SESSION_COOKIE } from "@/backend/SessionService";
import { apiHandler } from "@/lib/api";
import { getOAuthIssuer } from "@/lib/oauth-config";
import { requestCookie } from "@/lib/request-cookie";

/**
 * OIDC RP-Initiated Logout 1.0 (end_session_endpoint).
 *
 * A GET anyone can link to, so it ends the session only with proof that the
 * signed-in person asked: an `id_token_hint` this service issued to them.
 * Without one, or with someone else's, the person is asked on /signout/
 * first, as section 2 of the specification advises. With no session there is
 * nothing to end.
 *
 * Afterwards the browser goes to `post_logout_redirect_uri`, with `state`,
 * when it is one of the app's registered redirect URIs; otherwise to /login/.
 */
export const GET = apiHandler(async (req) => {
  const params = new URL(req.url).searchParams;
  const issuer = getOAuthIssuer(req);
  const plan = await planEndSession(
    {
      client_id: params.get("client_id"),
      id_token_hint: params.get("id_token_hint"),
      post_logout_redirect_uri: params.get("post_logout_redirect_uri"),
      state: params.get("state"),
    },
    issuer,
  );

  const sessionValue = requestCookie(req, SESSION_COOKIE);
  const session = await SessionService.resolve(sessionValue);

  if (session && plan.hintSub !== session.userId) {
    const confirm = new URL(`${issuer}/signout/`);
    if (plan.clientId) confirm.searchParams.set("client_id", plan.clientId);
    for (const name of ["post_logout_redirect_uri", "state"]) {
      const value = params.get(name);
      if (value) confirm.searchParams.set(name, value);
    }
    const response = NextResponse.redirect(confirm, 302);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  await SessionService.revokeByCookie(sessionValue);
  const response = NextResponse.redirect(new URL(plan.redirectUrl), 302);
  response.cookies.set(SESSION_COOKIE, "", {
    ...SessionService.cookieOptions(new Date(0)),
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
});
