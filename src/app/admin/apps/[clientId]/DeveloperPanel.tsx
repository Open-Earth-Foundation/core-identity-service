"use client";

import { Alert, Badge, Button, Card } from "@open-earth-foundation/gds-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/components/apps/api";
import { formatDate } from "@/components/apps/AppMark";

/** Who registered the app, and whether the Tech Team approved them. */
export default function DeveloperPanel({
  sub,
  email,
  approved,
  approvedAt,
}: {
  sub: string;
  email: string | null;
  approved: boolean;
  approvedAt: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(approve: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      await apiRequest(
        approve ? "PUT" : "DELETE",
        `/api/admin/developers/${sub}/`,
      );
      router.refresh();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Developer">
      <div className="admin-stack">
        <p className="admin-developer">
          <span>{email ?? "A developer without an email address"}</span>
          {approved ? (
            <Badge kind="good">Approved developer</Badge>
          ) : (
            <Badge kind="neutral">Not approved yet</Badge>
          )}
        </p>
        <p className="admin-muted">
          {approved
            ? `Approved${approvedAt ? ` on ${formatDate(approvedAt)}` : ""}. They can let everyone sign in to their own apps without asking an admin.`
            : "They registered this app themselves. Until an admin approves them, only an admin can let everyone sign in to their apps."}
        </p>
        {problem ? (
          <Alert kind="critical" title="Nothing changed" role="alert">
            {problem}
          </Alert>
        ) : null}
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => change(!approved)}
        >
          {approved ? "Take back the approval" : "Approve the developer"}
        </Button>
      </div>
    </Card>
  );
}
