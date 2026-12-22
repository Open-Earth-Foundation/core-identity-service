"use client";

import { Alert, Badge, Button, Card, Dialog } from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminRequest } from "../../admin-api";

/**
 * Test mode: in testing only the app's developer can sign in. An admin opens
 * it to everyone, or puts it back.
 */
export default function TestModePanel({
  clientId,
  testing,
  ownerEmail,
}: {
  clientId: string;
  testing: boolean;
  ownerEmail: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const developer = ownerEmail ?? "its developer";

  async function setTesting(value: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      await adminRequest("PATCH", `/api/admin/clients/${clientId}/`, {
        testing: value,
      });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setOpen(false);
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Who can sign in">
      <div className="admin-stack">
        <p className="admin-developer">
          {testing ? (
            <Badge kind="warning">Testing</Badge>
          ) : (
            <Badge kind="good">Everyone</Badge>
          )}
        </p>
        <p className="admin-muted">
          {testing
            ? `Only ${developer} can sign in to it. Anyone else is sent back to the app.`
            : "Everyone can sign in. People are asked first, unless the app is trusted."}
        </p>
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        {testing ? (
          <Button disabled={busy} onClick={() => setTesting(false)}>
            Let everyone sign in
          </Button>
        ) : (
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              render={<Button variant="secondary">Back to testing</Button>}
            />
            <Dialog.Popup
              title="Put the app back in testing?"
              description={`Only ${developer} will be able to sign in. Everyone else loses access, as if they had removed the app: it can no longer renew their sign-in, and they are asked for permission again if it opens later.`}
              footer={
                <>
                  <Dialog.Close
                    render={<Button variant="secondary">Cancel</Button>}
                  />
                  <Button disabled={busy} onClick={() => setTesting(true)}>
                    Back to testing
                  </Button>
                </>
              }
            />
          </Dialog.Root>
        )}
      </div>
    </Card>
  );
}
