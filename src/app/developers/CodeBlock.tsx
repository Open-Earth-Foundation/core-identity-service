"use client";

import { Button } from "@open-earth-foundation/gds-react";
import { useId, useState } from "react";
import { CopyIcon } from "@/components/apps/icons";

/**
 * A code sample with what it is above it and a Copy button. The code scrolls
 * sideways on its own, so it takes keyboard focus for that.
 */
export default function CodeBlock({
  label,
  code,
}: {
  /** What the sample is: "Request", "Response", "Node.js"… */
  label: string;
  code: string;
}) {
  const id = useId();
  const [status, setStatus] = useState<"copied" | "failed" | null>(null);
  return (
    <figure className="docs-code">
      <figcaption className="docs-code__bar">
        <span id={id} className="docs-code__label">
          {label}
        </span>
        <Button
          variant="tertiary"
          size="sm"
          iconStart={<CopyIcon />}
          aria-label={`Copy: ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setStatus("copied");
            } catch {
              setStatus("failed");
            }
            setTimeout(() => setStatus(null), 2000);
          }}
        >
          {status === "copied" ? "Copied" : "Copy"}
        </Button>
      </figcaption>
      <pre className="docs-code__pre" tabIndex={0} aria-labelledby={id}>
        <code>{code}</code>
      </pre>
      <span className="admin-visually-hidden" role="status">
        {status === "copied"
          ? "Copied"
          : status === "failed"
            ? "Couldn't copy. Select the code and copy it yourself."
            : ""}
      </span>
    </figure>
  );
}
