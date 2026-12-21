import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import ClientService, {
  MAX_CLIENTS_PER_OWNER,
} from "@/backend/oauth/ClientService";
import { apiHandler } from "@/lib/api";
import { developerNewClientRequest } from "@/lib/client-validation";
import { randomToken } from "@/lib/crypto";
import { requireDeveloper } from "@/lib/developer";

/** The caller's own apps, oldest first. */
export const GET = apiHandler(async (req) => {
  const caller = await requireDeveloper(req);
  return NextResponse.json(
    { data: await ClientService.listOwnedBy(caller.userId) },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/**
 * Registers an app for the caller. It starts in testing (only they can sign
 * in), is never trusted (people are asked first), and gets a secret made here
 * and returned in this answer only.
 */
export const POST = apiHandler(async (req) => {
  const caller = await requireDeveloper(req);
  const body = developerNewClientRequest.parse(await req.json());
  if (
    (await ClientService.countOwnedBy(caller.userId)) >= MAX_CLIENTS_PER_OWNER
  ) {
    throw createHttpError.Conflict(
      `You have ${MAX_CLIENTS_PER_OWNER} apps, the most one developer can register. Delete one to register another.`,
    );
  }

  const secret = randomToken(32);
  const client = await ClientService.create({
    ...body,
    secret,
    firstParty: false,
    ownerUserId: caller.userId,
    testing: true,
  });
  return NextResponse.json(
    { data: { ...client, secret } },
    {
      status: 201,
      headers: {
        Location: `${new URL(req.url).origin}/api/developer/clients/${client.clientId}/`,
        "Cache-Control": "no-store",
      },
    },
  );
});
