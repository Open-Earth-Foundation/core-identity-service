import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { assertCanBeInTesting, requireDeveloper } from "@/lib/developer";

/**
 * Puts an app back in testing: only its developer can sign in, and everyone
 * else loses it, as if they had revoked it (ClientService.setTesting). For its
 * developer or an admin.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ClientService.get(clientId);
  if (!client || (client.ownerUserId !== caller.userId && !caller.isAdmin)) {
    throw createHttpError.NotFound("No client with that id");
  }
  assertCanBeInTesting(client);

  return NextResponse.json({
    data: await ClientService.setTesting(clientId, true),
  });
});
