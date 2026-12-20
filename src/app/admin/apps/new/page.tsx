import { AppShell } from "@oef/gds-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, { NotAllowed } from "../../AdminFrame";
import AppForm from "../AppForm";

export const metadata: Metadata = {
  title: "Register an app · OpenEarth Identity admin",
};

export default async function NewAppPage() {
  const viewer = await adminPage("/admin/apps/new/");
  if (!viewer.isAdmin) return <NotAllowed email={viewer.email} />;

  return (
    <AdminFrame email={viewer.email} section="apps">
      <AppShell.Breadcrumb
        items={[
          <Link key="apps" href="/admin/apps/">
            Apps
          </Link>,
          "Register an app",
        ]}
      />
      <AppShell.PageHeader
        title="Register an app"
        subtitle="Give the app a name, a logo and the addresses it may send people back to. You get its client ID, and a secret if it runs on a server."
      />
      <AppForm mode="new" />
    </AdminFrame>
  );
}
