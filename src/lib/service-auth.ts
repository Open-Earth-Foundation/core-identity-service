import { timingSafeEqual } from "node:crypto";
import createHttpError from "http-errors";

/**
 * Shell apps (CityCatalyst today) call internal identity APIs with
 * `X-Service-Name` + `X-Service-Key`. Clients are listed in
 * `IDENTITY_SERVICE_CLIENTS` as comma-separated `name:secret` pairs.
 *
 * With nothing configured, every call fails closed.
 */
export function requireServiceClient(req: Request): string {
  const failure = () =>
    createHttpError.Unauthorized("Service authentication failed.");

  const name = req.headers.get("X-Service-Name")?.trim();
  const key = req.headers.get("X-Service-Key") ?? "";
  if (!name || !key) throw failure();

  const registered = (process.env.IDENTITY_SERVICE_CLIENTS ?? "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const colon = pair.indexOf(":");
      return colon < 0
        ? null
        : { id: pair.slice(0, colon), secret: pair.slice(colon + 1) };
    });

  // Compare every entry so timing does not reveal which names exist.
  let matched = false;
  for (const entry of registered) {
    if (entry && entry.id === name && secretsEqual(key, entry.secret)) {
      matched = true;
    }
  }
  if (!matched) throw failure();
  return name;
}

function secretsEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
