/**
 * Scenario E — Login rate-limit behaviour (429 must not melt the DB).
 *
 * Hammers a single known-bad password against one email until 429s appear.
 * Keep VUs low — this is a correctness/stability check, not a soak.
 *
 * Env: RATE_LIMIT_EMAIL (default: first loadtest user), LOAD_PASSWORD unused
 *      (we deliberately send a wrong password so clear() never runs).
 */
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";
import { loadEmail, login } from "../lib/helpers.js";

const loginTrend = new Trend("rate_limit_login_duration", true);
const status429 = new Counter("status_429");
const status401 = new Counter("status_401");
const otherStatus = new Counter("status_other");
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    rate_limit: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 3),
      duration: __ENV.DURATION || "45s",
    },
  },
  thresholds: {
    // After the window fills, most responses should be 429 or 401 — not 5xx.
    errors: ["rate<0.01"],
    rate_limit_login_duration: ["p(95)<2000"],
  },
};

export function setup() {
  return {
    email: __ENV.RATE_LIMIT_EMAIL || loadEmail(1),
    // Wrong on purpose — never clear the LoginRateLimit row via success path.
    password: __ENV.BAD_PASSWORD || "definitely-not-the-password-Cc1339",
  };
}

export default function (data) {
  const t0 = Date.now();
  const result = login(data.email, data.password, {});
  loginTrend.add(Date.now() - t0);

  if (result.status === 429) status429.add(1);
  else if (result.status === 401) status401.add(1);
  else otherStatus.add(1);

  // 5xx is the failure mode we care about under rate-limit pressure.
  const ok = check(result, {
    "not 5xx": (r) => r.status < 500,
  });
  errorRate.add(!ok);

  sleep(Number(__ENV.THINK_TIME || 0.2));
}
