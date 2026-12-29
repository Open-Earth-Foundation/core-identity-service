"use client";

import { useId } from "react";

/** A multi-line text field in the GDS text field's look. */
export default function TextArea({
  label,
  value,
  onChange,
  description,
  error,
  monospace,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  description?: string;
  error?: string;
  monospace?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  required?: boolean;
}) {
  const id = useId();
  const describedBy = [
    description ? `${id}-help` : null,
    error ? `${id}-error` : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="gds-text-field" data-invalid={error ? "" : undefined}>
      <label className="gds-text-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="gds-text-field__control admin-textarea">
        <textarea
          id={id}
          className={`gds-text-field__input admin-textarea__input${monospace ? " admin-textarea__input--code" : ""}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          spellCheck={monospace ? false : undefined}
          {...rest}
        />
      </div>
      {description ? (
        <p id={`${id}-help`} className="gds-text-field__help">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="gds-text-field__error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
