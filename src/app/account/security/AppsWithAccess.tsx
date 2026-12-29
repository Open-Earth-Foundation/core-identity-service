"use client";

import { Alert, Button, Dialog } from "@open-earth-foundation/gds-react";
import { useEffect, useState } from "react";
import AppMark, { appName, formatDate } from "@/components/apps/AppMark";
import { shortScopeList } from "@/lib/scopes";

type Grant = {
  clientId: string;
  name: Record<string, string>;
  logoUri: string | null;
  firstParty: boolean;
  /** What the person allowed it. */
  scopes: string[];
  lastUsed: string | null;
  created: string;
};

/**
 * The apps the person let in, as on Google's "Third-party apps with account
 * access": each one with when they let it in and last used it, and a way to
 * take it back. Removing an app signs them out of it.
 */
export default function AppsWithAccess() {
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Grant | null>(null);
  const [busy, setBusy] = useState(false);

  // Bumped after a removal, to read the list again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/account/grants/", {
      credentials: "include",
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setGrants(((await res.json()) as { data: Grant[] }).data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setProblem(
          "Your apps couldn't be loaded. Reload the page to try again.",
        );
      });
    return () => abort.abort();
  }, [version]);

  async function remove(grant: Grant) {
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(
        `/api/account/grants/${encodeURIComponent(grant.clientId)}/`,
        { method: "DELETE", credentials: "include" },
      );
      if (!res.ok && res.status !== 404) throw new Error();
      setRemoved(appName(grant.name));
      setConfirming(null);
      setVersion((v) => v + 1);
    } catch {
      setProblem(`${appName(grant.name)} wasn't removed. Try again.`);
      setConfirming(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-section" aria-labelledby="apps-title">
      <h2 id="apps-title" className="auth-section-title">
        <span id="apps">Apps with access</span>
      </h2>
      <p className="auth-section-lead">
        The apps you sign in to with this account. Removing one signs you out of
        it and takes back your name and email; it asks again next time.
      </p>
      {removed ? (
        <Alert
          kind="good"
          title={`${removed} was removed`}
          className="auth-alert"
          role="status"
        />
      ) : null}
      {problem ? (
        <Alert kind="critical" title={problem} className="auth-alert" />
      ) : null}
      {grants === null && !problem ? (
        <p className="auth-section-lead" role="status">
          Loading your apps…
        </p>
      ) : null}
      {grants?.length === 0 ? (
        <p className="auth-section-lead">
          No apps yet. They appear here once you sign in to them.
        </p>
      ) : null}
      {grants && grants.length > 0 ? (
        <ul className="account-apps">
          {grants.map((grant) => {
            const name = appName(grant.name);
            return (
              <li key={grant.clientId} className="account-apps__item">
                <AppMark name={name} logoUri={grant.logoUri} />
                <div className="account-apps__text">
                  <span className="account-apps__name">{name}</span>
                  {grant.scopes.length > 0 ? (
                    <span className="account-apps__meta">
                      Can {shortScopeList(grant.scopes)}
                    </span>
                  ) : null}
                  <span className="account-apps__meta">
                    Since {formatDate(grant.created)}
                    {grant.lastUsed
                      ? ` · last used ${formatDate(grant.lastUsed)}`
                      : ""}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Remove ${name}`}
                  onClick={() => setConfirming(grant)}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Dialog.Root
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <Dialog.Popup
          title={
            confirming ? `Remove ${appName(confirming.name)}?` : "Remove app?"
          }
          description={
            confirming?.firstParty
              ? "You'll be signed out of it. It's run by OpenEarth, so you go straight back in next time you sign in to it."
              : "You'll be signed out of it, and it loses your name and email. It asks you again next time you sign in to it."
          }
          footer={
            <>
              <Dialog.Close
                render={<Button variant="secondary">Cancel</Button>}
              />
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => confirming && remove(confirming)}
              >
                Remove
              </Button>
            </>
          }
        />
      </Dialog.Root>
    </section>
  );
}
