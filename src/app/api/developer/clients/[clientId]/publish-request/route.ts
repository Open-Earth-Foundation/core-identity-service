import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import DeveloperService from "@/backend/DeveloperService";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { ownClient, requireDeveloper } from "@/lib/developer";

/**
 * Asks an admin to let everyone sign in to one of the caller's apps. For a
 * developer who isn't approved yet: an approved one lets everyone in
 * themselves (POST …/publish/). The admin pages show the request; asking again
 * keeps the first date.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ownClient(caller, clientId);
  if (!client.testing) {
    throw createHttpError.Conflict("Everyone can already sign in to this app.");
  }
  if (
    caller.isAdmin ||
    (await DeveloperService.approval(caller.userId)).approved
  ) {
    throw createHttpError.Conflict(
      "You can let everyone sign in yourself: POST /api/developer/clients/{clientId}/publish/.",
    );
  }

  return NextResponse.json({
    data: await ClientService.setPublishRequest(clientId, true),
  });
});

/**
 * Withdraws the request (its developer) or declines it (an admin). The app
 * stays in testing.
 */
export const DELETE = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ClientService.get(clientId);
  if (!client || (client.ownerUserId !== caller.userId && !caller.isAdmin)) {
    throw createHttpError.NotFound("No client with that id");
  }

  return NextResponse.json({
    data: await ClientService.setPublishRequest(clientId, false),
  });
});
