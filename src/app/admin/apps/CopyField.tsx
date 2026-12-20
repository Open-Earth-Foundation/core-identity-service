"use client";

import { Button } from "@oef/gds-react";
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
  const [copied, setCopied] = useState(false);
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
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
