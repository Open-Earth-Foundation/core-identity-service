import { describe, expect, it } from "@jest/globals";
import { NextRequest } from "next/server";
import { GET as csrfRoute } from "@/app/api/auth/csrf/route";
import { CSRF_COOKIE, assertCsrf, issueCsrf } from "@/lib/csrf";

const ORIGIN = "http://localhost:4000";
const NONCE = /^[A-Za-z0-9_-]{22}$/;

/** A sign-in page asking for its token, sending the browser's op_csrf if it has one. */
async function askForToken(cookie?: string) {
  const res = await csrfRoute(
    new NextRequest(`${ORIGIN}/api/auth/csrf/`, {
      headers: cookie ? { cookie: `${CSRF_COOKIE}=${cookie}` } : {},
    }),
  );
  const { csrfToken } = (await res.json()) as { csrfToken: string };
  return { token: csrfToken, cookie: res.cookies.get(CSRF_COOKIE)?.value };
}

/** assertCsrf lets everything through under NODE_ENV=test: these tests need the real check. */
function withRealCheck(run: () => void) {
  const env = process.env as { NODE_ENV?: string };
  const was = env.NODE_ENV;
  env.NODE_ENV = "development";
  try {
    run();
  } finally {
    env.NODE_ENV = was;
  }
}

describe("CSRF tokens for the sign-in pages", () => {
  it("gives a browser without the cookie a new nonce and a token for it", async () => {
    const page = await askForToken();
    expect(page.cookie).toMatch(NONCE);
    expect(page.token).toMatch(/^[0-9a-f]{64}$/);
    withRealCheck(() =>
      expect(() => assertCsrf(page.cookie, page.token)).not.toThrow(),
    );
  });

  it("keeps the first tab's form working after a second tab opens", async () => {
    const first = await askForToken();
    const second = await askForToken(first.cookie);
    expect(second.cookie).toBe(first.cookie);
    expect(second.token).toBe(first.token);
    // The first tab sends its token with the cookie the browser now holds.
    withRealCheck(() =>
      expect(() => assertCsrf(second.cookie, first.token)).not.toThrow(),
    );
  });

  it("replaces a cookie that isn't a nonce", async () => {
    const page = await askForToken("not-a-nonce");
    expect(page.cookie).not.toBe("not-a-nonce");
    expect(page.cookie).toMatch(NONCE);
  });

  it("refuses a token made for another browser's nonce, or no cookie", () => {
    const mine = issueCsrf();
    const theirs = issueCsrf();
    withRealCheck(() => {
      expect(() => assertCsrf(mine.cookieValue, theirs.token)).toThrow(
        "Invalid CSRF token.",
      );
      expect(() => assertCsrf(undefined, mine.token)).toThrow(
        "Missing CSRF token.",
      );
    });
  });
});
