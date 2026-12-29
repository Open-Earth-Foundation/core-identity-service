import { redirect } from "next/navigation";

/** The admin starts at its only section for now. */
export default function AdminHome() {
  redirect("/admin/apps/");
}
