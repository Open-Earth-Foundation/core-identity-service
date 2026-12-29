import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api";
import { requireDeveloper } from "@/lib/developer";

/** Who is calling, and whether they review apps (an OpenEarth Identity admin). */
export const GET = apiHandler(async (req) => {
  const caller = await requireDeveloper(req);
  return NextResponse.json(
    {
      data: {
        sub: caller.userId,
        email: caller.email,
        name: caller.name,
        isAdmin: caller.isAdmin,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
