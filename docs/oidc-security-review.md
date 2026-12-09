# OIDC / OAuth security review — OpenEarth Identity

**Ticket:** [CC-1340](https://linear.app/openearth/issue/CC-1340)  
**Standards:** RFC 9700 (OAuth 2.0 Security BCP), OIDC Core 1.0, OWASP OAuth 2.0 Cheat Sheet, OWASP WSTG §OAuth  
**Date:** 2026-12-09 (rebaseline; original draft 2026-12-02)  
**Status:** Ready for reviewer sign-off — code review + identity-test WSTG smokes. Not a third-party pen-test.

**Scope:** `core-identity-service` OP + CityCatalyst RP (`IDENTITY_SERVICE_LOGIN`, NextAuth 4.24.x).  
**Environments exercised:** `https://identity-test.openearth.dev` (2026-12-09).

Legend: **PASS** / **PARTIAL** / **FAIL** / **UNKNOWN** / **ACCEPTED RISK**

---

## Protocol

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 1 | Authorization code + PKCE S256 only; no implicit / ROPC | **PASS** | Discovery: `response_types_supported: ["code"]`, `code_challenge_methods_supported: ["S256"]`, grants `authorization_code` + `refresh_token` only. `AuthorizationService` rejects non-`code` and requires S256 + 43-char challenge. Smoke: authorize without PKCE → redirect `error=invalid_request` (PKCE required). |
| 2 | Exact redirect URI matching; no open redirects on `returnTo` / `post_logout_redirect_uri` | **PASS** | Exact match via `OAuthClientRedirectUri`. Smoke: authorize with `redirect_uri=https://evil.example/cb` → **HTTP 400** (no redirect to attacker). `safeReturnTo` same-origin only; end-session requires registered URI. |
| 3 | `state` / PKCE bound; OIDC `nonce` verified on ID Token | **PASS** | OP stores PKCE + optional nonce on the auth code; ID Token includes `nonce` when present (`token/route.ts`). CC RP: NextAuth `checks: ["pkce", "state", "nonce"]` (CC-1340 fix). NextAuth 4.24 only issues/verifies nonce when listed in `checks`. |
| 4 | Mix-up defenses (`iss` / distinct redirects) | **ACCEPTED RISK** | Single OP per env today. Distinct per-client redirect URIs enforced. Auth response does not add RFC 9207 `iss` parameter. Acceptable for v0; follow-up before multi-OP. |
| 5 | Confidential client auth; secrets not in front-end | **PASS** | Token endpoint requires `client_secret_basic` for confidential clients; public = PKCE-only. CC keeps `IDENTITY_CLIENT_SECRET` server-side; browser gets issuer + client id only. |

## Tokens

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 6 | Short-lived access tokens; audience/scope restricted | **PASS** | Access JWT TTL 15 minutes. `aud` from `OAUTH_AUDIENCE` / issuer. Scopes allow-listed (`openid`, `read`, `write`). |
| 7 | Refresh rotation + reuse detection; revocation | **PASS** | `RefreshTokenService.rotate` + reuse → `revokeFamily`. `/oauth/revoke` (RFC 7009). |
| 8 | JWKS published; RS256; key rotation story | **PASS** | Smoke: JWKS returns RSA `alg=RS256` with `kid`. Runbook: [`docs/oauth-signing-key-rotation.md`](./oauth-signing-key-rotation.md). Dual-key JWKS overlap still future hardening; ops rotation is env replace + TTL wait. |
| 9 | ID Token `iss`/`aud`/`exp`/`nonce` validated by CC RP | **PASS** | NextAuth OIDC `idToken: true` validates signature/`iss`/`aud`/`exp` via discovery; `nonce` check enabled (see #3). |

## Session & credentials

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 10 | OP session cookie flags | **PASS** | `HttpOnly`, `SameSite=lax`, `Secure` when `NODE_ENV=production` (`SessionService.cookieOptions`). |
| 11 | CSRF on credential / 2FA / password forms | **PASS** | `op_csrf` + `assertCsrf`. Smoke: wrong token / missing cookie → **HTTP 403** (`Invalid` / `Missing CSRF token`). |
| 12 | Login rate limits; uniform errors; bcrypt cost | **PASS** | 5 / 15 min per email hash. bcrypt cost **12**. Uniform “Invalid email or password.” Smoke: successful login after clearing limit. |
| 13 | TOTP sealed at rest; recovery codes hashed | **PASS** | `IDENTITY_ENCRYPTION_KEY` seals TOTP; recovery codes hashed. |

## Ops

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 14 | No secrets in logs; failed login audit without excess PII | **PASS** | Rate-limit keys are SHA-256 of email. AuthService login rate-limit warn omits email. Spot-check: identity-test login/CSRF error bodies do not echo passwords. Ongoing: keep log drains free of `kubectl`/`set env` dumps in CI diagnostics. |
| 15 | Account enumeration via 2FA status | **ACCEPTED RISK** | Smoke: unknown email and known user without 2FA both return `{ data: { enabled: false } }`. `enabled: true` confirms an enrolled account. Acceptable for v0 UX; harden (auth-gate / noise) only if product requires. |

---

## identity-test WSTG smoke log (2026-12-09)

| Test | Result |
|------|--------|
| Discovery code + S256 only | PASS |
| JWKS RSA RS256 | PASS |
| Authorize without PKCE | PASS (error to client redirect) |
| Authorize with unregistered redirect | PASS (400) |
| Login CSRF invalid / missing | PASS (403) |
| Password login success | PASS (200) |
| 2FA status missing vs no-2FA | Same shape (see #15) |

---

## Gaps triaged for production (CC-1338)

| Item | Disposition |
|------|-------------|
| NextAuth nonce | **Fixed** in CityCatalyst RP (`checks` includes `nonce`) |
| RFC 9207 `iss` in auth response | **Accepted risk** (single OP); follow-up if multi-issuer |
| Key rotation runbook | **Done** — `docs/oauth-signing-key-rotation.md` |
| Dual-key JWKS overlap | Optional hardening (architecture §8.5 still “Planned”) |
| 2FA status enumeration | **Accepted risk** for v0 |
| Log-drain hygiene | **Pass** on spot-check; keep CI diagnostics secret-safe |

---

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Author | Cephas | 2026-12-09 | Ready for reviewer sign-off |
| Reviewer | | | Pending |
| Prod gate | | | Blocks [CC-1338](https://linear.app/openearth/issue/CC-1338) until reviewer signs |

---

## References

- RFC 9700 — OAuth 2.0 Security Best Current Practice  
- OpenID Connect Core 1.0  
- [OWASP OAuth 2.0 Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)  
- OWASP WSTG — Testing for OAuth  
- Architecture: `docs/architecture.md`  
- Key rotation: `docs/oauth-signing-key-rotation.md`
