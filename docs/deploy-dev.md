# Deploy OpenEarth Identity to shared/dev (CC-1335)

## Decisions

| Topic | Value |
|-------|--------|
| Host / issuer | `https://identity.openearth.dev` |
| Postgres | **RDS** (credentials from GitHub secrets) |
| Namespace | `default` |
| SMTP | Same SES endpoint as CityCatalyst (`email-smtp.us-east-1.amazonaws.com`) |
| Topology | Dedicated Identity host (multi-app IdP) |
| Secrets | GitHub Actions secrets → `kubectl set env` (same pattern as CC) |

## One-time human steps

1. **DNS** — point `identity.openearth.dev` at the shared/dev ingress load balancer.
2. **TLS** — create secret `identity-openearth-dev-tls` (or enable cert-manager on the Ingress).
3. **GitHub repo secrets** on `core-identity-service`:

   | Secret | Purpose |
   |--------|---------|
   | `AWS_ACCESS_KEY_ID_EKS_DEV_USER` | EKS deploy (same as CC) |
   | `AWS_SECRET_ACCESS_KEY_EKS_DEV_USER` | EKS deploy (same as CC) |
   | `EKS_DEV_NAME` | EKS deploy (same as CC) |
   | **`DATABASE_HOST`** | Develop RDS hostname |
   | **`DATABASE_USER`** | Develop RDS username |
   | **`DATABASE_PASSWORD`** | Develop RDS password |
   | `DATABASE_NAME` | Optional (default `identity`) |
   | `DATABASE_USE_SSL` | Optional (default `true` for RDS) |
   | `IDENTITY_ENCRYPTION_KEY` | Seals TOTP secrets (base64 32 bytes) |
   | `CSRF_SECRET` | Form CSRF HMAC |
   | `OAUTH_SIGNING_KEY` | RS256 PEM for access / id tokens |
   | `IDENTITY_SERVICE_CLIENTS` | e.g. `citycatalyst:<long-random>` |
   | `SMTP_USER` / `SMTP_PASSWORD` | Same SES creds as CC develop |

   Generate helpers:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072
   ```

4. **GHCR** — ensure the cluster can pull `ghcr.io/open-earth-foundation/core-identity-service`.
5. **RDS network** — EKS nodes / deploy path must reach the develop RDS (SG + subnet). Create empty DB `identity` (or the name in `DATABASE_NAME`) before first migrate.

## Deploy

1. Merge to `develop` so CI publishes `:sha` and `:sha-migrate` images.
2. Actions → **Deploy to dev (manual)** → enter the commit SHA.
3. Smoke:
   - `https://identity.openearth.dev/api/health/`
   - `https://identity.openearth.dev/.well-known/openid-configuration/`
4. Register the CC OIDC client (redirect + post_logout URIs for develop CC).
5. Copy users if needed: `npm run db:copy-from-citycatalyst`.
6. Then enable CC develop flag (**CC-1337**).

## Manifests

| File | Purpose |
|------|---------|
| `k8s/dev/db-configmap.yml` | Non-secret DB defaults (`PORT`, `NAME`) |
| `k8s/dev/db*.yml` (pvc/deploy) | **Legacy in-cluster Postgres** — not applied by deploy-dev; keep for local/emergency |
| `k8s/dev/core-identity.yml` | App Deployment + Service (non-secret env) |
| `k8s/dev/ingress.yml` | Host `identity.openearth.dev` |
| `k8s/dev/migrate.yml` | Sequelize migration Job (RDS env injected by workflow) |
