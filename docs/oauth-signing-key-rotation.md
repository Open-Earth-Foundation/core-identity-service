# OAuth signing key rotation runbook

**Related:** [CC-1340](https://linear.app/openearth/issue/CC-1340), architecture §8.5  
**Scope:** OpenEarth Identity (`OAUTH_SIGNING_KEY` / JWKS) on develop and identity-test / prod.

Today the OP signs access and ID tokens with a **single** RSA private key from
`OAUTH_SIGNING_KEY`. `GET /.well-known/jwks.json/` publishes that key’s public
half. Dual-key overlap in JWKS (architecture “Planned”) is **not** implemented
yet — rotation is therefore a short outage window for in-flight token verify,
bounded by access/ID token TTL (**15 minutes**) plus JWKS cache (**max-age=300**).

## Planned rotation (no compromise)

1. Generate a new RSA private key (≥2048 bits; prefer 3072):
   ```bash
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out new-signing.pem
   ```
2. Store the PEM in the secret store (GitHub Actions secret /
   `OAUTH_SIGNING_KEY` or `OAUTH_SIGNING_KEY_TEST` for staging).
3. Deploy / `kubectl set env` the Identity deployment with the new PEM and
   roll the pods.
4. Confirm:
   - `GET /api/health/` → ok  
   - `GET /.well-known/jwks.json/` → new `kid`  
   - One OIDC login on the affected RP (CC develop or test).
5. Wait **≥ 20 minutes** (15m token TTL + 5m JWKS cache) before deleting the
   old private key from the secret store.
6. Record the rotation (date, env, old/new `kid`) in the change log / ticket.

## Suspected compromise

1. Rotate as above **immediately** (do not wait for TTL).
2. Revoke refresh-token families if tooling exists for a mass revoke; otherwise
   force re-login by clearing OP sessions / notifying RPs.
3. Treat outstanding access tokens as untrusted until TTL elapses; tighten
   if a resource server can deny by `kid`.

## Staging vs develop

| Env | Host | Secret |
|-----|------|--------|
| Develop | `identity.openearth.dev` | `OAUTH_SIGNING_KEY` |
| Staging | `identity-test.openearth.dev` | `OAUTH_SIGNING_KEY_TEST` |
| Production | `identity.citycatalyst.io` | `OAUTH_SIGNING_KEY_PROD` |

Do **not** reuse the same private key across environments.

## Follow-up (optional hardening)

- Publish old + new keys in JWKS during overlap (architecture §8.5).
- Automate rotation Job with dual-key window.
