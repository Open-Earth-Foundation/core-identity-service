import { Card } from "@/components/gds";

/**
 * Shown instead of the new-secret and delete panels for an app listed in
 * IDENTITY_PROTECTED_CLIENTS. The API refuses both changes as well.
 */
export default function ProtectedPanel({ name }: { name: string }) {
  return (
    <Card title="Protected app">
      <div className="admin-stack">
        <p className="admin-muted">
          The platform signs in with {name}, so it can&apos;t be deleted or
          given a new secret here. Either would stop everyone signing in to it
          until its own settings changed too.
        </p>
        <p className="admin-muted">
          To change that, take its client ID out of{" "}
          <code className="admin-code">IDENTITY_PROTECTED_CLIENTS</code> in the
          identity service&apos;s settings.
        </p>
      </div>
    </Card>
  );
}
