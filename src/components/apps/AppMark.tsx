/** An app's logo, or the first letter of its name when it has none. */
export default function AppMark({
  name,
  logoUri,
}: {
  name: string;
  logoUri: string | null;
}) {
  if (logoUri) {
    // A logo from the app's own site: next/image would need every host in next.config.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="admin-app-mark"
        src={logoUri}
        alt=""
        width={32}
        height={32}
      />
    );
  }
  return (
    <span className="admin-app-mark admin-app-mark--letter" aria-hidden="true">
      {name.charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** The English name, else the first one, else a placeholder. */
export function appName(name: Record<string, string>): string {
  return name.en ?? Object.values(name)[0] ?? "(No name)";
}

export function appDescription(
  description: Record<string, string>,
): string | null {
  return description.en ?? Object.values(description)[0] ?? null;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
    new Date(iso),
  );
}
