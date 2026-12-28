# Deploy OpenEarth Identity to production (CC-1338)

Mirrors CityCatalyst **web-tag.yml** rules:

| Track | Trigger | Image tags | Cluster | Host |
|-------|---------|------------|---------|------|
| Develop IdP | Manual `deploy-dev.yml` | `:sha`, `:latest` | Shared/dev EKS | `identity.openearth.dev` |
| Staging IdP | Push `main` → `deploy-test.yml` | `:sha`, `:main` | Shared/dev EKS | `identity-test.openearth.dev` |
| Production IdP | Tag `vX.Y.Z` → `deploy-prod.yml` | `:sha`, `:stable`, `:X.Y.Z` | **Prod EKS** | `identity.openearth.io` |

Prerelease tags (`v1.2.3-rc.0`) are ignored, same as CityCatalyst.

Postgres is **RDS**. Credentials come from GitHub `*_PROD` secrets. Do not reuse develop or staging RDS, signing keys, or TOTP seal keys.

`identity.openearth.io` is the production issuer. DNS for that host is not in place yet: create an A/ALIAS (or CNAME) to the **prod** CityCatalyst load balancer, not the shared/dev ALB used by `*.openearth.dev`. The first deploy still needs the ingress host rule, a TLS cert that covers the host, and a healthy Identity process behind it.

## One-time setup

1. **DNS / TLS** — point `identity.openearth.io` at the prod ALB and issue a certificate that covers that host. Do not reuse the `openearth.dev` shared ALB.
2. **RDS** — create a production Identity database. EKS prod nodes must reach it (security group + subnet). Do not put Identity on the CityCatalyst `cc-db`.
3. **SES** — verify `identity@openearth.io` (or change `SMTP_FROM` in `k8s/prod/core-identity.yml` to an already verified prod sender).
4. **GitHub secrets** on `core-identity-service` (production-only values):

   | Secret | Purpose |
   |--------|---------|
   | `AWS_ACCESS_KEY_ID_EKS_PROD_USER` | Same prod EKS creds as CityCatalyst `web-tag.yml` |
   | `AWS_SECRET_ACCESS_KEY_EKS_PROD_USER` | Same |
   | `EKS_PROD_NAME` | Same |
   | **`DATABASE_HOST_PROD`** | Prod Identity RDS hostname |
   | **`DATABASE_USER_PROD`** | Prod Identity RDS username |
   | **`DATABASE_PASSWORD_PROD`** | Prod Identity RDS password |
   | `DATABASE_NAME_PROD` | Optional (default `identity`) |
   | `DATABASE_USE_SSL_PROD` | Optional (default `true`) |
   | `IDENTITY_ENCRYPTION_KEY_PROD` | Prod TOTP seal key (base64 32 bytes) |
   | `CSRF_SECRET_PROD` | Prod CSRF HMAC |
   | `OAUTH_SIGNING_KEY_PROD` | Prod RS256 PEM |
   | `IDENTITY_SERVICE_CLIENTS_PROD` | e.g. `citycatalyst:<long-random>` |
   | `SMTP_USER_PROD` / `SMTP_PASSWORD_PROD` | Prod SES |
   | `IDENTITY_ADMIN_EMAILS_PROD` | Optional. Admin allow-list for `/api/admin/clients/` |
   | `OAUTH_RESOURCE_SERVERS_PROD` | Optional. `id:secret` pairs allowed to introspect |

   Generate helpers:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072
   ```

5. **GHCR** — prod cluster must pull `ghcr.io/open-earth-foundation/core-identity-service`.

## Release

1. Land work on `develop`, promote to `main` (this also rolls identity-test).
2. Tag `vX.Y.Z` on the commit that should go to production.
3. `deploy-prod.yml` runs checks, publishes versioned images, migrates RDS, and rolls `core-identity-prod` (2 replicas).
4. Smoke:
   - `GET https://identity.openearth.io/api/health/`
   - `GET https://identity.openearth.io/.well-known/openid-configuration/`
   - `GET https://identity.openearth.io/.well-known/jwks.json/`

Manual redeploy of an existing version: Actions → **Deploy identity prod (tag)** → workflow_dispatch → set `image_tag` to `1.2.3`.

Do **not** point production CityCatalyst at this IdP until the checklist in [`production-cutover-checklist.md`](./production-cutover-checklist.md) is green. Identity can be healthy while CC prod still uses password login.

## User copy (before CC-1283 lands on prod)

Production CityCatalyst still has `password_hash` until the cutover release. Copy with `scripts/copy-from-citycatalyst.ts`, not the post-1283 copier.

```bash
kubectl create configmap identity-prod-copy-script \
  --from-file=copy-from-citycatalyst.ts=scripts/copy-from-citycatalyst.ts \
  -n default --dry-run=client -o yaml | kubectl apply -f -
# Inject identity RDS env onto the Job, then dry-run:
kubectl apply -f k8s/prod/copy-from-cc-job.yml
```

Back up identity prod RDS before `--apply`. Copy **before** shipping a CityCatalyst production image that drops credential columns.

## Manifests

| File | Purpose |
|------|---------|
| `k8s/prod/db-configmap.yml` | Non-secret DB defaults (`PORT`, `NAME`) |
| `k8s/prod/core-identity.yml` | App Deployment (2 replicas) + Service |
| `k8s/prod/pdb.yml` | PodDisruptionBudget (`minAvailable: 1`) |
| `k8s/prod/migrate.yml` | Migration Job template (RDS env injected by workflow) |
| `k8s/prod/ingress-patch.json` | Host rule on shared prod ingress `ingress` |
| `k8s/prod/ingress.yml` | Dedicated Ingress if the cluster has no shared `ingress` |
| `k8s/prod/copy-from-cc-job.yml` | One-shot user/client copy from prod CityCatalyst |

## Rollback

- Redeploy the previous `vX.Y.Z` image tag via workflow_dispatch.
- Leave CityCatalyst prod on password login until Identity prod is healthy again.
- Do not reuse the prod signing key on develop or staging.
