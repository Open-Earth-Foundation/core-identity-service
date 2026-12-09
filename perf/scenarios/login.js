/**
 * Scenario B — Password login (+ CSRF).
 *
 * Requires seeded load users (see scripts/seed-load-users.ts).
 * Each VU uses a distinct email so LoginRateLimit (5/15m) does not collide.
 *
 * Env:
 *   LOAD_PASSWORD   — shared password for loadtest-* users
 *   LOAD_USER_COUNT — how many seeded users (default 50)
 *   VUS / DURATION
 */
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";
import {
  loadEmail,
  loadPassword,
  login,
  requireEnv,
} from "../lib/helpers.js";

const loginTrend = new Trend("login_duration", true);
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    login: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "20s", target: Number(__ENV.VUS || 5) },
        { duration: __ENV.DURATION || "1m", target: Number(__ENV.VUS || 5) },
        { duration: "10s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // bcrypt@12 dominates — draft SLO ~1.5–2s p95 on a single replica
    login_duration: ["p(95)<2000"],
    errors: ["rate<0.05"],
  },
};

export function setup() {
  requireEnv(["LOAD_PASSWORD"]);
  return {
    password: loadPassword(),
    userCount: Number(__ENV.LOAD_USER_COUNT || 50),
  };
}

export default function (data) {
  // 1-based emails: loadtest-0001 … loadtest-NNNN
  const idx = ((__VU - 1) % data.userCount) + 1;
  const email = loadEmail(idx);

  const started = Date.now();
  const result = login(email, data.password, {});
  loginTrend.add(Date.now() - started);

  const ok = check(result, {
    "login 200": (r) => r.status === 200,
    "session cookie set": (r) => !!r.jar.op_session,
  });
  errorRate.add(!ok);

  if (!ok && result.status === 429) {
    // Back off hard — we are hammering LoginRateLimit.
    sleep(5);
  } else {
    sleep(Number(__ENV.THINK_TIME || 0.5));
  }
}
