"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
} from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/components/apps/api";
import { formatDate } from "@/components/apps/AppMark";
import { clientsApi } from "@/components/apps/scope";

/**
 * Who can sign in to one of your apps. In testing only you can. An approved
 * developer (or an admin) lets everyone in; anyone else asks an admin, and can
 * take the request back while it waits.
 */
export default function AccessPanel({
  clientId,
  testing,
  publishRequestedAt,
  canPublish,
}: {
  clientId: string;
  testing: boolean;
  publishRequestedAt: string | null;
  /** An approved developer or an admin. */
  canPublish: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE", action: string) {
    setBusy(true);
    setProblem(null);
    try {
      await apiRequest(method, clientsApi("developer", clientId, action));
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
          {!testing ? (
            <Badge kind="good">Everyone</Badge>
          ) : publishRequestedAt ? (
            <Badge kind="info">Waiting for an admin</Badge>
          ) : (
            <Badge kind="warning">Testing</Badge>
          )}
        </p>
        <p className="admin-muted">
          {!testing
            ? "Everyone with an OpenEarth Identity account can sign in. They are asked before the app gets their name and email."
            : publishRequestedAt
              ? `You asked on ${formatDate(publishRequestedAt)} for everyone to be let in. Until an OpenEarth Identity admin does, only you can sign in.`
              : canPublish
                ? "Only you can sign in. Anyone else is sent back to the app. Let everyone in when the app is ready."
                : "Only you can sign in. Anyone else is sent back to the app. When it is ready, ask an OpenEarth Identity admin to let everyone in."}
        </p>
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        {testing ? (
          canPublish ? (
            <Button disabled={busy} onClick={() => send("POST", "publish")}>
              Let everyone sign in
            </Button>
          ) : publishRequestedAt ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => send("DELETE", "publish-request")}
            >
              Take the request back
            </Button>
          ) : (
            <Button
              disabled={busy}
              onClick={() => send("POST", "publish-request")}
            >
              Ask to let everyone sign in
            </Button>
          )
        ) : (
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              render={<Button variant="secondary">Back to testing</Button>}
            />
            <Dialog.Popup
              title="Put the app back in testing?"
              description="Only you will be able to sign in. Everyone else loses access, as if they had removed the app: it can no longer renew their sign-in, and they are asked for permission again if it opens later."
              footer={
                <>
                  <Dialog.Close
                    render={<Button variant="secondary">Cancel</Button>}
                  />
                  <Button
                    disabled={busy}
                    onClick={() => send("POST", "unpublish")}
                  >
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
