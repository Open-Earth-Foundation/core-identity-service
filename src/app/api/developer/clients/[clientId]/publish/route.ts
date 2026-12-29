import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { requireDeveloper, reviewableClient } from "@/lib/developer";

/**
 * Lets everyone sign in to an app (takes it out of testing): the app's review.
 * Only an admin decides, app by app, whoever registered it; the decision is
 * recorded with who made it. Developers ask with POST …/publish-request/.
 * Calling it for an app that is already open changes nothing.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  await reviewableClient(caller, clientId);
  if (!caller.isAdmin) {
    throw createHttpError.Forbidden(
      "An OpenEarth Identity admin reviews each app before everyone can sign in. Ask them: POST /api/developer/clients/{clientId}/publish-request/.",
    );
  }

  return NextResponse.json({
    data: await ClientService.approve(clientId, caller.userId),
  });
});
