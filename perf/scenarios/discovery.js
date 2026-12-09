/**
 * Scenario A — Discovery + JWKS (cache-friendly GETs).
 *
 *   perf\\bin\\k6-v0.57.0-windows-amd64\\k6.exe run perf/scenarios/discovery.js
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";
import { baseUrl } from "../lib/helpers.js";

const discoveryTrend = new Trend("discovery_duration", true);
const jwksTrend = new Trend("jwks_duration", true);
const errorRate = new Rate("errors");

export const options = {
  scenarios: {
    discovery: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE || 20),
      timeUnit: "1s",
      duration: __ENV.DURATION || "1m",
      preAllocatedVUs: Number(__ENV.VUS || 10),
      maxVUs: Number(__ENV.MAX_VUS || 50),
    },
  },
  thresholds: {
    // External ALB + TLS: ~250–350ms floor from the runner; 500ms is the gate.
    discovery_duration: ["p(95)<500"],
    jwks_duration: ["p(95)<500"],
    errors: ["rate<0.01"],
    http_req_failed: ["rate<0.01"],
  },
};

export default function () {
  const base = baseUrl();

  const disc = http.get(`${base}/.well-known/openid-configuration`);
  discoveryTrend.add(disc.timings.duration);
  const discOk = check(disc, {
    "discovery 200": (r) => r.status === 200,
    "discovery has jwks_uri": (r) => {
      try {
        return !!r.json().jwks_uri;
      } catch (_) {
        return false;
      }
    },
  });
  errorRate.add(!discOk);

  // Trailing slash matches Next App Router; bare path also 200s.
  const jwks = http.get(`${base}/.well-known/jwks.json/`);
  jwksTrend.add(jwks.timings.duration);
  const jwksOk = check(jwks, {
    "jwks 200": (r) => r.status === 200,
    "jwks has keys": (r) => {
      try {
        return Array.isArray(r.json().keys) && r.json().keys.length > 0;
      } catch (_) {
        return false;
      }
    },
  });
  errorRate.add(!jwksOk);

  sleep(0.05);
}
