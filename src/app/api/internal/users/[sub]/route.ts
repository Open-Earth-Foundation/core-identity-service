import { NextResponse } from "next/server";
import { z } from "zod";
import UserDeletionService from "@/backend/UserDeletionService";
import { apiHandler } from "@/lib/api";
import { requireServiceClient } from "@/lib/service-auth";

const subParam = z.string().uuid();

/**
 * DELETE /api/internal/users/{sub}
 *
 * Shell apps delete the identity record first (CC-1284). Authenticated with
 * `X-Service-Name` / `X-Service-Key` against `IDENTITY_SERVICE_CLIENTS`.
 * Always returns 204 so retries after a partial CityCatalyst failure are safe.
 */
export const DELETE = apiHandler(async (req, ctx) => {
  const caller = requireServiceClient(req);
  const { sub } = await ctx.params;
  const userId = subParam.parse(sub);

  const result = await UserDeletionService.deleteBySub(userId);
  // Include caller in the access log only (apiHandler already logs status).
  void caller;
  void result;

  return new NextResponse(null, { status: 204 });
});
