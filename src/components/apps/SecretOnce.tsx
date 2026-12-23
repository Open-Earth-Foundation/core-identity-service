"use client";

import { Alert, Button, Card } from "@open-earth-foundation/gds-react";
import CopyField from "./CopyField";

/** A new secret, shown this once: only its hash is kept. */
export default function SecretOnce({
  clientId,
  secret,
  doneLabel,
  onDone,
}: {
  clientId: string;
  secret: string;
  doneLabel: string;
  onDone: () => void;
}) {
  return (
    <Card elevated title="Copy the app's secret now" className="admin-secret">
      <div className="admin-stack">
        <Alert kind="warning" title="It isn't shown again">
          Only a hash of it is kept. Put it in the app&apos;s server settings,
          and send it to the app&apos;s team through 1Password, never Slack or
          email.
        </Alert>
        <CopyField label="Client ID" value={clientId} />
        <CopyField label="Client secret" value={secret} />
        <div className="admin-form-actions">
          <Button onClick={onDone}>{doneLabel}</Button>
        </div>
      </div>
    </Card>
  );
}
