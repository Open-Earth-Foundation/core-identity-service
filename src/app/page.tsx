import { redirect } from "next/navigation";
import SessionService from "@/backend/SessionService";

/**
 * No home page of its own, like Google's accounts page: signed-in users go to
 * their account, everyone else straight to sign in.
 */
export default async function HomePage() {
  const session = await SessionService.current();
  redirect(session ? "/account/security/" : "/login/");
}
