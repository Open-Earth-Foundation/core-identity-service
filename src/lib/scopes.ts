/** What each scope lets an app do, in words a person can judge. */
export const SCOPE_TEXT: Record<string, string> = {
  openid: "Know who you are: your account id, name and email address",
  read: "View your data",
  write: "Make changes to your data on your behalf",
};

/** The same, short, for a list of apps: "Can know who you are, view your data". */
export const SCOPE_SHORT: Record<string, string> = {
  openid: "know who you are",
  read: "view your data",
  write: "change your data",
};

/** "know who you are, view your data" for a list of scopes. */
export function shortScopeList(scopes: string[]): string {
  return scopes.map((scope) => SCOPE_SHORT[scope] ?? scope).join(", ");
}
