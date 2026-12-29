import { Alert } from "@/components/gds";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ClientService from "@/backend/oauth/ClientService";
import AccountFrame from "@/components/AccountFrame";
import AppForm from "@/components/apps/AppForm";
import { appName, formatDate } from "@/components/apps/AppMark";
import ConnectCard from "@/components/apps/ConnectCard";
import DeletePanel from "@/components/apps/DeletePanel";
import ReviewHistory from "@/components/apps/ReviewHistory";
import SecretPanel from "@/components/apps/SecretPanel";
import { isProtectedClient } from "@/lib/admin";
import { pageIssuer } from "@/lib/page-issuer";
import { developerPage } from "@/lib/developer-page";
import { AdminHeader, BackToApps } from "../../../admin/AdminFrame";
import ProtectedPanel from "../../../admin/apps/[clientId]/ProtectedPanel";
import AccessPanel from "./AccessPanel";

type Params = { params: Promise<{ clientId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { clientId } = await params;
  return { title: `${clientId} · OpenEarth Identity for developers` };
}

/** One of your apps: what people see when they sign in, and how it connects. */
export default async function DeveloperAppPage({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ created?: string }> }) {
  const { clientId } = await params;
  const viewer = await developerPage(
    `/developers/apps/${encodeURIComponent(clientId)}/`,
  );
  const client = await ClientService.get(clientId);
  // Someone else's app answers like an unknown one.
  if (!client || client.ownerUserId !== viewer.userId) notFound();
  const { created } = await searchParams;
  const name = appName(client.name);
  const isProtected = isProtectedClient(client.clientId);
  const issuer = await pageIssuer();

  return (
    <AccountFrame viewer={viewer} section="apps">
      <AdminHeader
        title={name}
        context={<BackToApps href="/developers/apps/" label="Your apps" />}
        description={`Registered ${formatDate(client.created)}. People who sign in to it see “Sign in to ${name}”.`}
      />
      {created ? (
        <Alert kind="good" title={`${name} is registered`} role="status">
          It is in testing, so only you can sign in. Give the app its client ID
          and the details under “Connect the app”, then follow the quick start.
        </Alert>
      ) : null}
      <AppForm
        scope="developer"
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
            {isProtected ? null : (
              <AccessPanel
                clientId={client.clientId}
                testing={client.testing}
                publishRequestedAt={client.publishRequestedAt}
                latestReview={client.reviews[0] ?? null}
                reviewer={viewer.isAdmin}
              />
            )}
            {isProtected ? null : (
              <ReviewHistory reviews={client.reviews} testing={client.testing} />
            )}
            {isProtected ? (
              <ProtectedPanel name={name} />
            ) : (
              <>
                <SecretPanel
                  scope="developer"
                  clientId={client.clientId}
                  confidential={client.confidential}
                />
                <DeletePanel
                  scope="developer"
                  clientId={client.clientId}
                  name={name}
                />
              </>
            )}
          </>
        }
      />
    </AccountFrame>
  );
}
