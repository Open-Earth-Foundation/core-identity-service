import { NextRequest, NextResponse } from "next/server";
import { CSRF_COOKIE, issueCsrf } from "@/lib/csrf";

/**
 * The CSRF token for browser forms, and its cookie: the browser's own nonce
 * when it has one, so a second tab doesn't break the first one's form.
 */
export async function GET(req: NextRequest) {
  const { token, cookieValue } = issueCsrf(req.cookies.get(CSRF_COOKIE)?.value);
  const res = NextResponse.json({ csrfToken: token });
  res.cookies.set(CSRF_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return res;
}
