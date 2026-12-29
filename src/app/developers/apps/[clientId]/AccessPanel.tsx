"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
} from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ClientReviewDto } from "@/backend/oauth/ClientService";
import { apiRequest } from "@/components/apps/api";
import { formatDate } from "@/components/apps/AppMark";
import { clientsApi } from "@/components/apps/scope";

/**
 * Who can sign in to one of your apps. In testing only you can. When the app
 * is ready you ask, and an OpenEarth Identity admin reviews it before
 * everyone can sign in; you can take the request back while it waits. If they
 * decline, their reason is here. An admin's own apps go through the same
 * review, which they do on the admin pages.
 */
export default function AccessPanel({
  clientId,
  testing,
  publishRequestedAt,
  latestReview,
  reviewer,
}: {
  clientId: string;
  testing: boolean;
  publishRequestedAt: string | null;
  /** The newest decision about the app, if any. */
  latestReview: ClientReviewDto | null;
  /** The person looking is an OpenEarth Identity admin, who reviews apps. */
  reviewer: boolean;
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

  const declined =
    testing && !publishRequestedAt && latestReview?.decision === "declined"
      ? latestReview
      : null;

  return (
    <Card title="Who can sign in">
      <div className="admin-stack">
        <p className="admin-developer">
          {!testing ? (
            <Badge kind="good">Everyone</Badge>
          ) : publishRequestedAt ? (
            <Badge kind="info">Waiting for review</Badge>
          ) : (
            <Badge kind="warning">Testing</Badge>
          )}
        </p>
        <p className="admin-muted">
          {!testing
            ? "Everyone with an OpenEarth Identity account can sign in. They are asked before the app gets their name and email."
            : publishRequestedAt
              ? `You asked on ${formatDate(publishRequestedAt)} for everyone to be let in. Until an OpenEarth Identity admin reviews the app, only you can sign in.`
              : reviewer
                ? "Only you can sign in. Anyone else is sent back to the app. Review it and let everyone in from its page in the admin pages."
                : "Only you can sign in. Anyone else is sent back to the app. When it is ready, ask for everyone to be let in: an OpenEarth Identity admin reviews it first."}
        </p>
        {declined ? (
          <Alert
            kind="warning"
            title={`Declined on ${formatDate(declined.decidedAt)}`}
          >
            {declined.reason}
          </Alert>
        ) : null}
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        {testing ? (
          reviewer ? (
            <Button
              variant="secondary"
              nativeButton={false}
              render={
                <Link href={`/admin/apps/${encodeURIComponent(clientId)}/`} />
              }
            >
              Review it in the admin pages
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
              {declined ? "Ask again" : "Ask to let everyone sign in"}
            </Button>
          )
        ) : (
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              render={<Button variant="secondary">Back to testing</Button>}
            />
            <Dialog.Popup
              title="Put the app back in testing?"
              description="Only you will be able to sign in. Everyone else loses access, as if they had removed the app: it can no longer renew their sign-in, and they are asked for permission again if it opens after a new review."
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
