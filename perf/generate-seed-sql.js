/**
 * One-shot helper: write seed-load-users.sql for identity-test.
 * Usage: node perf/generate-seed-sql.js
 */
const { randomUUID } = require("crypto");
const fs = require("fs");
const path = require("path");

const hash =
  "$2b$12$HjrKQ3v1iOG876jdkuB83eqrFUTTjiuX9W5mnfl9vvadTrLNq5ZSa";
const n = Number(process.env.LOAD_USER_COUNT || 50);
const lines = ["BEGIN;", 'TRUNCATE "LoginRateLimit";'];

for (let i = 1; i <= n; i++) {
  const email = `loadtest-${String(i).padStart(4, "0")}@identity-test.local`;
  const name = `Load Test ${i}`;
  const id = randomUUID();
  lines.push(
    `INSERT INTO "User" (user_id, email, name, password_hash, two_factor_enabled, two_factor_recovery_hashes, created, last_updated) ` +
      `VALUES ('${id}', '${email}', '${name}', '${hash}', false, ARRAY[]::text[], NOW(), NOW()) ` +
      `ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, anonymized_at = NULL, ` +
      `two_factor_enabled = false, two_factor_secret = NULL, last_updated = NOW();`,
  );
}

lines.push("COMMIT;");
lines.push(
  `SELECT count(*) AS load_users FROM "User" WHERE email LIKE 'loadtest-%@identity-test.local';`,
);

const out = path.join(__dirname, "seed-load-users.sql");
fs.writeFileSync(out, lines.join("\n") + "\n");
console.log(`wrote ${n} users → ${out}`);
