import { Card } from "@/components/gds";
import CopyField from "./CopyField";

/** What the app's developers need: its client ID and where to find the rest. */
export default function ConnectCard({
  issuer,
  clientId,
  confidential,
  redirectUris,
}: {
  /** The issuer of the app's tokens: where it finds the sign-in endpoints. */
  issuer: string;
  clientId: string;
  confidential: boolean;
  redirectUris: string[];
}) {
  return (
    <Card title="Connect the app">
      <div className="admin-stack">
        <p className="admin-muted">
          The app sends people here to sign in, with OpenID Connect. Its
          developers need:
        </p>
        <CopyField label="Client ID" value={clientId} />
        <CopyField label="Issuer" value={issuer} />
        <dl className="admin-dl">
          <dt>Secret</dt>
          <dd>
            {confidential
              ? "Yes: shown once, kept on the app's server"
              : "None: the app uses PKCE"}
          </dd>
          <dt>Returns to</dt>
          <dd>
            {redirectUris.map((uri) => (
              <code key={uri} className="admin-code admin-dl__uri">
                {uri}
              </code>
            ))}
          </dd>
        </dl>
        <a
          className="auth-link admin-small-link"
          href="/developers/#quick-start"
        >
          How to connect it: the quick start
        </a>
        <a
          className="auth-link admin-small-link"
          href={`${issuer}/.well-known/openid-configuration`}
          target="_blank"
          rel="noreferrer"
        >
          The issuer&apos;s settings (discovery document)
        </a>
      </div>
    </Card>
  );
}
