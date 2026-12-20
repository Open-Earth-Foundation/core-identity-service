import { NextResponse } from "next/server";
import ClientService from "@/backend/oauth/ClientService";
import { assertSameOrigin, requireAdmin } from "@/lib/admin";
import { apiHandler } from "@/lib/api";
import { newClientRequest } from "@/lib/client-validation";
import { randomToken } from "@/lib/crypto";

/** Lists every registered client. Admin only. */
export const GET = apiHandler(async () => {
  await requireAdmin();
  return NextResponse.json({ data: await ClientService.list() });
});

/**
 * Registers a client. Admin only. The secret is stored as a hash; one made with
 * generateSecret is returned in this answer only.
 */
export const POST = apiHandler(async (req) => {
  assertSameOrigin(req);
  await requireAdmin();
  const { generateSecret, ...body } = newClientRequest.parse(await req.json());
  // Made here, returned once, stored only as a hash.
  const generated = generateSecret && !body.secret ? randomToken(32) : undefined;

  const client = await ClientService.create({ ...body, secret: body.secret ?? generated });
  return NextResponse.json(
    { data: generated ? { ...client, secret: generated } : client },
    {
      status: 201,
      headers: {
        Location: `${new URL(req.url).origin}/api/admin/clients/${client.clientId}/`,
        "Cache-Control": "no-store",
      },
    },
  );
});
