/**
 * Scenario C — Full OIDC PKCE: login → authorize → token.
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
  requireEnv,
} from "../lib/helpers.js";

const loginTrend = new Trend("login_duration", true);
const authorizeTrend = new Trend("authorize_duration", true);
const tokenTrend = new Trend("token_duration", true);
const e2eTrend = new Trend("oidc_e2e_duration", true);
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    oidc: {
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
    login_duration: ["p(95)<2000"],
    authorize_duration: ["p(95)<800"],
    token_duration: ["p(95)<500"],
    oidc_e2e_duration: ["p(95)<3000"],
    errors: ["rate<0.05"],
  },
};

export function setup() {
  requireEnv(["CLIENT_ID", "CLIENT_SECRET", "LOAD_PASSWORD"]);
  return {
    password: loadPassword(),
    userCount: Number(__ENV.LOAD_USER_COUNT || 50),
  };
}

export default function (data) {
  const idx = ((__VU - 1) % data.userCount) + 1;
  const email = loadEmail(idx);
  const e2eStart = Date.now();

  const t0 = Date.now();
  const loggedIn = login(email, data.password, {});
  loginTrend.add(Date.now() - t0);
  if (
    !check(loggedIn, {
      "login 200": (r) => r.status === 200,
    })
  ) {
    errorRate.add(1);
    sleep(1);
    return;
  }

  const pkce = pkcePair();
  const t1 = Date.now();
  const authz = authorize(loggedIn.jar, pkce, {});
  authorizeTrend.add(Date.now() - t1);
  if (
    !check(authz, {
      "authorize 302": (r) => r.res.status === 302 || r.res.status === 303,
      "authorize has code": (r) => !!r.code,
    })
  ) {
    errorRate.add(1);
    sleep(1);
    return;
  }

  const t2 = Date.now();
  const tokens = exchangeCode(authz.code, pkce.verifier);
  tokenTrend.add(Date.now() - t2);
  const tokenOk = check(tokens, {
    "token 200": (r) => r.res.status === 200,
    "has access_token": (r) => !!r.json.access_token,
    "has id_token": (r) => !!r.json.id_token,
    "has refresh_token": (r) => !!r.json.refresh_token,
  });
  errorRate.add(!tokenOk);

  e2eTrend.add(Date.now() - e2eStart);
  sleep(Number(__ENV.THINK_TIME || 0.5));
}
