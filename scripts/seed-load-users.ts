/**
 * Seed N synthetic users for CC-1339 load tests on identity-test (or local).
 *
 * Usage:
 *   LOAD_PASSWORD='LoadTest-Cc1339!aA1' LOAD_USER_COUNT=50 npx tsx scripts/seed-load-users.ts
 *   LOAD_PASSWORD='...' LOAD_USER_COUNT=50 npx tsx scripts/seed-load-users.ts --apply
 *
 * Dry-run by default. Pass --apply to insert/update.
 * Also truncates LoginRateLimit when --apply (so prior 429 windows do not block).
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { hashPassword } from "../src/lib/password";

const COUNT = Number(process.env.LOAD_USER_COUNT || 50);
const DOMAIN = process.env.LOAD_EMAIL_DOMAIN || "identity-test.local";
const PASSWORD = process.env.LOAD_PASSWORD;
const apply = process.argv.includes("--apply");

function emailFor(i: number): string {
  return `loadtest-${String(i).padStart(4, "0")}@${DOMAIN}`;
}

async function main() {
  if (!PASSWORD) {
    throw new Error("LOAD_PASSWORD is required");
  }

  const client = new Client({
    host: process.env.DATABASE_HOST || "localhost",
    port: Number(process.env.DATABASE_PORT || 5432),
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
  });
  await client.connect();

  console.log(
    `${apply ? "APPLY" : "DRY-RUN"}: ${COUNT} users @ ${DOMAIN}, bcrypt cost from hashPassword()`,
  );

  const passwordHash = await hashPassword(PASSWORD);
  console.log("password hash ready");

  let inserted = 0;
  let updated = 0;

  for (let i = 1; i <= COUNT; i++) {
    const email = emailFor(i);
    const existing = await client.query(
      `SELECT user_id FROM "User" WHERE lower(email) = lower($1)`,
      [email],
    );

    if (existing.rowCount && existing.rows[0]) {
      if (apply) {
        await client.query(
          `UPDATE "User"
           SET password_hash = $1, anonymized_at = NULL, two_factor_enabled = false,
               two_factor_secret = NULL, last_updated = NOW()
           WHERE user_id = $2`,
          [passwordHash, existing.rows[0].user_id],
        );
      }
      updated++;
    } else {
      if (apply) {
        await client.query(
          `INSERT INTO "User" (
             user_id, email, name, password_hash,
             two_factor_enabled, created, last_updated
           ) VALUES ($1, $2, $3, $4, false, NOW(), NOW())`,
          [randomUUID(), email, `Load Test ${i}`, passwordHash],
        );
      }
      inserted++;
    }
  }

  if (apply) {
    await client.query(`TRUNCATE "LoginRateLimit"`);
    console.log("Truncated LoginRateLimit");
  }

  console.log({ inserted, updated, apply });
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
