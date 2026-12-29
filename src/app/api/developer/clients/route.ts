import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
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
 * and returned in this answer only. A developer may have up to
 * MAX_CLIENTS_PER_OWNER apps; past that the answer is a 409.
 */
export const POST = apiHandler(async (req) => {
  const caller = await requireDeveloper(req);
  const body = developerNewClientRequest.parse(await req.json());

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
