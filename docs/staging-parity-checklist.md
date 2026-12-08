# Staging / test parity checklist (CC-1336)

Mirror the develop cutover on the test/staging stack before production.

**Topology decision:** shared non-prod IdP at `https://identity.openearth.dev`
(multi-app). Register a second OIDC client for `citycatalyst-test`; do **not**
stand up a second Identity deploy/DB unless isolation is required later.

**Unblocked by:** [CC-1335](https://linear.app/openearth/issue/CC-1335) (dev
deploy) and [CC-1337](https://linear.app/openearth/issue/CC-1337) (develop
flag-on).

## Preconditions

- [x] Develop identity is healthy and CC develop logs in via OIDC
- [x] Staging/test cluster and secrets store access available
- [x] Decision: shared IdP (`identity.openearth.dev`) + second RP client

## Deploy identity (staging)

Not required for Option A (reuse develop Identity).

- [x] Namespace / release: shared `core-identity` in `default`
- [x] Dedicated Postgres: shared `identity-db` (same as develop)
- [x] Health: `GET /api/health/` and `GET /.well-known/openid-configuration/`

## Register CC client

- [x] Create confidential OIDC client for staging CC (`redirect_uris`, logout URI)
  - client_id: `nQcRyW_yx5wT41HXHn_qhD5j`
  - callback: `https://citycatalyst-test.openearth.dev/api/auth/callback/identity`
  - post-logout: `/{en,de,es,pt,fr}/auth/login/`
- [ ] Store `IDENTITY_CLIENT_ID_TEST` / `IDENTITY_CLIENT_SECRET_TEST` in GitHub
      repo secrets (CityCatalyst) so `web-test.yml` redeploys keep the values
- [x] Live `cc-test-web-deploy` has `IDENTITY_*` + `NEXT_PUBLIC_IDENTITY_*`
- [x] `IDENTITY_SERVICE_API_KEY` matches `IDENTITY_SERVICE_CLIENTS` (same as develop)

## Enable login

- [x] Add `IDENTITY_SERVICE_LOGIN` to staging `NEXT_PUBLIC_FEATURE_FLAGS` (live)
- [x] Bake the same into `.github/workflows/web-test.yml` (pending merge to `main`)
- [x] User sync path documented and attempted:
      - Job: `k8s/dev/copy-from-cc-test-job.yml` (dry-run)
      - Result (2026-12-08): dry-run **failed** because test CC DB already
        dropped `password_hash` (CC-1283 applied). Nothing to copy from test.
      - Shared IdP already has develop users; test login relies on JIT via
        `ensureLocalUserFromOidc` for matching `sub` / email.
- [x] CC-1283 credential drop already present on test DB (confirmed by copy job)

## Smoke checklist

- [ ] Login (password) via https://citycatalyst-test.openearth.dev → Identity
- [ ] Login with 2FA (if enabled for a test user)
- [ ] Logout / end_session returns to CC test login
- [ ] Settings → Security opens identity account page
- [ ] Password reset email (if SMTP configured)
- [ ] Bearer / JWKS path if staging uses access tokens against CC APIs
- [ ] Optional: one Playwright login smoke against staging URL

## Rollback

- [ ] Flag off: remove `IDENTITY_SERVICE_LOGIN` from
      `NEXT_PUBLIC_FEATURE_FLAGS` on `cc-test-web-deploy` (and revert
      `web-test.yml` if needed)
- [ ] Previous CC image: `ghcr.io/open-earth-foundation/citycatalyst-web:<prior-sha>`
- [ ] Identity release rollback: not needed for Option A client-only change;
      delete the test OIDC client rows if abandoning the RP

## GitHub secrets to add (CityCatalyst repo)

| Secret | Purpose |
|--------|---------|
| `IDENTITY_CLIENT_ID_TEST` | Test RP client id |
| `IDENTITY_CLIENT_SECRET_TEST` | Test RP client secret (plaintext; hash is in Identity DB) |
| `IDENTITY_SERVICE_API_KEY` | Same service key as develop (`citycatalyst:…`) |
