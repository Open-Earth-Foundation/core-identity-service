import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import { assertNotProtected } from "@/lib/admin";
import { apiHandler } from "@/lib/api";
import { ownClient, requireDeveloper } from "@/lib/developer";

/**
 * Gives one of the caller's apps a new secret, returned in this answer only.
 * The old secret stops working at once.
 */
export const POST = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  await ownClient(caller, clientId);
  assertNotProtected(clientId, "given a new secret");

  const secret = (await ClientService.newSecret(clientId))!;
  return NextResponse.json(
    { data: { clientId, secret } },
    { headers: { "Cache-Control": "no-store" } },
  );
});
