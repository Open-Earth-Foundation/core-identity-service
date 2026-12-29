import createHttpError from "http-errors";
import { redirect } from "next/navigation";
import SessionService from "@/backend/SessionService";
import { requireAdmin } from "@/lib/admin";

export type AdminViewer = { email: string; isAdmin: boolean };

/**
 * For admin pages: sends a signed-out visitor through sign-in and back here,
 * and tells an admin from someone signed in without admin rights.
 */
export async function adminPage(returnTo: string): Promise<AdminViewer> {
  const session = await SessionService.current();
  if (!session) redirect(`/login/?returnTo=${encodeURIComponent(returnTo)}`);
  try {
    const { email } = await requireAdmin();
    return { email, isAdmin: true };
  } catch (err) {
    if (createHttpError.isHttpError(err) && err.statusCode === 403) {
      return { email: session.email ?? "", isAdmin: false };
    }
    throw err;
  }
}
