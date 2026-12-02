# Staging / test parity checklist (CC-1336)

Mirror the develop cutover on the test/staging stack before production.

**Blocked on:** [CC-1335](https://linear.app/openearth/issue/CC-1335) (dev deploy) and preferably [CC-1337](https://linear.app/openearth/issue/CC-1337) (develop flag-on).

## Preconditions

- [ ] Develop identity is healthy and CC develop logs in via OIDC
- [ ] Staging/test cluster and secrets store access available
- [ ] Decision: shared non-prod cluster vs dedicated `citycatalyst-test` namespace

## Deploy identity (staging)

- [ ] Namespace / release name distinct from develop
- [ ] Dedicated Postgres (not the develop identity DB)
- [ ] Secrets: `DATABASE_*`, `IDENTITY_ENCRYPTION_KEY`, `CSRF_SECRET`, `OAUTH_SIGNING_KEY`, `IDENTITY_SERVICE_CLIENTS`, SMTP if used
- [ ] Ingress / same-origin path strategy matches the agreed develop pattern
- [ ] Health: `GET /api/health/` and `GET /.well-known/openid-configuration/`

## Register CC client

- [ ] Create confidential OIDC client for staging CC (`redirect_uris`, logout URI)
- [ ] Store `IDENTITY_CLIENT_ID` / `IDENTITY_CLIENT_SECRET` in staging CC secrets
- [ ] Set `IDENTITY_ISSUER` / `NEXT_PUBLIC_IDENTITY_*` to the staging issuer
- [ ] Set `IDENTITY_SERVICE_API_KEY` to match an `IDENTITY_SERVICE_CLIENTS` entry (for account delete)

## Enable login

- [ ] Add `IDENTITY_SERVICE_LOGIN` to staging `NEXT_PUBLIC_FEATURE_FLAGS`
- [ ] Run user sync / `db:copy-from-citycatalyst` (or documented staging seed) once
- [ ] Apply CC-1283-class migration only after flag-on is verified

## Smoke checklist

- [ ] Login (password)
- [ ] Login with 2FA (if enabled for a test user)
- [ ] Logout / end_session returns to CC
- [ ] Settings → Security opens identity account page
- [ ] Password reset email (if SMTP configured)
- [ ] Bearer / JWKS path if staging uses access tokens against CC APIs
- [ ] Optional: one Playwright login smoke against staging URL

## Rollback

- [ ] Flag off + previous CC image documented
- [ ] Identity release rollback / previous image tagged
