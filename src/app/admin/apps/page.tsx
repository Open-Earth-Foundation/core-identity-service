import {
  Alert,
  AppShellEmpty,
  Badge,
  Button,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRoot,
  TableRow,
} from "@/components/gds";
import type { Metadata } from "next";
import Link from "next/link";
import ClientService from "@/backend/oauth/ClientService";
import { isProtectedClient } from "@/lib/admin";
import { adminPage } from "@/lib/admin-page";
import AdminFrame, { AdminHeader, NotAllowed } from "../AdminFrame";
import AppMark, {
  appDescription,
  appName,
  formatDate,
} from "@/components/apps/AppMark";
import { PlusIcon } from "@/components/apps/icons";

export const metadata: Metadata = { title: "Apps · OpenEarth Identity admin" };

/** Every app people sign in to with an OpenEarth Identity account. */
export default async function AppsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const viewer = await adminPage("/admin/apps/");
  if (!viewer.isAdmin) return <NotAllowed email={viewer.email} />;
  const { deleted } = await searchParams;
  const apps = await ClientService.list();
  const waiting = apps.filter((app) => app.testing && app.publishRequestedAt);

  return (
    <AdminFrame email={viewer.email}>
      <AdminHeader
        title="Apps"
        description="The apps people sign in to with their OpenEarth Identity account. Each one shows its own name and logo on the sign-in page."
        actions={
          <Button
            nativeButton={false}
            iconStart={<PlusIcon />}
            render={<Link href="/admin/apps/new/" />}
          >
            Register an app
          </Button>
        }
      />

      {deleted ? (
        <Alert kind="good" title={`${deleted} was deleted`} role="status">
          People can no longer sign in to it.
        </Alert>
      ) : null}

      {waiting.length > 0 ? (
        <Alert
          kind="info"
          title={
            waiting.length === 1
              ? "1 app is waiting for you to let everyone sign in"
              : `${waiting.length} apps are waiting for you to let everyone sign in`
          }
        >
          <ul className="admin-waiting">
            {waiting.map((app) => (
              <li key={app.clientId}>
                <Link
                  className="auth-link"
                  href={`/admin/apps/${encodeURIComponent(app.clientId)}/`}
                >
                  {appName(app.name)}
                </Link>{" "}
                <span className="admin-muted">
                  by {app.ownerEmail ?? "a developer"}, asked{" "}
                  {formatDate(app.publishRequestedAt!)}
                </span>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {apps.length === 0 ? (
        <AppShellEmpty title="No apps yet">
          <p>
            Register an app so people can sign in to it with their OpenEarth
            Identity account.
          </p>
        </AppShellEmpty>
      ) : (
        <div className="gds-table__scroll admin-table">
          <TableRoot>
            <caption className="admin-visually-hidden">
              {apps.length} registered {apps.length === 1 ? "app" : "apps"}
            </caption>
            <TableHead>
              <TableRow>
                <TableHeaderCell scope="col">App</TableHeaderCell>
                <TableHeaderCell scope="col">Client ID</TableHeaderCell>
                <TableHeaderCell scope="col">Kind</TableHeaderCell>
                <TableHeaderCell scope="col">Consent</TableHeaderCell>
                <TableHeaderCell scope="col">Returns to</TableHeaderCell>
                <TableHeaderCell scope="col">Registered</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {apps.map((app) => {
                const name = appName(app.name);
                const description = appDescription(app.description);
                const hosts = [
                  ...new Set(app.redirectUris.map((uri) => new URL(uri).host)),
                ];
                return (
                  <TableRow key={app.clientId}>
                    <TableCell>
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
                            {app.testing && app.publishRequestedAt ? (
                              <Badge kind="info">Waiting for you</Badge>
                            ) : app.testing ? (
                              <Badge kind="warning">Testing</Badge>
                            ) : null}
                          </div>
                          {description ? (
                            <p className="admin-app__desc">{description}</p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <code className="admin-code admin-code--id">
                        {app.clientId}
                      </code>
                    </TableCell>
                    <TableCell>
                      {app.confidential ? (
                        <Badge kind="neutral">Server · secret</Badge>
                      ) : (
                        <Badge kind="info">Browser · PKCE</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {app.firstParty ? (
                        <Badge kind="good">Trusted</Badge>
                      ) : (
                        <Badge kind="neutral">Asks first</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="admin-muted">
                        {hosts[0]}
                        {hosts.length > 1 ? ` +${hosts.length - 1}` : ""}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="admin-registered">
                        <span>{formatDate(app.created)}</span>
                        <span className="admin-muted">
                          {app.ownerUserId
                            ? `by ${app.ownerEmail ?? "a developer"}`
                            : "by the Tech Team"}
                        </span>
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableRoot>
        </div>
      )}
    </AdminFrame>
  );
}
