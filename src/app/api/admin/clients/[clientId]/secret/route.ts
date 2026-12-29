import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import {
  assertNotProtected,
  assertSameOrigin,
  requireAdmin,
} from "@/lib/admin";
import { apiHandler } from "@/lib/api";

/**
 * Gives a client a new secret and returns it in this answer only. The old
 * secret stops working at once. Admin only, and never a protected client.
 */
export const POST = apiHandler(async (req, ctx) => {
  assertSameOrigin(req);
  await requireAdmin(req);
  const { clientId } = await ctx.params;
  assertNotProtected(clientId, "given a new secret");

  const secret = await ClientService.newSecret(clientId);
  if (!secret) throw createHttpError.NotFound("No client with that id");
  return NextResponse.json(
    { data: { clientId, secret } },
    { headers: { "Cache-Control": "no-store" } },
  );
});
