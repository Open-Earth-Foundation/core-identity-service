import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import DeveloperService from "@/backend/DeveloperService";
import ClientService from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { requireDeveloper } from "@/lib/developer";

/**
 * Lets everyone sign in to an app (takes it out of testing). For its developer
 * once the Tech Team has approved them, or for an admin.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  const client = await ClientService.get(clientId);
  const owner = client?.ownerUserId === caller.userId;
  if (!client || (!owner && !caller.isAdmin)) {
    throw createHttpError.NotFound("No client with that id");
  }
  if (
    !caller.isAdmin &&
    !(await DeveloperService.approval(caller.userId)).approved
  ) {
    throw createHttpError.Forbidden(
      "Only an approved developer or an OpenEarth Identity admin can let everyone sign in.",
    );
  }

  return NextResponse.json({
    data: await ClientService.setTesting(clientId, false),
  });
});
