# Deploy OpenEarth Identity to staging / identity-test (CC-1336)

Mirrors CityCatalyst **web-test** rules:

| Track | Branch | Image tags | Deploy |
|-------|--------|------------|--------|
| Develop IdP (`identity.openearth.dev`) | `develop` | `:sha`, `:latest` | Manual `deploy-dev.yml` |
| Staging IdP (`identity-test.openearth.dev`) | `main` | `:sha`, `:main` | Auto `deploy-test.yml` on push |
| Production IdP (`identity.citycatalyst.io`) | tag `vX.Y.Z` | `:sha`, `:stable`, `:X.Y.Z` | Auto `deploy-prod.yml` (CC-1338) |

Postgres for both tracks is **RDS**. Credentials come from GitHub secrets (separate per environment).

## One-time setup

1. DNS — `identity-test.openearth.dev` → shared ALB (already done).
2. Shared ingress host rule — `k8s/test/ingress-patch.json` (applied by the workflow if missing).
3. GitHub secrets on **core-identity-service** (staging-specific, do not reuse develop signing keys **or** develop RDS):

   | Secret | Purpose |
   |--------|---------|
   | `AWS_ACCESS_KEY_ID_EKS_DEV_USER` | Same EKS creds as develop |
   | `AWS_SECRET_ACCESS_KEY_EKS_DEV_USER` | Same |
   | `EKS_DEV_NAME` | Same |
   | **`DATABASE_HOST_TEST`** | Staging RDS hostname |
   | **`DATABASE_USER_TEST`** | Staging RDS username |
   | **`DATABASE_PASSWORD_TEST`** | Staging RDS password |
   | `DATABASE_NAME_TEST` | Optional (default `identity`) |
   | `DATABASE_USE_SSL_TEST` | Optional (default `true` for RDS) |
   | `IDENTITY_ENCRYPTION_KEY_TEST` | Staging TOTP seal key |
   | `CSRF_SECRET_TEST` | Staging CSRF HMAC |
   | `OAUTH_SIGNING_KEY_TEST` | Staging RS256 PEM |
   | `IDENTITY_SERVICE_CLIENTS_TEST` | e.g. `citycatalyst:<random>` |
   | `SMTP_USER` / `SMTP_PASSWORD` | Same SES as CC |

4. **RDS network** — EKS must reach the staging RDS; create empty DB before first migrate.
5. Promote code: merge `develop` → `main` when staging should move.

## Ongoing

1. Land work on `develop` (dev IdP via manual deploy when needed).
2. When staging should move, open/merge a PR **develop → main**.
3. Push to `main` runs **Deploy identity-test**: build SHA image → migrate (RDS) → `kubectl set image` / `set env` on `core-identity-test`.
4. Smoke: `https://identity-test.openearth.dev/api/health/` and CC test login.

Manual redeploy of an existing tag: Actions → **Deploy identity-test (main)** → workflow_dispatch → set `image_tag`.

## Manifests

| File | Purpose |
|------|---------|
| `k8s/test/db-configmap.yml` | Non-secret DB defaults (`PORT`, `NAME`) |
| `k8s/test/db*.yml` (pvc/deploy) | **Legacy in-cluster Postgres** — not applied by deploy-test |
| `k8s/test/core-identity.yml` | App Deployment + Service |
| `k8s/test/ingress-patch.json` | Host on shared `ingress` |
| `k8s/test/migrate.yml` | Migration Job template (RDS env injected by workflow) |
| `k8s/test/copy-users-post-1283-job.yml` | One-shot user seed from CC test |
