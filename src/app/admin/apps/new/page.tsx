import type { Metadata } from "next";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, {
  AdminHeader,
  BackToApps,
  NotAllowed,
} from "../../AdminFrame";
import AppForm from "@/components/apps/AppForm";

export const metadata: Metadata = {
  title: "Register an app · OpenEarth Identity admin",
};

export default async function NewAppPage() {
  const viewer = await adminPage("/admin/apps/new/");
  if (!viewer.isAdmin) return <NotAllowed email={viewer.email} />;

  return (
    <AdminFrame email={viewer.email}>
      <AdminHeader
        title="Register an app"
        context={<BackToApps />}
        description="Give the app a name, a logo and the addresses it may send people back to. You get its client ID, and a secret if it runs on a server."
      />
      <AppForm mode="new" />
    </AdminFrame>
  );
}
