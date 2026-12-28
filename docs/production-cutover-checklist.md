# Production cutover checklist (CC-1338)

Bring OpenEarth Identity up on the prod cluster, then point CityCatalyst production at it.

**Host:** `https://identity.citycatalyst.io`  
**CityCatalyst:** `https://citycatalyst.io`  
**Unblocked by:** develop + staging IdPs, [CC-1340](https://linear.app/openearth/issue/CC-1340) reviewer sign-off.

Do not tag a CityCatalyst production release that has CC-1283 until Identity prod is healthy and users are copied. That CC image has no password login.

## Gates

- [ ] CC-1340 security review signed
- [ ] Staging smoke on https://citycatalyst-test.openearth.dev → identity-test is green
- [ ] Prod Identity secrets exist (`*_PROD`, prod EKS, prod RDS)
- [ ] DNS: `identity.citycatalyst.io` points at the prod ALB, cert covers that host
- [ ] `identity@citycatalyst.io` (or chosen `SMTP_FROM`) is verified in SES

## Deploy Identity prod

Manifests under `k8s/prod/`. Process: [`deploy-prod.md`](./deploy-prod.md).

- [ ] RDS `identity` database created; prod EKS can reach it
- [ ] Tag `vX.Y.Z` deploys `core-identity-prod` (2 replicas)
- [ ] Ingress serves `identity.citycatalyst.io`
- [ ] Health, discovery, and JWKS succeed on the prod host
- [ ] Issuer in discovery is `https://identity.citycatalyst.io`

## Register CC client

- [ ] Confidential first-party OIDC client on **prod Identity** for `https://citycatalyst.io`
  - callback `https://citycatalyst.io/api/auth/callback/identity`
  - post-logout URIs for `/{en,de,es,pt,fr}/auth/login/`
- [ ] CityCatalyst GitHub secrets: `IDENTITY_CLIENT_ID_PROD`, `IDENTITY_CLIENT_SECRET_PROD`, `IDENTITY_SERVICE_API_KEY_PROD`
- [ ] `IDENTITY_SERVICE_CLIENTS_PROD` includes the matching `citycatalyst:<key>` pair

## User sync (before CC-1283 on prod)

- [ ] Dry-run `k8s/prod/copy-from-cc-job.yml`
- [ ] Back up identity prod RDS
- [ ] Apply copy; user count matches prod CityCatalyst
- [ ] Spot-check a known prod user can sign in on Identity (password + 2FA if enrolled)

## CityCatalyst prod wiring

On the CityCatalyst repo, `web-tag.yml` must set:

- `IDENTITY_SERVICE_LOGIN`
- `IDENTITY_ISSUER=https://identity.citycatalyst.io`
- `IDENTITY_CLIENT_ID` / `IDENTITY_CLIENT_SECRET` from prod secrets
- `NEXT_PUBLIC_IDENTITY_ISSUER` / `NEXT_PUBLIC_IDENTITY_CLIENT_ID`
- `IDENTITY_SERVICE_API_KEY`

Also promote the CC-1340 nonce check (`checks: ["pkce", "state", "nonce"]`) to the release branch before the prod tag.

- [ ] `web-tag.yml` bakes the prod Identity env
- [ ] Nonce check is on the release commit
- [ ] Production tag deploys CC with Identity login

## Smoke

- [ ] https://citycatalyst.io/en/auth/login/ → Identity → back to CC
- [ ] Logout / end_session returns to CC login
- [ ] Settings → Security opens the Identity account page
- [ ] Password reset email arrives from the prod sender
- [ ] Account delete removes the Identity user (CC-1284)

## Rollback

- Point CityCatalyst prod back at the previous password-login release **only if** that release still has credential columns. After CC-1283, rollback is “fix Identity”, not “turn the flag off”.
- Redeploy the previous Identity `vX.Y.Z` if the IdP itself is bad.
- Keep the prod signing key; rotating it invalidates outstanding tokens.
