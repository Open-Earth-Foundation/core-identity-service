import { Alert, AppShell } from "@oef/gds-react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import DeveloperService from "@/backend/DeveloperService";
import ClientService from "@/backend/oauth/ClientService";
import { isProtectedClient } from "@/lib/admin";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, { NotAllowed } from "../../AdminFrame";
import AppForm from "../AppForm";
import { appName, formatDate } from "../AppMark";
import ConnectCard from "./ConnectCard";
import DeletePanel from "./DeletePanel";
import DeveloperPanel from "./DeveloperPanel";
import ProtectedPanel from "./ProtectedPanel";
import SecretPanel from "./SecretPanel";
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
  // As /.well-known/openid-configuration works it out, without a Request here.
  const host = (await headers()).get("host");
  const issuer = (
    process.env.OAUTH_ISSUER ||
    process.env.PUBLIC_ORIGIN ||
    `http://${host ?? "localhost:3000"}`
  ).replace(/\/+$/, "");

  return (
    <AdminFrame email={viewer.email} section="apps">
      <AppShell.Breadcrumb
        items={[
          <Link key="apps" href="/admin/apps/">
            Apps
          </Link>,
          name,
        ]}
      />
      <AppShell.PageHeader
        title={name}
        subtitle={`Registered ${formatDate(client.created)}. People who sign in to it see “Sign in to ${name}”.`}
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
