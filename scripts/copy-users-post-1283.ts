/**
 * Copies User profile rows from a post-CC-1283 CityCatalyst DB (no
 * password_hash / 2FA columns) into the identity database.
 *
 *   npx tsx scripts/copy-users-post-1283.ts            # dry run
 *   npx tsx scripts/copy-users-post-1283.ts --apply    # writes
 *
 * Optional: BOOTSTRAP_PASSWORD — if set, every newly inserted user gets that
 * bcrypt hash so staging smoke can log in before password-reset emails.
 * Existing identity rows are never overwritten.
 */
import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "pg";
import bcrypt from "bcrypt";

const APPLY = process.argv.includes("--apply");
const BCRYPT_COST = 12;

function connect(prefix: "DATABASE" | "CITYCATALYST_DATABASE"): Client {
  const host = process.env[`${prefix}_HOST`];
  const database = process.env[`${prefix}_NAME`];
  const user = process.env[`${prefix}_USER`];
  if (!host || !database || !user) {
    throw new Error(`Set ${prefix}_HOST, ${prefix}_NAME and ${prefix}_USER`);
  }
  return new Client({
    host,
    port: Number(process.env[`${prefix}_PORT`] || 5432),
    database,
    user,
    password: process.env[`${prefix}_PASSWORD`] || undefined,
    ssl:
      process.env[`${prefix}_USE_SSL`] === "true"
        ? { rejectUnauthorized: false }
        : undefined,
  });
}

async function main(): Promise<void> {
  console.log(APPLY ? "Mode: APPLY" : "Mode: DRY RUN (nothing is written)");

  const source = connect("CITYCATALYST_DATABASE");
  const target = connect("DATABASE");
  await source.connect();
  await target.connect();

  try {
    await source.query("BEGIN READ ONLY");
    await target.query("BEGIN");

    // Detect credential columns — post-1283 CC has none.
    const cols = await source.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'User'`,
    );
    const names = new Set(cols.rows.map((r) => r.column_name));
    const hasPassword = names.has("password_hash");
    console.log(
      hasPassword
        ? "Source User has password_hash"
        : "Source User has no credentials (post-1283); copying profiles only",
    );

    const select = hasPassword
      ? `SELECT user_id, email, name, password_hash,
           COALESCE(two_factor_enabled, false) AS two_factor_enabled,
           two_factor_secret,
           COALESCE(two_factor_recovery_hashes, ARRAY[]::text[]) AS two_factor_recovery_hashes,
           last_active_at, anonymized_at, created, last_updated
         FROM "User"`
      : `SELECT user_id, email, name,
           NULL::text AS password_hash,
           false AS two_factor_enabled,
           NULL::text AS two_factor_secret,
           ARRAY[]::text[] AS two_factor_recovery_hashes,
           last_active_at, anonymized_at, created, last_updated
         FROM "User"`;

    const { rows } = await source.query(select);
    console.log(`Source users: ${rows.length}`);

    let bootstrapHash: string | null = null;
    const bootstrap = process.env.BOOTSTRAP_PASSWORD;
    if (bootstrap && !hasPassword) {
      bootstrapHash = await bcrypt.hash(bootstrap, BCRYPT_COST);
      console.log("BOOTSTRAP_PASSWORD set; new users will get that hash");
    }

    let inserted = 0;
    let skipped = 0;
    for (const row of rows) {
      const passwordHash =
        (row.password_hash as string | null) || bootstrapHash;
      const result = await target.query(
        `INSERT INTO "User" (
           user_id, email, name, password_hash,
           two_factor_enabled, two_factor_secret, two_factor_recovery_hashes,
           last_active_at, anonymized_at, created, last_updated
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (user_id) DO NOTHING`,
        [
          row.user_id,
          row.email,
          row.name,
          passwordHash,
          row.two_factor_enabled ?? false,
          row.two_factor_secret,
          row.two_factor_recovery_hashes ?? [],
          row.last_active_at,
          row.anonymized_at,
          row.created,
          row.last_updated,
        ],
      );
      if (result.rowCount && result.rowCount > 0) inserted += 1;
      else skipped += 1;
    }

    console.log(`Inserted: ${inserted}; skipped (already present): ${skipped}`);

    if (APPLY) {
      await target.query("COMMIT");
      console.log("Committed.");
    } else {
      await target.query("ROLLBACK");
      console.log("Rolled back (dry run).");
    }
    await source.query("COMMIT");
  } catch (err) {
    await source.query("ROLLBACK").catch(() => undefined);
    await target.query("ROLLBACK").catch(() => undefined);
    console.error("Copy failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await source.end().catch(() => undefined);
    await target.end().catch(() => undefined);
  }
}

void main();
