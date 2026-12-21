import { Alert, AppShell, Badge, Table } from "@oef/gds-react";
import type { Metadata } from "next";
import Link from "next/link";
import ClientService from "@/backend/oauth/ClientService";
import { isProtectedClient } from "@/lib/admin";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, { NotAllowed } from "../AdminFrame";
import { PlusIcon } from "../icons";
import AppMark, { appDescription, appName, formatDate } from "./AppMark";

export const metadata: Metadata = { title: "Apps · OpenEarth Identity admin" };

/** Every app people sign in to with an OpenEarth account. */
export default async function AppsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const viewer = await adminPage("/admin/apps/");
  if (!viewer.isAdmin) return <NotAllowed email={viewer.email} />;
  const { deleted } = await searchParams;
  const apps = await ClientService.list();

  return (
    <AdminFrame email={viewer.email} section="apps">
      <AppShell.PageHeader
        title="Apps"
        subtitle="The apps people sign in to with their OpenEarth account. Each one shows its own name and logo on the sign-in page."
        actions={
          <Link
            className="gds-button admin-link-button"
            href="/admin/apps/new/"
          >
            <span className="gds-button__icon">
              <PlusIcon />
            </span>
            <span className="gds-button__label">Register an app</span>
          </Link>
        }
      />

      {deleted ? (
        <Alert kind="good" title={`${deleted} was deleted`} role="status">
          People can no longer sign in to it.
        </Alert>
      ) : null}

      {apps.length === 0 ? (
        <AppShell.Empty title="No apps yet">
          <p>
            Register an app so people can sign in to it with their OpenEarth
            account.
          </p>
        </AppShell.Empty>
      ) : (
        <div className="gds-table__scroll admin-table">
          <Table.Root>
            <caption className="admin-visually-hidden">
              {apps.length} registered {apps.length === 1 ? "app" : "apps"}
            </caption>
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell scope="col">App</Table.HeaderCell>
                <Table.HeaderCell scope="col">Client ID</Table.HeaderCell>
                <Table.HeaderCell scope="col">Kind</Table.HeaderCell>
                <Table.HeaderCell scope="col">Consent</Table.HeaderCell>
                <Table.HeaderCell scope="col">Returns to</Table.HeaderCell>
                <Table.HeaderCell scope="col">Registered</Table.HeaderCell>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {apps.map((app) => {
                const name = appName(app.name);
                const description = appDescription(app.description);
                const hosts = [
                  ...new Set(app.redirectUris.map((uri) => new URL(uri).host)),
                ];
                return (
                  <Table.Row key={app.clientId}>
                    <Table.Cell>
                      <div className="admin-app">
                        <AppMark name={name} logoUri={app.logoUri} />
                        <div>
                          <div className="admin-app__title">
                            <Link
                              className="admin-app__name"
                              href={`/admin/apps/${app.clientId}/`}
                            >
                              {name}
                            </Link>
                            {isProtectedClient(app.clientId) ? (
                              <Badge kind="info">Protected</Badge>
                            ) : null}
                            {app.testing ? (
                              <Badge kind="warning">Testing</Badge>
                            ) : null}
                          </div>
                          {description ? (
                            <p className="admin-app__desc">{description}</p>
                          ) : null}
                        </div>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <code className="admin-code">{app.clientId}</code>
                    </Table.Cell>
                    <Table.Cell>
                      {app.confidential ? (
                        <Badge kind="neutral">Server · secret</Badge>
                      ) : (
                        <Badge kind="info">Browser · PKCE</Badge>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      {app.firstParty ? (
                        <Badge kind="good">Trusted</Badge>
                      ) : (
                        <Badge kind="neutral">Asks first</Badge>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      <span className="admin-muted">
                        {hosts[0]}
                        {hosts.length > 1 ? ` +${hosts.length - 1}` : ""}
                      </span>
                    </Table.Cell>
                    <Table.Cell>
                      <span className="admin-registered">
                        <span>{formatDate(app.created)}</span>
                        <span className="admin-muted">
                          {app.ownerUserId
                            ? `by ${app.ownerEmail ?? "a developer"}`
                            : "by the Tech Team"}
                        </span>
                      </span>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </div>
      )}
    </AdminFrame>
  );
}
