"use client";

import { TextField } from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useWithReturnTo } from "@/lib/use-return-to";
import { useRouter } from "next/navigation";
import { AuthCard, AuthSubmit, formValues, postJson } from "@/components/AuthCard";

/** The forgot-password form. Its page sets the brand from ?returnTo=. */
export default function ForgotPasswordForm() {
  const withReturnTo = useWithReturnTo();
  const router = useRouter();

  return (
    <AuthCard
      title="Forgot password"
      lead="If an account exists for that email, we will send a reset link."
      footer={<Link href={withReturnTo("/login/")}>Back to sign in</Link>}
    >
      {({ csrfToken, setError, busy, setBusy }) => (
        <form
          className="auth-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setBusy(true);
            const values = formValues(event);
            const result = await postJson("/api/auth/password/forgot/", {
              email: values.email,
              csrfToken,
            });
            if (!result.ok) {
              const err = result.data.error as { message?: string } | undefined;
              setError(err?.message || "Request failed.");
              setBusy(false);
              return;
            }
            router.push(withReturnTo("/check-email/"));
          }}
        >
          <TextField
            label="Email"
            name="email"
            type="email"
            required
            autoComplete="email"
          />
          <AuthSubmit busy={busy} disabled={!csrfToken}>
            {busy ? "Sending…" : "Send reset link"}
          </AuthSubmit>
        </form>
      )}
    </AuthCard>
  );
}
