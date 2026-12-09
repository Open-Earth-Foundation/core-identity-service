/**
 * Shared helpers for OpenEarth Identity k6 scenarios.
 * Pure JS (k6 does not run TypeScript).
 */
import encoding from "k6/encoding";
import crypto from "k6/crypto";
import { check } from "k6";
import http from "k6/http";

export const DEFAULT_BASE_URL = "https://identity-test.openearth.dev";
export const DEFAULT_REDIRECT_URI =
  "https://citycatalyst-test.openearth.dev/api/auth/callback/identity";
// Discovery advertises openid/read/write; refresh tokens issue with openid.
export const DEFAULT_SCOPE = "openid";

export function baseUrl() {
  return (__ENV.BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

export function redirectUri() {
  return __ENV.REDIRECT_URI || DEFAULT_REDIRECT_URI;
}

export function clientId() {
  return __ENV.CLIENT_ID || "";
}

export function clientSecret() {
  return __ENV.CLIENT_SECRET || "";
}

export function loadPassword() {
  return __ENV.LOAD_PASSWORD || "";
}

/** Parse Set-Cookie headers into a name→value map (last write wins). */
export function parseSetCookies(res) {
  const jar = {};
  const raw = res.headers["Set-Cookie"] || res.headers["set-cookie"];
  if (!raw) return jar;
  const parts = Array.isArray(raw) ? raw : [raw];
  for (const line of parts) {
    const first = String(line).split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) {
      jar[first.slice(0, eq).trim()] = first.slice(eq + 1).trim();
    }
  }
  return jar;
}

export function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

export function mergeCookies(into, fromRes) {
  const next = Object.assign({}, into);
  Object.assign(next, parseSetCookies(fromRes));
  return next;
}

/** CSRF: GET /api/auth/csrf/ → { csrfToken } + op_csrf cookie. */
export function fetchCsrf(jar) {
  const res = http.get(`${baseUrl()}/api/auth/csrf/`, {
    headers: jar && Object.keys(jar).length ? { Cookie: cookieHeader(jar) } : {},
    redirects: 0,
  });
  const next = mergeCookies(jar || {}, res);
  let body = {};
  try {
    body = res.json();
  } catch (_) {
    body = {};
  }
  check(res, {
    "csrf status 200": (r) => r.status === 200,
    "csrf has token": () => !!body.csrfToken,
  });
  return { jar: next, csrfToken: body.csrfToken, res };
}

/**
 * Password login. Returns { jar, ok, status, res }.
 * Successful login clears LoginRateLimit for that email server-side.
 */
export function login(email, password, jar) {
  const csrf = fetchCsrf(jar);
  const res = http.post(
    `${baseUrl()}/api/auth/login/`,
    JSON.stringify({
      email,
      password,
      csrfToken: csrf.csrfToken,
    }),
    {
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(csrf.jar),
      },
      redirects: 0,
    },
  );
  const next = mergeCookies(csrf.jar, res);
  return { jar: next, ok: res.status === 200, status: res.status, res };
}

/** Random code_verifier + S256 challenge (RFC 7636). */
export function pkcePair() {
  const verifier = encoding.b64encode(crypto.randomBytes(32), "rawurl");
  const challenge = crypto.sha256(verifier, "base64rawurl");
  return { verifier, challenge };
}

export function randomStateNonce() {
  return encoding.b64encode(crypto.randomBytes(16), "rawurl");
}

function queryParam(url, name) {
  const q = url.indexOf("?");
  if (q < 0) return null;
  const pairs = url.slice(q + 1).split("&");
  for (const p of pairs) {
    const eq = p.indexOf("=");
    const k = eq >= 0 ? decodeURIComponent(p.slice(0, eq)) : p;
    if (k === name) {
      return eq >= 0 ? decodeURIComponent(p.slice(eq + 1)) : "";
    }
  }
  return null;
}

/**
 * OIDC authorize with session cookie → expect 302 to redirect_uri?code=...
 * first_party clients skip consent.
 */
export function authorize(jar, pkce, opts) {
  const state = (opts && opts.state) || randomStateNonce();
  const nonce = (opts && opts.nonce) || randomStateNonce();
  const params = {
    client_id: clientId(),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: (opts && opts.scope) || DEFAULT_SCOPE,
    state,
    nonce,
    code_challenge: pkce.challenge,
    code_challenge_method: "S256",
  };
  const qs = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const res = http.get(`${baseUrl()}/oauth/authorize/?${qs}`, {
    headers: { Cookie: cookieHeader(jar) },
    redirects: 0,
  });

  const location = res.headers.Location || res.headers.location || "";
  const code = queryParam(location, "code");

  return { res, location, code, state, nonce };
}

/** Exchange authorization code for tokens (confidential client + PKCE). */
export function exchangeCode(code, verifier) {
  const body = {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
    code_verifier: verifier,
  };
  const form = Object.entries(body)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const auth = encoding.b64encode(`${clientId()}:${clientSecret()}`);
  const res = http.post(`${baseUrl()}/oauth/token/`, form, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${auth}`,
    },
  });

  let json = {};
  try {
    json = res.json();
  } catch (_) {
    json = {};
  }
  return { res, json };
}

export function refresh(refreshToken) {
  const body = {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  };
  const form = Object.entries(body)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  const auth = encoding.b64encode(`${clientId()}:${clientSecret()}`);
  const res = http.post(`${baseUrl()}/oauth/token/`, form, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${auth}`,
    },
  });
  let json = {};
  try {
    json = res.json();
  } catch (_) {
    json = {};
  }
  return { res, json };
}

/** VU-indexed email: loadtest-0001@identity-test.local */
export function loadEmail(index) {
  const n = String(index).padStart(4, "0");
  const domain = __ENV.LOAD_EMAIL_DOMAIN || "identity-test.local";
  return `loadtest-${n}@${domain}`;
}

export function requireEnv(names) {
  const missing = names.filter((n) => !__ENV[n]);
  if (missing.length) {
    throw new Error(`Missing required env: ${missing.join(", ")}`);
  }
}
