# Deploy OpenEarth Identity to shared/dev (CC-1335)

## Decisions

| Topic | Value |
|-------|--------|
| Host / issuer | `https://identity.openearth.dev` |
| Postgres | New in-cluster `identity-db` (not the CC database) |
| Namespace | `default` |
| SMTP | Same SES endpoint as CityCatalyst (`email-smtp.us-east-1.amazonaws.com`) |
| Topology | Dedicated Identity host (multi-app IdP) |

## One-time human steps

1. **DNS** — point `identity.openearth.dev` at the shared/dev ingress load balancer.
2. **TLS** — create secret `identity-openearth-dev-tls` (or enable cert-manager on the Ingress).
3. **GitHub repo secrets** on `core-identity-service` (same names as CityCatalyst):
   - `AWS_ACCESS_KEY_ID_EKS_DEV_USER`
   - `AWS_SECRET_ACCESS_KEY_EKS_DEV_USER`
   - `EKS_DEV_NAME`
4. **App secret** in the cluster (see `k8s/dev/secret.example.yml`):
   ```bash
   kubectl create secret generic identity-secrets \
     --from-literal=IDENTITY_ENCRYPTION_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")" \
     --from-literal=CSRF_SECRET="$(openssl rand -hex 32)" \
     --from-file=OAUTH_SIGNING_KEY=./signing.pem \
     --from-literal=IDENTITY_SERVICE_CLIENTS="citycatalyst:$(openssl rand -hex 32)" \
     --from-literal=SMTP_USER="<same as CC SES user>" \
     --from-literal=SMTP_PASSWORD="<same as CC SES password>" \
     -n default
   ```
5. **GHCR** — ensure the cluster can pull `ghcr.io/open-earth-foundation/core-identity-service`.

## Deploy

1. Merge to `develop` so CI publishes `:sha` and `:sha-migrate` images.
2. Actions → **Deploy to dev (manual)** → enter the commit SHA.
3. Smoke:
   - `https://identity.openearth.dev/api/health/`
   - `https://identity.openearth.dev/.well-known/openid-configuration/`
4. Register the CC OIDC client (redirect + post_logout URIs for develop CC).
5. Copy users if needed: `npm run db:copy-from-citycatalyst` (from a job or laptop with DB access).
6. Then enable CC develop flag (**CC-1337**).

## Manifests

| File | Purpose |
|------|---------|
| `k8s/dev/db-*.yml` | Postgres PVC, config, Deployment, Service |
| `k8s/dev/core-identity.yml` | App Deployment + Service |
| `k8s/dev/ingress.yml` | Host `identity.openearth.dev` |
| `k8s/dev/migrate.yml` | Sequelize migration Job |
| `k8s/dev/secret.example.yml` | Secret field list (no real values) |
