"use client";

import { Button } from "@open-earth-foundation/gds-react";
import { useId, useState } from "react";
import { CopyIcon } from "../icons";

/**
 * A read-only value with a Copy button, in the GDS text field's look. A plain
 * input: GDS 0.1.0's read-only TextField renders differently on the server.
 */
export default function CopyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const id = useId();
  // What the last click did, for a couple of seconds. Screen readers hear it too.
  const [status, setStatus] = useState<"copied" | "failed" | null>(null);
  return (
    <div className="admin-copy">
      <div className="gds-text-field admin-copy__field">
        <label className="gds-text-field__label" htmlFor={id}>
          {label}
        </label>
        <div className="gds-text-field__control">
          <input
            id={id}
            className="gds-text-field__input"
            value={value}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      </div>
      <Button
        variant="secondary"
        iconStart={<CopyIcon />}
        aria-label={`Copy ${label.toLowerCase()}`}
        onClick={async () => {
          try {
            // Fails outside a secure context or without permission.
            await navigator.clipboard.writeText(value);
            setStatus("copied");
          } catch {
            // Selects the value, ready to copy by hand.
            document.getElementById(id)?.focus();
            setStatus("failed");
          }
          setTimeout(() => setStatus(null), 2000);
        }}
      >
        {status === "copied" ? "Copied" : "Copy"}
      </Button>
      <span className="admin-visually-hidden" role="status">
        {status === "copied"
          ? `${label} copied`
          : status === "failed"
            ? `Couldn't copy. Select the ${label.toLowerCase()} and copy it yourself.`
            : ""}
      </span>
    </div>
  );
}
