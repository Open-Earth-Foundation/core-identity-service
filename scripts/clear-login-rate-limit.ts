/**
 * Dev helper: wipe LoginRateLimit so local testing can continue after 429s.
 * Usage: npx tsx scripts/clear-login-rate-limit.ts
 */
import "dotenv/config";
import { Client } from "pg";

async function main() {
  const client = new Client({
    host: process.env.DATABASE_HOST || "localhost",
    port: Number(process.env.DATABASE_PORT || 5432),
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
  });
  await client.connect();
  const result = await client.query('TRUNCATE "LoginRateLimit"');
  console.log("Cleared LoginRateLimit.", result.command);
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
