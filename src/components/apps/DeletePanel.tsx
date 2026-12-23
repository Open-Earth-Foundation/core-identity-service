"use client";

import { Alert, Button, Card, Dialog } from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "./api";
import { type AppScope, appsHome, clientsApi } from "./scope";

/** Deletes the app, after asking. */
export default function DeletePanel({
  scope = "admin",
  clientId,
  name,
}: {
  scope?: AppScope;
  clientId: string;
  name: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setProblem(null);
    try {
      await apiRequest("DELETE", clientsApi(scope, clientId));
      router.push(`${appsHome(scope)}?deleted=${encodeURIComponent(name)}`);
      router.refresh();
    } catch (err) {
      setOpen(false);
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <Card title="Delete the app" className="admin-danger">
      <div className="admin-stack">
        <p className="admin-muted">
          Nobody can sign in to it any more, and the permissions people gave it
          are deleted with its sign-in tokens.
        </p>
        {problem ? (
          <Alert kind="critical" title="The app wasn't deleted" role="alert">
            {problem}
          </Alert>
        ) : null}
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger
            render={<Button variant="destructive">Delete the app</Button>}
          />
          <Dialog.Popup
            title={`Delete ${name}?`}
            description="Nobody can sign in to it again, and its tokens can't be renewed. This can't be undone."
            footer={
              <>
                <Dialog.Close
                  render={<Button variant="secondary">Cancel</Button>}
                />
                <Button variant="destructive" onClick={remove} disabled={busy}>
                  {busy ? "Deleting…" : `Delete ${name}`}
                </Button>
              </>
            }
          />
        </Dialog.Root>
      </div>
    </Card>
  );
}
