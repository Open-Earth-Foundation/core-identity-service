"use client";

import { Alert, Button, Card, Dialog } from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "./api";
import { type AppScope, clientsApi } from "./scope";
import SecretOnce from "./SecretOnce";

/** Makes a new secret when the old one is lost or may have leaked. */
export default function SecretPanel({
  scope = "admin",
  clientId,
  confidential,
}: {
  scope?: AppScope;
  clientId: string;
  confidential: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (secret) {
    return (
      <SecretOnce
        clientId={clientId}
        secret={secret}
        doneLabel="I've stored it"
        onDone={() => {
          setSecret(null);
          router.refresh();
        }}
      />
    );
  }

  async function makeSecret() {
    setBusy(true);
    setProblem(null);
    try {
      const data = await apiRequest<{ secret: string }>(
        "POST",
        clientsApi(scope, clientId, "secret"),
      );
      setOpen(false);
      setSecret(data.secret);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Client secret">
      <div className="admin-stack">
        <p className="admin-muted">
          {confidential
            ? "The app proves who it is with a secret when it swaps a sign-in code for tokens. Make a new one if it was lost or may have leaked."
            : "This app has no secret: it proves who it is with PKCE, which suits apps that run in a browser or on a phone."}
        </p>
        {problem ? (
          <Alert kind="critical" title="No new secret" role="alert">
            {problem}
          </Alert>
        ) : null}
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger
            render={
              <Button variant="secondary">
                {confidential ? "Make a new secret" : "Give it a secret"}
              </Button>
            }
          />
          <Dialog.Popup
            title={
              confidential ? "Make a new secret?" : "Give this app a secret?"
            }
            description={
              confidential
                ? "The current secret stops working at once. Put the new one in the app straight away, or its sign-ins fail."
                : "From then on the app must send the secret with every token request. Only do this for an app that runs on a server."
            }
            footer={
              <>
                <Dialog.Close
                  render={<Button variant="secondary">Cancel</Button>}
                />
                <Button onClick={makeSecret} disabled={busy}>
                  {busy ? "Making it…" : "Make a new secret"}
                </Button>
              </>
            }
          />
        </Dialog.Root>
      </div>
    </Card>
  );
}
