/**
 * Scenario D — Refresh-token rotation under load.
 *
 * Each iteration: mint a fresh refresh token via OIDC, then refresh it
 * REFRESH_TIMES times serially (rotation requires the latest token).
 *
 * Env: CLIENT_ID, CLIENT_SECRET, LOAD_PASSWORD, LOAD_USER_COUNT
 */
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";
import {
  authorize,
  exchangeCode,
  loadEmail,
  loadPassword,
  login,
  pkcePair,
  refresh,
  requireEnv,
} from "../lib/helpers.js";

const refreshTrend = new Trend("refresh_duration", true);
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    refresh: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "15s", target: Number(__ENV.VUS || 5) },
        { duration: __ENV.DURATION || "1m", target: Number(__ENV.VUS || 5) },
        { duration: "10s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    refresh_duration: ["p(95)<500"],
    errors: ["rate<0.05"],
  },
};

export function setup() {
  requireEnv(["CLIENT_ID", "CLIENT_SECRET", "LOAD_PASSWORD"]);
  return {
    password: loadPassword(),
    userCount: Number(__ENV.LOAD_USER_COUNT || 50),
    refreshTimes: Number(__ENV.REFRESH_TIMES || 3),
  };
}

export default function (data) {
  const idx = ((__VU - 1) % data.userCount) + 1;
  const email = loadEmail(idx);

  const loggedIn = login(email, data.password, {});
  if (loggedIn.status !== 200) {
    errorRate.add(1);
    sleep(1);
    return;
  }

  const pkce = pkcePair();
  const authz = authorize(loggedIn.jar, pkce, {});
  if (!authz.code) {
    errorRate.add(1);
    sleep(1);
    return;
  }

  const tokens = exchangeCode(authz.code, pkce.verifier);
  if (!tokens.json.refresh_token) {
    errorRate.add(1);
    sleep(1);
    return;
  }

  let current = tokens.json.refresh_token;
  for (let i = 0; i < data.refreshTimes; i++) {
    const t0 = Date.now();
    const next = refresh(current);
    refreshTrend.add(Date.now() - t0);
    const ok = check(next, {
      "refresh 200": (r) => r.res.status === 200,
      "new refresh_token": (r) => !!r.json.refresh_token,
      "new access_token": (r) => !!r.json.access_token,
    });
    errorRate.add(!ok);
    if (!ok) break;
    current = next.json.refresh_token;
  }

  sleep(Number(__ENV.THINK_TIME || 0.3));
}
