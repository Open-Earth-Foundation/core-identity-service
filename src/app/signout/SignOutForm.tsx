"use client";

import { Button } from "@open-earth-foundation/gds-react";
import { AuthCard, postJson } from "@/components/AuthCard";
import { useBrand } from "@/components/BrandContext";

type Props = {
  /** The app's end-session request, sent back to be checked again. */
  request: {
    client_id: string | null;
    post_logout_redirect_uri: string | null;
    state: string | null;
  };
  /** Where the person goes next, whether or not they sign out. */
  continueUrl: string;
  /** The signed-in person's email or name; null when nobody is signed in. */
  signedInAs: string | null;
};

/** "Sign out?" with the account it is about, and a way to stay signed in. */
export default function SignOutForm({
  request,
  continueUrl,
  signedInAs,
}: Props) {
  const brand = useBrand();

  if (signedInAs === null) {
    return (
      <AuthCard
        title="You're signed out"
        lead="Nobody is signed in to OpenEarth Identity in this browser."
      >
        {() => (
          <div className="auth-form">
            <Button
              className="auth-submit"
              onClick={() => window.location.assign(continueUrl)}
            >
              Continue
            </Button>
          </div>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Sign out?"
      lead={
        brand.clientName
          ? `${brand.clientName} asked to sign you out of OpenEarth Identity.`
          : "Sign out of OpenEarth Identity in this browser."
      }
    >
      {({ csrfToken, setError, busy, setBusy }) => (
        <div className="auth-form">
          {signedInAs ? (
            <p className="auth-lead">
              You&apos;re signed in as <strong>{signedInAs}</strong>.
            </p>
          ) : null}
          <Button
            className="auth-submit"
            disabled={busy || !csrfToken}
            onClick={async () => {
              setError("");
              setBusy(true);
              const result = await postJson("/api/oauth/end-session/", {
                csrfToken,
                client_id: request.client_id ?? undefined,
                post_logout_redirect_uri:
                  request.post_logout_redirect_uri ?? undefined,
                state: request.state ?? undefined,
              });
              const redirectUrl = result.data.redirectUrl as string | undefined;
              if (!result.ok || !redirectUrl) {
                setError(
                  "Could not sign you out. Reload the page and try again.",
                );
                setBusy(false);
                return;
              }
              window.location.assign(redirectUrl);
            }}
          >
            {busy ? "Signing out…" : "Sign out"}
          </Button>
          <Button
            variant="secondary"
            className="auth-submit"
            disabled={busy}
            onClick={() => window.location.assign(continueUrl)}
          >
            Stay signed in
          </Button>
        </div>
      )}
    </AuthCard>
  );
}
