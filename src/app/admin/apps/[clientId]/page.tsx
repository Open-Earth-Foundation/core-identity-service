import { Alert } from "@/components/gds";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DeveloperService from "@/backend/DeveloperService";
import ClientService from "@/backend/oauth/ClientService";
import { isProtectedClient } from "@/lib/admin";
import { pageIssuer } from "@/lib/page-issuer";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, {
  AdminHeader,
  BackToApps,
  NotAllowed,
} from "../../AdminFrame";
import AppForm from "@/components/apps/AppForm";
import { appName, formatDate } from "@/components/apps/AppMark";
import ConnectCard from "@/components/apps/ConnectCard";
import DeletePanel from "@/components/apps/DeletePanel";
import SecretPanel from "@/components/apps/SecretPanel";
import DeveloperPanel from "./DeveloperPanel";
import ProtectedPanel from "./ProtectedPanel";
import TestModePanel from "./TestModePanel";

type Params = { params: Promise<{ clientId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { clientId } = await params;
  return { title: `${clientId} · OpenEarth Identity admin` };
}

/** One app: what people see when they sign in to it, and how it connects. */
export default async function AppPage({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ created?: string }> }) {
  const { clientId } = await params;
  const viewer = await adminPage(
    `/admin/apps/${encodeURIComponent(clientId)}/`,
  );
  if (!viewer.isAdmin) return <NotAllowed email={viewer.email} />;
  const client = await ClientService.get(clientId);
  if (!client) notFound();
  const { created } = await searchParams;
  const name = appName(client.name);
  const isProtected = isProtectedClient(client.clientId);
  const approval = client.ownerUserId
    ? await DeveloperService.approval(client.ownerUserId)
    : null;
  const issuer = await pageIssuer();

  return (
    <AdminFrame email={viewer.email}>
      <AdminHeader
        title={name}
        context={<BackToApps />}
        description={`Registered ${formatDate(client.created)}. People who sign in to it see “Sign in to ${name}”.`}
      />
      {created ? (
        <Alert kind="good" title={`${name} is registered`} role="status">
          People can sign in to it now. Give the app its client ID and the
          details under “Connect the app”.
        </Alert>
      ) : null}
      <AppForm
        mode="edit"
        client={client}
        aside={
          <>
            <ConnectCard
              issuer={issuer}
              clientId={client.clientId}
              confidential={client.confidential}
              redirectUris={client.redirectUris}
            />
            {client.ownerUserId && approval ? (
              <DeveloperPanel
                sub={client.ownerUserId}
                email={client.ownerEmail}
                approved={approval.approved}
                approvedAt={approval.approvedAt}
              />
            ) : null}
            {client.ownerUserId && !isProtected ? (
              <TestModePanel
                clientId={client.clientId}
                testing={client.testing}
                ownerEmail={client.ownerEmail}
                publishRequestedAt={client.publishRequestedAt}
              />
            ) : null}
            {isProtected ? (
              <ProtectedPanel name={name} />
            ) : (
              <>
                <SecretPanel
                  clientId={client.clientId}
                  confidential={client.confidential}
                />
                <DeletePanel clientId={client.clientId} name={name} />
              </>
            )}
          </>
        }
      />
    </AdminFrame>
  );
}
