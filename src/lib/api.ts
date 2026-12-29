import { NextResponse } from "next/server";
import createHttpError from "http-errors";
import { ZodError } from "zod";
import { logger } from "@/lib/logger";
import { db } from "@/models";

/** Next passes dynamic route params as a promise. Routes without params ignore it. */
export type RouteContext = { params: Promise<Record<string, string>> };

type Handler = (req: Request, ctx: RouteContext) => Promise<Response>;

/** Turns an error a route threw into the answer, or null for a 500. */
type ErrorAnswer = (err: unknown) => Response | null;

/** Initializes the DB, logs the request and answers errors the given way. */
function handle(handler: Handler, answer: ErrorAnswer) {
  return async (req: Request, ctx: RouteContext): Promise<Response> => {
    const started = Date.now();
    try {
      if (!db.initialized) await db.initialize();
      const res = await handler(req, ctx);
      logger.info(
        { method: req.method, path: new URL(req.url).pathname, status: res.status, duration: Date.now() - started },
        "request",
      );
      return res;
    } catch (err: unknown) {
      if (createHttpError.isHttpError(err)) {
        logger.warn(
          { status: err.statusCode, message: err.message },
          "request error",
        );
      }
      const res = answer(err);
      if (res) return res;
      logger.error({ err: String(err) }, "Unhandled error");
      return NextResponse.json(
        { error: { message: "Internal server error" } },
        { status: 500 },
      );
    }
  };
}

/**
 * Thin wrapper: initializes the DB, maps known errors to HTTP responses.
 * Does not authenticate; routes that need a session call SessionService themselves.
 */
export function apiHandler(handler: Handler) {
  return handle(handler, (err) => {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: { message: "Validation error", issues: err.issues } },
        { status: 422 },
      );
    }
    if (createHttpError.isHttpError(err)) {
      // A code, when the error has one, lets a form react without reading the message.
      const code = typeof err.code === "string" ? err.code : undefined;
      return NextResponse.json(
        { error: code ? { message: err.message, code } : { message: err.message } },
        { status: err.statusCode },
      );
    }
    return null;
  });
}

/** The error codes of RFC 6749 section 5.2. */
const OAUTH_ERRORS = new Set([
  "invalid_request",
  "invalid_client",
  "invalid_grant",
  "unauthorized_client",
  "unsupported_grant_type",
  "invalid_scope",
]);

/**
 * For the endpoints OAuth clients call with a form (token, revocation,
 * introspection). Errors are answered as RFC 6749 section 5.2 says,
 * `{ "error": "invalid_grant", "error_description": "…" }`, so a client library
 * can tell a spent refresh token from a broken request. An error thrown with
 * one of those codes keeps it; a failed client authentication is
 * `invalid_client` with a 401; anything else the client sent wrong is
 * `invalid_request`.
 */
export function oauthHandler(handler: Handler) {
  return handle(handler, (err) => {
    let status = 400;
    let error = "invalid_request";
    let description = "The request is not valid.";
    if (err instanceof ZodError) {
      description = err.issues.map((issue) => issue.message).join("; ");
    } else if (createHttpError.isHttpError(err) && err.statusCode < 500) {
      description = err.message;
      if (typeof err.code === "string" && OAUTH_ERRORS.has(err.code)) {
        error = err.code;
      } else if (err.statusCode === 401) {
        error = "invalid_client";
      }
      if (error === "invalid_client") status = 401;
    } else {
      return null;
    }
    const headers: Record<string, string> = {
      "Cache-Control": "no-store",
      Pragma: "no-cache",
    };
    if (status === 401) {
      headers["WWW-Authenticate"] = 'Basic realm="OpenEarth Identity"';
    }
    return NextResponse.json(
      { error, error_description: description },
      { status, headers },
    );
  });
}

/**
 * For an endpoint that takes a Bearer access token (userinfo). Errors are
 * answered as RFC 6750 section 3 says, with a `WWW-Authenticate: Bearer`
 * header. An error thrown with the code `invalid_token` (a token that isn't
 * good) or `insufficient_scope` (a 403) names it there; a request with no token
 * gets a bare challenge, as the RFC asks.
 */
export function bearerHandler(handler: Handler) {
  return handle(handler, (err) => {
    if (!createHttpError.isHttpError(err) || err.statusCode >= 500) return null;
    const code =
      err.code === "invalid_token" || err.code === "insufficient_scope"
        ? err.code
        : undefined;
    const challenge = ['realm="OpenEarth Identity"'];
    if (code) {
      challenge.push(
        `error="${code}"`,
        `error_description="${err.message.replace(/["\\]/g, "")}"`,
      );
    }
    return NextResponse.json(
      code
        ? { error: code, error_description: err.message }
        : { error_description: err.message },
      {
        status: code === "insufficient_scope" ? 403 : err.statusCode,
        headers: {
          "WWW-Authenticate": `Bearer ${challenge.join(", ")}`,
          "Cache-Control": "no-store",
        },
      },
    );
  });
}
