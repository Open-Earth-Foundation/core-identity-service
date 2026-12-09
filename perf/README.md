# OpenEarth Identity load tests (CC-1339)

k6 harness against **`https://identity-test.openearth.dev`** (Option B staging IdP).
Do **not** point these at production.

## Prerequisites

- k6 ≥ 0.57 (Windows binary vendored under `perf/bin/`, gitignored except the folder marker)
- Seeded load users (`loadtest-0001@identity-test.local` …) with a shared password
- Confidential CC-test client credentials (`CLIENT_ID` / `CLIENT_SECRET`)

### Install k6 (if `perf/bin` is empty)

```bat
curl.exe -L -o perf\bin\k6.zip https://github.com/grafana/k6/releases/download/v0.57.0/k6-v0.57.0-windows-amd64.zip
tar -xf perf\bin\k6.zip -C perf\bin
```

Or: `docker run --rm -v %CD%/perf:/perf grafana/k6 run /perf/scenarios/discovery.js`

## Seed users

Against identity-test DB (port-forward or in-cluster job):

```bat
set LOAD_PASSWORD=LoadTest-Cc1339!aA1
set LOAD_USER_COUNT=50
set DATABASE_HOST=...
set DATABASE_NAME=identity
set DATABASE_USER=identity
set DATABASE_PASSWORD=...
npx tsx scripts/seed-load-users.ts --apply
```

Or apply the generated SQL helper once users/hash are known (see report).

`seed-load-users.ts --apply` also `TRUNCATE`s `LoginRateLimit`.

## Scenarios

| Script | What it measures |
| --- | --- |
| `scenarios/discovery.js` | A — `openid-configuration` + JWKS |
| `scenarios/login.js` | B — CSRF + password login (bcrypt hotspot) |
| `scenarios/oidc-code-token.js` | C — login → authorize → token (PKCE) |
| `scenarios/refresh.js` | D — refresh-token rotation |
| `scenarios/rate-limit.js` | E — 429 path under bad-password hammer |

### Draft SLOs (single replica, identity-test)

| Endpoint | p95 target |
| --- | --- |
| Discovery / JWKS | &lt; 300 ms |
| Login (bcrypt 12) | &lt; 1.5–2 s |
| Authorize | &lt; 800 ms |
| Token / refresh | &lt; 500 ms |
| OIDC e2e | &lt; 3 s |

Tune via env: `VUS`, `DURATION`, `RATE`, `THINK_TIME`, `LOAD_USER_COUNT`.

## Run (CMD)

```bat
set K6=perf\bin\k6-v0.57.0-windows-amd64\k6.exe
set BASE_URL=https://identity-test.openearth.dev
set CLIENT_ID=k9ASFev9NsWchUXV2OVnl4AC
set CLIENT_SECRET=***
set LOAD_PASSWORD=LoadTest-Cc1339!aA1
set LOAD_USER_COUNT=50
set VUS=5
set DURATION=1m

%K6% run perf\scenarios\discovery.js
%K6% run perf\scenarios\login.js
%K6% run perf\scenarios\oidc-code-token.js
%K6% run perf\scenarios\refresh.js
%K6% run perf\scenarios\rate-limit.js
```

Write JSON summaries:

```bat
%K6% run --summary-export=perf\results\discovery-summary.json perf\scenarios\discovery.js
```

## Safety

- Target **identity-test** only (`BASE_URL` default).
- Keep VUs modest on the shared cluster (start at 5; step up after reading CPU).
- Scenario E intentionally burns a rate-limit window — clear with `TRUNCATE "LoginRateLimit"` or re-seed before other scenarios.
- Never commit `CLIENT_SECRET` / `LOAD_PASSWORD`.

## Report

See [`docs/load-test-report.md`](../docs/load-test-report.md) after a baseline run.
