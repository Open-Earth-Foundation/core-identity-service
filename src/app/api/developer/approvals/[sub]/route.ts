import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import { z } from "zod";
import DeveloperService from "@/backend/DeveloperService";
import { apiHandler } from "@/lib/api";
import { assertDeveloperAdmin, requireDeveloper } from "@/lib/developer";
import { User } from "@/models/User";

const subParam = z.string().uuid();

/**
 * Approves a developer: from now on they can let everyone sign in to their own
 * apps without an admin. Admin only.
 */
export const PUT = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  assertDeveloperAdmin(caller);
  const sub = subParam.parse((await ctx.params).sub);
  if (!(await User.findByPk(sub))) {
    throw createHttpError.NotFound("No user with that id");
  }

  const approval = await DeveloperService.approve(sub, caller.email);
  return NextResponse.json({ data: { sub, ...approval } });
});

/** Takes an approval back. Their apps stay as they are. Admin only. */
export const DELETE = apiHandler(async (req, ctx) => {
  const caller = await requireDeveloper(req);
  assertDeveloperAdmin(caller);
  const sub = subParam.parse((await ctx.params).sub);

  await DeveloperService.revoke(sub);
  return new NextResponse(null, { status: 204 });
});
