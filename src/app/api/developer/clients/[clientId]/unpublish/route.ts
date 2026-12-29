import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import { z } from "zod";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { assertCanBeInTesting, requireDeveloper } from "@/lib/developer";

const backToTestingRequest = z
  .object({ reason: z.string().trim().max(2000).optional() })
  .optional();

/**
 * Puts an app back in testing: only its developer can sign in, and everyone
 * else loses it, as if they had revoked it (ClientService.putInTesting). For
 * its developer or an admin, who may say why in `reason`; the decision is
 * recorded. Opening it again takes a new review.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ClientService.get(clientId);
  if (!client || (client.ownerUserId !== caller.userId && !caller.isAdmin)) {
    throw createHttpError.NotFound("No client with that id");
  }
  assertCanBeInTesting(client);
  const body = backToTestingRequest.parse(
    await req.json().catch(() => undefined),
  );

  return NextResponse.json({
    data: await ClientService.putInTesting(
      clientId,
      caller.userId,
      body?.reason,
    ),
  });
});
