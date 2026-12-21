import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import {
  assertNotProtected,
  assertSameOrigin,
  requireAdmin,
} from "@/lib/admin";
import { apiHandler } from "@/lib/api";
import { updateClientRequest } from "@/lib/client-validation";

/** One client. Admin only. */
export const GET = apiHandler(async (_req, ctx) => {
  await requireAdmin();
  const { clientId } = await ctx.params;

  const client = await ClientService.get(clientId);
  if (!client) throw createHttpError.NotFound("No client with that id");
  return NextResponse.json({ data: client });
});

/** Changes a client's text, logo, redirect URIs or consent setting. Admin only. */
export const PATCH = apiHandler(async (req, ctx) => {
  assertSameOrigin(req);
  await requireAdmin();
  const { clientId } = await ctx.params;
  const body = updateClientRequest.parse(await req.json());

  const client = await ClientService.update(clientId, body);
  if (!client) throw createHttpError.NotFound("No client with that id");
  return NextResponse.json({ data: client });
});

/**
 * Deletes a client with its grants, codes and refresh tokens. Admin only, and
 * never a protected client.
 */
export const DELETE = apiHandler(async (req, ctx) => {
  assertSameOrigin(req);
  await requireAdmin();
  const { clientId } = await ctx.params;
  assertNotProtected(clientId, "deleted");

  if (!(await ClientService.delete(clientId))) {
    throw createHttpError.NotFound("No client with that id");
  }
  return new NextResponse(null, { status: 204 });
});
