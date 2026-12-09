# Staging / test parity checklist (CC-1336)

Mirror the develop cutover on the test/staging stack before production.

**Topology decision (Option B):** dedicated staging IdP at
`https://identity-test.openearth.dev` with its own RDS database
(credentials via GitHub `DATABASE_*_TEST` secrets), separate from
develop’s `identity.openearth.dev`.

**Unblocked by:** [CC-1335](https://linear.app/openearth/issue/CC-1335) and
[CC-1337](https://linear.app/openearth/issue/CC-1337).

## Preconditions

- [x] Develop identity healthy; CC develop logs in via OIDC
- [x] Shared/dev cluster access
- [x] Decision: dedicated staging IdP (Option B)

## Deploy identity (staging)

Manifests under `k8s/test/`.

- [x] `core-identity-test` Deployment + Service (`PUBLIC_ORIGIN` /
      `OAUTH_ISSUER` = `https://identity-test.openearth.dev`)
- [x] Host rule on shared ingress `default/ingress` for
      `identity-test.openearth.dev` → `core-identity-test:3000`
      (`k8s/test/ingress-patch.json`)
- [x] DNS already pointed at shared ALB (same as other `*.openearth.dev`)
- [x] App secrets via `kubectl set env`: `IDENTITY_ENCRYPTION_KEY`, `CSRF_SECRET`,
      `OAUTH_SIGNING_KEY`, `IDENTITY_SERVICE_CLIENTS`, SMTP
- [ ] RDS via GitHub secrets: `DATABASE_HOST_TEST`, `DATABASE_USER_TEST`,
      `DATABASE_PASSWORD_TEST` (optional `DATABASE_NAME_TEST`, `DATABASE_USE_SSL_TEST`)
- [x] Migrations: `k8s/test/migrate.yml` (RDS env injected by deploy-test)
- [x] Health: `GET https://identity-test.openearth.dev/api/health/` → ok
- [ ] Legacy in-cluster `identity-test-db` can be scaled down after RDS cutover

## Register CC client

- [x] Confidential first-party OIDC client on **identity-test** for
      `https://citycatalyst-test.openearth.dev`
  - client_id: `k9ASFev9NsWchUXV2OVnl4AC`
  - callback + `/{en,de,es,pt,fr}/auth/login/` post-logout URIs
- [x] Live `cc-test-web-deploy` points at `identity-test.openearth.dev`
- [x] GitHub secrets updated for redeploys (`IDENTITY_CLIENT_ID_TEST`,
      `IDENTITY_CLIENT_SECRET_TEST`, `IDENTITY_SERVICE_API_KEY`)

## User sync

CC test already applied CC-1283 (no `password_hash`). Use the post-1283 copier:

- [x] Script: `scripts/copy-users-post-1283.ts`
- [x] Job: `k8s/test/copy-users-post-1283-job.yml`
- [x] Applied 2026-12-08: **98 users** inserted into identity-test
- [x] Staging bootstrap password set on those rows for smoke (change via
      Identity account security / reset afterward)

## Enable login

- [x] `IDENTITY_SERVICE_LOGIN` on live `cc-test-web-deploy`
- [x] Bake Option B issuer into CityCatalyst `web-test.yml` (PR #3515)
- [ ] Identity deploy rules = cc-test: push `main` → SHA image → auto-deploy
      (`deploy-test.yml` + `docs/deploy-test.md`)
- [x] CC-1283 already on test DB

## Smoke checklist

- [ ] Login via https://citycatalyst-test.openearth.dev → identity-test
- [ ] Logout / end_session returns to CC test login
- [ ] Settings → Security opens identity-test account page
- [ ] Optional: 2FA / password reset

## Rollback

- Point `cc-test-web-deploy` back at `identity.openearth.dev` (or flag off)
- Scale down / delete `core-identity-test` + `identity-test-db` if abandoning
- Remove `identity-test.openearth.dev` host rule from shared ingress

## Option A leftover

An earlier shared-IdP client (`nQcRyW_…`) may still exist on develop Identity;
safe to delete once smoke on Option B is green.
