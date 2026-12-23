import { redirect } from "next/navigation";
import DeveloperService from "@/backend/DeveloperService";
import SessionService from "@/backend/SessionService";
import type { FrameViewer } from "@/components/AccountFrame";
import { isAdminUser } from "@/lib/admin";
import { User } from "@/models/User";

export interface DeveloperViewer {
  userId: string;
  email: string;
  isAdmin: boolean;
  /** Apps can be registered only with a verified email. */
  verified: boolean;
  /** An approved developer lets everyone sign in to their apps themselves. */
  approved: boolean;
}

/**
 * For the developer pages (/developers/apps/): sends a signed-out visitor
 * through sign-in and back here.
 */
export async function developerPage(
  returnTo: string,
): Promise<DeveloperViewer> {
  const signIn = `/login/?returnTo=${encodeURIComponent(returnTo)}`;
  const session = await SessionService.current();
  if (!session) redirect(signIn);
  const user = await User.findByPk(session.userId);
  if (!user) redirect(signIn);
  const { approved } = await DeveloperService.approval(user.userId);
  return {
    userId: user.userId,
    email: user.email ?? "",
    isAdmin: isAdminUser(user),
    verified: Boolean(user.email && user.emailVerifiedAt),
    approved,
  };
}

/** For the public developer docs: who is signed in, or null. */
export async function docsViewer(): Promise<FrameViewer> {
  const session = await SessionService.current();
  if (!session) return null;
  const user = await User.findByPk(session.userId);
  if (!user) return null;
  return { email: user.email ?? "", isAdmin: isAdminUser(user) };
}
