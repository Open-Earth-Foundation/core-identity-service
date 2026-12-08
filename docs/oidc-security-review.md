# OIDC / OAuth security review — OpenEarth Identity

**Ticket:** [CC-1340](https://linear.app/openearth/issue/CC-1340)  
**Standards:** RFC 9700 (OAuth 2.0 Security BCP), OIDC Core 1.0, OWASP OAuth 2.0 Cheat Sheet, OWASP WSTG §OAuth  
**Date:** 2026-12-02  
**Status:** Draft — code review against current `core-identity-service` + CityCatalyst RP (`CC-1283` stack). Not a signed-off pen-test.

Legend: **PASS** / **PARTIAL** / **FAIL** / **UNKNOWN**

---

## Protocol

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 1 | Authorization code + PKCE S256 only; no implicit / ROPC | **PASS** | `AuthorizationService` rejects non-`code` response types and requires `code_challenge_method=S256` with a 43-char challenge. Discovery advertises `S256` only. No ROPC / implicit grant paths found. |
| 2 | Exact redirect URI matching; no open redirects on `returnTo` / `post_logout_redirect_uri` | **PASS** | `ClientService.findClientByRedirectUri` exact match on registered URIs. `safeReturnTo` allows only same-origin paths (`/` not `//`). End-session redirects only when `post_logout_redirect_uri` is a registered URI for `client_id`. |
| 3 | `state` / PKCE bound; OIDC `nonce` verified on ID Token | **PARTIAL** | Auth code stores PKCE challenge; token exchange verifies it. CC RP uses NextAuth `checks: ["pkce", "state"]` and `idToken: true`. Explicit `nonce` is optional at the OP (`nonce` claim only when present). Confirm NextAuth issues/verifies `nonce` in our NextAuth version before sign-off — treat as follow-up if missing. |
| 4 | Mix-up defenses (`iss` / distinct redirects) | **PARTIAL** | Single OP today; discovery issuer from `OAUTH_ISSUER` / `PUBLIC_ORIGIN`. Auth response does not yet add RFC 9207 `iss` parameter. Distinct per-client redirect URIs are enforced. Acceptable for single-issuer v0; file follow-up before multi-OP. |
| 5 | Confidential client auth; secrets not in front-end | **PASS** | Token endpoint: confidential clients require `client_secret_basic`; public clients are PKCE-only. CC stores `IDENTITY_CLIENT_SECRET` server-side; browser only gets issuer + client id. |

## Tokens

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 6 | Short-lived access tokens; audience/scope restricted | **PASS** | Access JWT TTL 15 minutes (plan + token issue path). `aud` from `OAUTH_AUDIENCE`. Scopes limited to allow-list (`openid`, `read`, …). |
| 7 | Refresh rotation + reuse detection; revocation | **PASS** | `RefreshTokenService.rotate` issues next token and detects reuse → `revokeFamily`. `/oauth/revoke` implements RFC 7009. |
| 8 | JWKS published; RS256; key rotation story | **PARTIAL** | `/.well-known/jwks.json` + RS256 signing key from `OAUTH_SIGNING_KEY` / `SigningKey` table. Documented rotation story exists in architecture; operational runbook for rotating prod keys still needed. |
| 9 | ID Token `iss`/`aud`/`exp`/`nonce` validated by CC RP | **PARTIAL** | NextAuth OIDC with `idToken: true` validates signature/`iss`/`aud`/`exp` via discovery. Same nonce caveat as #3. |

## Session & credentials

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 10 | OP session cookie flags | **PASS** | `HttpOnly`, `SameSite=lax`, `Secure` when `NODE_ENV=production` (`SessionService.cookieOptions`). |
| 11 | CSRF on credential / 2FA / password forms | **PASS** | `op_csrf` + `assertCsrf` on login, consent, password, 2FA, logout POSTs. AuthCard abort-on-unmount avoids Strict Mode token races. |
| 12 | Login rate limits; uniform errors; bcrypt cost | **PASS** | 5 attempts / 15 min per email hash (`RateLimitService`). bcrypt cost **12** (`BCRYPT_COST`). Login errors do not distinguish unknown email vs bad password (AuthService characterization). |
| 13 | TOTP sealed at rest; recovery codes hashed | **PASS** | `IDENTITY_ENCRYPTION_KEY` seals TOTP secrets; recovery codes stored as hashes (`TwoFactorService`). |

## Ops

| # | Check | Result | Evidence / notes |
|---|--------|--------|------------------|
| 14 | No secrets in logs; failed login audit without excess PII | **PARTIAL** | Logger guidance says never pass emails/secrets. Rate limit keys are email hashes. Spot-check production log drains before sign-off. |
| 15 | Account enumeration via 2FA status | **PARTIAL** | `GET /api/auth/2fa/status?email=` returns `{ enabled }` for any email. Missing users look like `enabled: false` (same as users without 2FA), so existence is not directly leaked — but `enabled: true` confirms an account. Documented threat; acceptable for v0 login UX; consider auth-gated or constant-time noise later. |

---

## Gaps to triage before production (CC-1338)

1. Confirm NextAuth nonce handling (or add explicit nonce check) — #3 / #9  
2. Optional RFC 9207 `iss` in auth response when/if multiple issuers appear — #4  
3. Key-rotation runbook for `OAUTH_SIGNING_KEY` / JWKS — #8  
4. Log-drain review for PII — #14  
5. Accept or harden 2FA status enumeration — #15  

## Sign-off

| Role | Name | Date | Decision |
|------|------|------|----------|
| Author | (draft) | 2026-12-02 | Draft only |
| Reviewer | | | Pending |
| Prod gate | | | Blocks CC-1338 |

---

## References

- RFC 9700 — OAuth 2.0 Security Best Current Practice  
- OpenID Connect Core 1.0  
- [OWASP OAuth 2.0 Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)  
- OWASP WSTG — Testing for OAuth  
- Architecture: `docs/architecture.md`
