import createHttpError from "http-errors";
import { NextResponse } from "next/server";
import { z } from "zod";
import DeveloperService from "@/backend/DeveloperService";
import { assertSameOrigin, requireAdmin } from "@/lib/admin";
import { apiHandler } from "@/lib/api";
import { User } from "@/models/User";

const subParam = z.string().uuid();

/**
 * Approves a developer, from the admin pages: they can then let everyone sign
 * in to their own apps without an admin. Admin only.
 */
export const PUT = apiHandler(async (req, ctx) => {
  assertSameOrigin(req);
  const admin = await requireAdmin();
  const sub = subParam.parse((await ctx.params).sub);
  if (!(await User.findByPk(sub))) {
    throw createHttpError.NotFound("No user with that id");
  }

  const approval = await DeveloperService.approve(sub, admin.email);
  return NextResponse.json({ data: { sub, ...approval } });
});

/** Takes an approval back. Their apps stay as they are. Admin only. */
export const DELETE = apiHandler(async (req, ctx) => {
  assertSameOrigin(req);
  await requireAdmin();
  const sub = subParam.parse((await ctx.params).sub);

  await DeveloperService.revoke(sub);
  return new NextResponse(null, { status: 204 });
});
