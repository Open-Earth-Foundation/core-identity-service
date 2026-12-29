import { NextResponse } from "next/server";
import { z } from "zod";
import { planEndSession } from "@/backend/oauth/EndSessionService";
import SessionService, { SESSION_COOKIE } from "@/backend/SessionService";
import { apiHandler } from "@/lib/api";
import { CSRF_COOKIE, assertCsrf } from "@/lib/csrf";
import { getOAuthIssuer } from "@/lib/oauth-config";
import { requestCookie } from "@/lib/request-cookie";

const signOutRequest = z.object({
  csrfToken: z.string().optional(),
  client_id: z.string().max(64).optional(),
  post_logout_redirect_uri: z.string().max(2048).optional(),
  state: z.string().max(2048).optional(),
});

/**
 * The person confirmed on /signout/ that they want to sign out, after an app
 * asked without proof (see GET /oauth/end-session/). Ends the session and
 * returns where to send the browser: the app's address, checked again here.
 */
export const POST = apiHandler(async (req) => {
  const body = signOutRequest.parse(await req.json());
  assertCsrf(requestCookie(req, CSRF_COOKIE), body.csrfToken);

  const { redirectUrl } = await planEndSession(body, getOAuthIssuer(req));
  await SessionService.revokeByCookie(requestCookie(req, SESSION_COOKIE));

  const response = NextResponse.json(
    { redirectUrl },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE, "", {
    ...SessionService.cookieOptions(new Date(0)),
    maxAge: 0,
  });
  return response;
});
