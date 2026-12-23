"use client";

import { Alert, Badge, Button, Card, Dialog } from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/components/apps/api";
import { formatDate } from "@/components/apps/AppMark";
import { clientsApi } from "@/components/apps/scope";

/**
 * Test mode: in testing only the app's developer can sign in. An admin opens
 * it to everyone, or puts it back. A developer who isn't approved asks for it
 * from their app's page; the admin then opens it or declines.
 */
export default function TestModePanel({
  clientId,
  testing,
  ownerEmail,
  publishRequestedAt,
}: {
  clientId: string;
  testing: boolean;
  ownerEmail: string | null;
  publishRequestedAt: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const developer = ownerEmail ?? "its developer";

  const asked = testing && publishRequestedAt;

  async function decline() {
    setBusy(true);
    setProblem(null);
    try {
      await apiRequest(
        "DELETE",
        clientsApi("developer", clientId, "publish-request"),
      );
      router.refresh();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function setTesting(value: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      await apiRequest("PATCH", clientsApi("admin", clientId), {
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
          {asked ? (
            <Badge kind="info">Waiting for an admin</Badge>
          ) : testing ? (
            <Badge kind="warning">Testing</Badge>
          ) : (
            <Badge kind="good">Everyone</Badge>
          )}
        </p>
        <p className="admin-muted">
          {asked
            ? `${ownerEmail ?? "Its developer"} asked on ${formatDate(publishRequestedAt)} for everyone to be let in. Until then only they can sign in.`
            : testing
              ? `Only ${developer} can sign in to it. Anyone else is sent back to the app.`
              : "Everyone can sign in. People are asked first, unless the app is trusted."}
        </p>
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        {testing ? (
          <div className="admin-form-actions">
            <Button disabled={busy} onClick={() => setTesting(false)}>
              Let everyone sign in
            </Button>
            {asked ? (
              <Button variant="secondary" disabled={busy} onClick={decline}>
                Decline the request
              </Button>
            ) : null}
          </div>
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
