/**
 * Who is looking after an app on a page: an admin (any app, /admin/apps/) or
 * the developer who registered it (their own apps, /developers/apps/). The
 * shared app cards take one and call that side's API.
 */
export type AppScope = "admin" | "developer";

const SCOPES: Record<AppScope, { api: string; home: string }> = {
  admin: { api: "/api/admin/clients", home: "/admin/apps/" },
  developer: { api: "/api/developer/clients", home: "/developers/apps/" },
};

/** The API address of one app, or of the list when there is no id. */
export function clientsApi(
  scope: AppScope,
  clientId?: string,
  rest = "",
): string {
  const base = SCOPES[scope].api;
  return clientId
    ? `${base}/${encodeURIComponent(clientId)}/${rest ? `${rest}/` : ""}`
    : `${base}/`;
}

/** The list of apps on that side. */
export function appsHome(scope: AppScope): string {
  return SCOPES[scope].home;
}

/** One app's page on that side. */
export function appPage(scope: AppScope, clientId: string): string {
  return `${SCOPES[scope].home}${encodeURIComponent(clientId)}/`;
}
