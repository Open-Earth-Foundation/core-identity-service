import { NextResponse } from "next/server";
import DeveloperService from "@/backend/DeveloperService";
import { apiHandler } from "@/lib/api";
import { requireDeveloper } from "@/lib/developer";

/** Who is calling, and whether they are an approved developer. */
export const GET = apiHandler(async (req) => {
  const caller = await requireDeveloper(req);
  const approval = await DeveloperService.approval(caller.userId);
  return NextResponse.json(
    {
      data: {
        sub: caller.userId,
        email: caller.email,
        name: caller.name,
        ...approval,
        isAdmin: caller.isAdmin,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
