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
import AccountFrame from "@/components/AccountFrame";
import AppMark, {
  appDescription,
  appName,
  formatDate,
} from "@/components/apps/AppMark";
import { PlusIcon } from "@/components/apps/icons";
import { developerPage } from "@/lib/developer-page";
import { AdminHeader } from "../../admin/AdminFrame";

export const metadata: Metadata = {
  title: "Your apps · OpenEarth Identity for developers",
};

/** The apps you registered, from here or from a developer portal. */
export default async function YourAppsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const viewer = await developerPage("/developers/apps/");
  const { deleted } = await searchParams;
  const apps = await ClientService.listOwnedBy(viewer.userId);

  return (
    <AccountFrame viewer={viewer} section="apps">
      <AdminHeader
        title="Your apps"
        description={
          <>
            The apps you registered to sign people in with OpenEarth Identity. A
            new app is in testing: only you can sign in until it opens to
            everyone. Apps you registered from Digital Service are here too.{" "}
            <Link className="auth-link" href="/developers/#quick-start">
              How to connect an app
            </Link>
          </>
        }
        actions={
          viewer.verified ? (
            <Button
              nativeButton={false}
              iconStart={<PlusIcon />}
              render={<Link href="/developers/apps/new/" />}
            >
              Register an app
            </Button>
          ) : null
        }
      />

      {!viewer.verified ? (
        <Alert kind="warning" title="Verify your email address first">
          Apps can only be registered with a verified email. Open the link in
          the email OpenEarth Identity sent when you created your account.
        </Alert>
      ) : null}

      {deleted ? (
        <Alert kind="good" title={`${deleted} was deleted`} role="status">
          People can no longer sign in to it.
        </Alert>
      ) : null}

      <p className="admin-muted">
        {viewer.isAdmin
          ? "You're an OpenEarth Identity admin: you let everyone sign in to your apps yourself."
          : viewer.approved
            ? "You're an approved developer: you let everyone sign in to your apps yourself."
            : "When an app is ready, ask from its page for everyone to be let in. An OpenEarth Identity admin answers."}
      </p>

      {apps.length === 0 ? (
        <AppShellEmpty title="No apps yet">
          <p>
            Register an app to get its client ID and secret, then connect it
            with the <Link href="/developers/#quick-start">quick start</Link>.
          </p>
        </AppShellEmpty>
      ) : (
        <div className="gds-table__scroll admin-table">
          <TableRoot>
            <caption className="admin-visually-hidden">
              Your {apps.length} {apps.length === 1 ? "app" : "apps"}
            </caption>
            <TableHead>
              <TableRow>
                <TableHeaderCell scope="col">App</TableHeaderCell>
                <TableHeaderCell scope="col">Client ID</TableHeaderCell>
                <TableHeaderCell scope="col">Who can sign in</TableHeaderCell>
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
                              href={`/developers/apps/${encodeURIComponent(app.clientId)}/`}
                            >
                              {name}
                            </Link>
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
                      {!app.testing ? (
                        <Badge kind="good">Everyone</Badge>
                      ) : app.publishRequestedAt ? (
                        <Badge kind="info">Waiting for an admin</Badge>
                      ) : (
                        <Badge kind="warning">Testing</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="admin-muted">
                        {hosts[0]}
                        {hosts.length > 1 ? ` +${hosts.length - 1}` : ""}
                      </span>
                    </TableCell>
                    <TableCell>{formatDate(app.created)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableRoot>
        </div>
      )}
    </AccountFrame>
  );
}
