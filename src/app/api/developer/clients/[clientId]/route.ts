import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import { assertNotProtected } from "@/lib/admin";
import { apiHandler } from "@/lib/api";
import { developerUpdateClientRequest } from "@/lib/client-validation";
import { ownClient, requireDeveloper } from "@/lib/developer";

/** One of the caller's own apps. */
export const GET = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  return NextResponse.json(
    { data: await ownClient(caller, clientId) },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** Changes the text, logo or redirect URIs of one of the caller's apps. */
export const PATCH = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  await ownClient(caller, clientId);
  const body = developerUpdateClientRequest.parse(await req.json());

  const client = await ClientService.update(clientId, body);
  return NextResponse.json({ data: client });
});

/** Deletes one of the caller's apps, with its grants and tokens. */
export const DELETE = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  const { clientId } = await ctx.params;
  await ownClient(caller, clientId);
  assertNotProtected(clientId, "deleted");

  await ClientService.delete(clientId);
  return new NextResponse(null, { status: 204 });
});
