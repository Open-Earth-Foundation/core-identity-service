import type { Metadata } from "next";
import AccountFrame from "@/components/AccountFrame";
import AppForm from "@/components/apps/AppForm";
import { developerPage } from "@/lib/developer-page";
import { AdminHeader, BackToApps } from "../../../admin/AdminFrame";
import { Alert } from "@/components/gds";

export const metadata: Metadata = {
  title: "Register an app · OpenEarth Identity for developers",
};

export default async function NewDeveloperAppPage() {
  const viewer = await developerPage("/developers/apps/new/");

  return (
    <AccountFrame viewer={viewer} section="apps">
      <AdminHeader
        title="Register an app"
        context={<BackToApps href="/developers/apps/" label="Your apps" />}
        description="Give the app a name, a logo and the addresses it may send people back to. You get its client ID and a secret."
      />
      {viewer.verified ? (
        <AppForm scope="developer" mode="new" />
      ) : (
        <Alert kind="warning" title="Verify your email address first">
          Apps can only be registered with a verified email. Open the link in
          the email OpenEarth Identity sent when you created your account.
        </Alert>
      )}
    </AccountFrame>
  );
}
