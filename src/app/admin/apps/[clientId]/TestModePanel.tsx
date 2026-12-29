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
import TextArea from "@/components/apps/TextArea";

type Asking = "decline" | "testing" | null;

/**
 * Who can sign in, and the app's review. In testing only the app's developer
 * can sign in. An admin opens it to everyone once they have reviewed it, which
 * is recorded with their name; declines its developer's request, saying why;
 * or puts it back in testing.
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
  const [asking, setAsking] = useState<Asking>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const developer = ownerEmail ?? "its developer";

  const asked = testing && publishRequestedAt;

  async function run(change: () => Promise<unknown>) {
    setBusy(true);
    setProblem(null);
    try {
      await change();
      setAsking(null);
      setReason("");
      router.refresh();
    } catch (err) {
      setAsking(null);
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const approve = () =>
    run(() =>
      apiRequest("PATCH", clientsApi("admin", clientId), { testing: false }),
    );
  const decline = () =>
    run(() =>
      apiRequest(
        "DELETE",
        clientsApi("developer", clientId, "publish-request"),
        { reason },
      ),
    );
  const backToTesting = () =>
    run(() =>
      apiRequest("PATCH", clientsApi("admin", clientId), {
        testing: true,
        ...(reason.trim() ? { reason } : {}),
      }),
    );

  return (
    <Card title="Who can sign in">
      <div className="admin-stack">
        <p className="admin-developer">
          {asked ? (
            <Badge kind="info">Waiting for review</Badge>
          ) : testing ? (
            <Badge kind="warning">Testing</Badge>
          ) : (
            <Badge kind="good">Everyone</Badge>
          )}
        </p>
        <p className="admin-muted">
          {asked
            ? `${ownerEmail ?? "Its developer"} asked on ${formatDate(publishRequestedAt)} for everyone to be let in. Until an admin reviews the app, only they can sign in.`
            : testing
              ? `Only ${developer} can sign in to it. Anyone else is sent back to the app. Opening it to everyone is its review.`
              : "Everyone can sign in. People are asked first, unless the app is trusted."}
        </p>
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        {testing ? (
          <div className="admin-form-actions">
            <Button disabled={busy} onClick={approve}>
              Let everyone sign in
            </Button>
            {asked ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setAsking("decline")}
              >
                Decline the request
              </Button>
            ) : null}
          </div>
        ) : (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setAsking("testing")}
          >
            Back to testing
          </Button>
        )}
        <Dialog.Root
          open={asking !== null}
          onOpenChange={(open) => {
            if (!open) setAsking(null);
          }}
        >
          <Dialog.Popup
            title={
              asking === "decline"
                ? "Decline the request?"
                : "Put the app back in testing?"
            }
            description={
              asking === "decline"
                ? `The app stays in testing. ${developer} sees your reason on the app's page, and can change the app and ask again.`
                : `Only ${developer} will be able to sign in. Everyone else loses access, as if they had removed the app: it can no longer renew their sign-in, and they are asked for permission again if it opens after a new review.`
            }
            footer={
              <>
                <Dialog.Close
                  render={<Button variant="secondary">Cancel</Button>}
                />
                {asking === "decline" ? (
                  <Button disabled={busy || !reason.trim()} onClick={decline}>
                    Decline
                  </Button>
                ) : (
                  <Button disabled={busy} onClick={backToTesting}>
                    Back to testing
                  </Button>
                )}
              </>
            }
          >
            <TextArea
              label={asking === "decline" ? "Why" : "Why (optional)"}
              value={reason}
              onChange={setReason}
              rows={3}
              maxLength={2000}
              required={asking === "decline"}
              description="Kept in the app's review history, where its developer sees it."
            />
          </Dialog.Popup>
        </Dialog.Root>
      </div>
    </Card>
  );
}
