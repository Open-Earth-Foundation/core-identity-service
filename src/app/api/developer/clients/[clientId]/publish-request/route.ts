import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import { z } from "zod";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { ownClient, requireDeveloper } from "@/lib/developer";

const declineRequest = z.object({
  reason: z.string().trim().min(1, "Say why, for the developer.").max(2000),
});

/**
 * Asks an admin to let everyone sign in to one of the caller's apps: the app
 * goes to review. Every app does, whoever registered it; an admin decides with
 * POST …/publish/, or declines with DELETE. The admin pages show the request;
 * asking again keeps the first date.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ownClient(caller, clientId);
  if (!client.testing) {
    throw createHttpError.Conflict("Everyone can already sign in to this app.");
  }
  if (caller.isAdmin) {
    throw createHttpError.Conflict(
      "You review apps yourself: POST /api/developer/clients/{clientId}/publish/.",
    );
  }

  return NextResponse.json({
    data: await ClientService.setPublishRequest(clientId, true),
  });
});

/**
 * Its developer takes the request back, or an admin declines it, saying why
 * in `reason`: the developer sees it, and the decision is recorded. The app
 * stays in testing.
 */
export const DELETE = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ClientService.get(clientId);
  if (!client || (client.ownerUserId !== caller.userId && !caller.isAdmin)) {
    throw createHttpError.NotFound("No client with that id");
  }

  if (client.ownerUserId === caller.userId) {
    return NextResponse.json({
      data: await ClientService.setPublishRequest(clientId, false),
    });
  }
  const { reason } = declineRequest.parse(await req.json().catch(() => ({})));
  return NextResponse.json({
    data: await ClientService.decline(clientId, caller.userId, reason),
  });
});
