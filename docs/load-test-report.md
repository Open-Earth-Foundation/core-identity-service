# OpenEarth Identity load-test report (CC-1339)

**Date:** 2026-12-09  
**Target:** `https://identity-test.openearth.dev` (Option B staging IdP)  
**Image:** `ghcr.io/open-earth-foundation/core-identity-service:795e49e86bee3dbf2951d2a844bdc5a487055778`  
**Topology:** 1× `core-identity-test` (requests 100m CPU / 256Mi, limit 512Mi) + 1× `identity-test-db`  
**Runner:** k6 v0.57.0 from a laptop → shared ALB (so numbers include ~250–300 ms network floor)  
**Harness:** [`perf/`](../perf/README.md)

Do **not** replay these against production.

## Tooling

| Item | Choice |
| --- | --- |
| Tool | **k6** (scripts in `perf/scenarios/`) |
| Users | 50 seeded `loadtest-NNNN@identity-test.local` (`scripts/seed-load-users.ts` / `perf/generate-seed-sql.js`) |
| Client | CC-test confidential first-party `k9ASFev9NsWchUXV2OVnl4AC` |
| Rate-limit hygiene | Seed truncates `LoginRateLimit`; scenario E leaves a window that should be cleared after |

## Draft SLOs vs baseline (5 VUs unless noted)

| Scenario | Metric | Draft SLO | Observed p95 | Result |
| --- | --- | --- | --- | --- |
| A Discovery | `discovery_duration` / `jwks_duration` | &lt; 500 ms (ALB) | ~325 ms | Pass (0% errors, ~20 rps) |
| B Login | `login_duration` (CSRF+bcrypt) | &lt; 1.5–2 s | **869 ms** | Pass (278 iters, 0% errors) |
| C OIDC e2e | `oidc_e2e_duration` | &lt; 3 s | **1.60 s** | Pass |
| C Authorize | `authorize_duration` | &lt; 800 ms | **328 ms** | Pass |
| C Token | `token_duration` | &lt; 500 ms | **333 ms** | Pass |
| D Refresh | `refresh_duration` | &lt; 500 ms | **348 ms** | Pass (rotation ×3) |
| E Rate limit | no 5xx | 0% 5xx | 0% 5xx; 162×429 / 6×401 | Pass |

JSON summaries (local, gitignored): `perf/results/*-summary.json`.

## Hotspots

1. **bcrypt cost 12** — dominates login (~0.5 s of the ~0.85 s login p95 after CSRF). Expected; do not “fix” by lowering cost without a security review.
2. **LoginRateLimit DB round-trip** — every attempt upserts/`findByPk` before verify. Fine at this load; watch under multi-replica + high failed-login RPS.
3. **Session write** — successful login inserts a session row + sets `op_session`.
4. **Token path** — RS256 sign + refresh-token persistence; p95 ~330 ms is mostly ALB + DB, not CPU-bound at 5 VUs.
5. **Single replica** — no horizontal headroom yet; CPU after login/OIDC soak settled ~35–48m (requests 100m).

## Failure modes exercised

- **429 path (scenario E):** after 5 failed attempts on one email, responses flip to 429. Zero 5xx. DB CPU stayed single-digit millicores after the run — rate limit does **not** melt Postgres at this intensity.
- **Refresh rotation:** each refresh returns a new refresh token; scripts chain serially (parallel refresh of the same token would correctly fail).

## Capacity notes (qualitative)

At **5 concurrent login/OIDC VUs** on one pod, identity-test is comfortable (CPU ≪ request). Rough order-of-magnitude before you’d want a second replica or larger CPU request:

- Login-bound traffic: bcrypt serializes on the event loop / libuv threadpool — expect saturation well before the ALB. Step VUs (10 → 20 → 40) in a maintenance window and watch `login_duration` p95 + pod CPU.
- Discovery/JWKS: already ~20 rps with headroom; cache at the RP (CC already fetches JWKS) matters more than OP replicas.
- Token/refresh: cheaper than login; DB connection pool and refresh-token table growth are the long-term watches.

## Recommendations for prod sizing

1. Start prod at **2 replicas** of Identity (rolling + AZ cushion), each ≥ **200m CPU / 256Mi** request once login RPS is non-trivial.
2. Keep **bcrypt 12**; scale out replicas rather than cheapening hashes.
3. Ensure Postgres connection limits ≥ `replicas × sequelize pool max`, and index/`LoginRateLimit` stays tiny (it does).
4. RP-side: cache discovery/JWKS; avoid login storms from shared test accounts (rate limit is per email).
5. Re-run scenario B/C at 20+ VUs before production enablement cutover; record CPU/throttling from metrics-server or Datadog.

## Acceptance checklist (CC-1339)

- [x] Tooling chosen (k6) and scripts in `core-identity-service/perf/`
- [x] Targets documented (table above)
- [x] Run against dedicated staging (`identity-test`); report with metrics + CPU notes
- [x] Hotspots listed
- [x] Prod sizing recommendations

## Reproduce

See [`perf/README.md`](../perf/README.md). Clear rate limits after scenario E:

```sql
TRUNCATE "LoginRateLimit";
```
