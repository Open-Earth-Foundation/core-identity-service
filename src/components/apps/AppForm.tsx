"use client";

import {
  Alert,
  Button,
  Card,
  Radio,
  RadioGroup,
  Switch,
  TextField,
} from "@open-earth-foundation/gds-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import type { ClientDto } from "@/backend/oauth/ClientService";
import { OpenEarthMark } from "@/components/OpenEarthLogo";
import { ApiError, apiRequest } from "./api";
import AppMark, { appDescription, appName } from "./AppMark";
import { type AppScope, appPage, appsHome, clientsApi } from "./scope";
import SecretOnce from "./SecretOnce";

type Kind = "confidential" | "public";
type Field = "name" | "logoUri" | "redirectUris" | "description";
type Errors = Partial<Record<Field, string>>;

/**
 * Registers an app, or changes one. Shows the sign-in page as it will look.
 *
 * An admin also chooses whether the app has a secret and whether it is
 * trusted. A developer's app always gets a secret and is never trusted: people
 * are asked first.
 */
export default function AppForm({
  scope = "admin",
  mode,
  client,
  aside,
}: {
  scope?: AppScope;
  mode: "new" | "edit";
  client?: ClientDto;
  /** More cards under the preview, for an app that exists. */
  aside?: ReactNode;
}) {
  const isAdmin = scope === "admin";
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const trustedHelpId = useId();
  const [name, setName] = useState(client ? appName(client.name) : "");
  const [description, setDescription] = useState(
    client ? (appDescription(client.description) ?? "") : "",
  );
  const [logoUri, setLogoUri] = useState(client?.logoUri ?? "");
  const [redirectUris, setRedirectUris] = useState(
    client?.redirectUris.join("\n") ?? "",
  );
  const [kind, setKind] = useState<Kind>("confidential");
  const [trusted, setTrusted] = useState(client?.firstParty ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{
    clientId: string;
    secret: string;
  } | null>(null);

  if (created) {
    return (
      <SecretOnce
        clientId={created.clientId}
        secret={created.secret}
        doneLabel="I've stored it, open the app"
        onDone={() =>
          router.push(`${appPage(scope, created.clientId)}?created=1`)
        }
      />
    );
  }

  const uris = redirectUris
    .split("\n")
    .map((uri) => uri.trim())
    .filter(Boolean);

  /**
   * Shows the problems by field, and moves focus to the first one so its
   * message is read out.
   */
  function showErrors(found: Errors) {
    setErrors(found);
    if (Object.keys(found).length === 0) return;
    // Once React has drawn the messages.
    requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLElement>(
          ".gds-text-field[data-invalid] :is(input, textarea)",
        )
        ?.focus(),
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    setProblem(null);
    const found = check({ name, logoUri, uris });
    showErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (mode === "new") {
        const app = await apiRequest<ClientDto & { secret?: string }>(
          "POST",
          clientsApi(scope),
          {
            name: { en: name.trim() },
            description: description.trim()
              ? { en: description.trim() }
              : undefined,
            logoUri: logoUri.trim() || undefined,
            redirectUris: uris,
            ...(isAdmin
              ? { firstParty: trusted, generateSecret: kind === "confidential" }
              : {}),
          },
        );
        if (app.secret) {
          setCreated({ clientId: app.clientId, secret: app.secret });
        } else {
          router.push(`${appPage(scope, app.clientId)}?created=1`);
        }
      } else if (client) {
        await apiRequest("PATCH", clientsApi(scope, client.clientId), {
          name: { en: name.trim() },
          description: { en: description.trim() },
          logoUri: logoUri.trim() || null,
          redirectUris: uris,
          ...(isAdmin ? { firstParty: trusted } : {}),
        });
        setSaved(true);
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ApiError && err.issues.length > 0) {
        const byField: Errors = {};
        for (const issue of err.issues) {
          const field = String(issue.path[0]) as Field;
          if (
            ["name", "logoUri", "redirectUris", "description"].includes(field)
          ) {
            byField[field] ??= issue.message;
          }
        }
        showErrors(byField);
        if (Object.keys(byField).length === 0) setProblem(err.message);
      } else {
        setProblem(
          err instanceof Error ? err.message : "Something went wrong.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-columns">
      <form
        ref={formRef}
        className="admin-stack"
        onSubmit={onSubmit}
        noValidate
      >
        {problem ? (
          <Alert kind="critical" title="The app wasn't saved" role="alert">
            {problem}
          </Alert>
        ) : null}
        {saved ? (
          <Alert kind="good" title="Saved" role="status">
            The sign-in page shows the new name and logo from the next sign-in.
          </Alert>
        ) : null}

        <Card title="Name and logo">
          <div className="admin-stack">
            <TextField
              label="Name"
              name="name"
              required
              maxLength={64}
              value={name}
              onChange={(event) => setName(event.target.value)}
              description="On the sign-in page: “Sign in to …”."
              error={errors.name}
            />
            <TextArea
              label="Description"
              value={description}
              maxLength={2000}
              rows={2}
              onChange={setDescription}
              description="Optional. Shown when the app asks for permission."
              error={errors.description}
            />
            <TextField
              label="Logo address"
              name="logoUri"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={logoUri}
              onChange={(event) => setLogoUri(event.target.value)}
              description="A square image at an https address, shown at 32 × 32. Leave it empty to show the name's first letter."
              error={errors.logoUri}
            />
          </div>
        </Card>

        <Card title="Signing in">
          <div className="admin-stack">
            <TextArea
              label="Redirect URIs"
              value={redirectUris}
              rows={3}
              monospace
              onChange={setRedirectUris}
              placeholder="https://app.example.org/api/auth/callback"
              description="Where people go back to after signing in, one per line. A sign-in code is only ever sent to these exact addresses."
              error={errors.redirectUris}
            />
            {isAdmin && mode === "new" ? (
              <RadioGroup
                label="Kind of app"
                value={kind}
                onValueChange={(value) => setKind(value as Kind)}
              >
                <Radio value="confidential">
                  Runs on a server: gets a secret to prove who it is
                </Radio>
                <Radio value="public">
                  Runs in a browser or on a phone: uses PKCE, no secret
                </Radio>
              </RadioGroup>
            ) : null}
            {isAdmin ? (
              <div className="admin-field">
                <Switch
                  checked={trusted}
                  onCheckedChange={setTrusted}
                  aria-describedby={trustedHelpId}
                >
                  Trusted app
                </Switch>
                <p id={trustedHelpId} className="gds-text-field__help">
                  Only for apps OpenEarth runs itself. People aren&apos;t asked
                  to share their name and email with it: they go straight in.
                </p>
              </div>
            ) : mode === "new" ? (
              <p className="admin-muted">
                The app gets a client ID and a secret, which it keeps on its
                server. It starts in testing: only you can sign in until it
                opens to everyone, and people are asked before it gets their
                name and email.
              </p>
            ) : null}
          </div>
        </Card>

        <div className="admin-form-actions">
          <Button
            variant="secondary"
            nativeButton={false}
            render={<Link href={appsHome(scope)} />}
          >
            {mode === "new"
              ? "Cancel"
              : isAdmin
                ? "Back to apps"
                : "Back to your apps"}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy
              ? "Saving…"
              : mode === "new"
                ? "Register the app"
                : "Save changes"}
          </Button>
        </div>
      </form>

      <div className="admin-stack">
        <SignInPreview name={name.trim()} logoUri={validLogo(logoUri)} />
        {aside}
      </div>
    </div>
  );
}

/** The top of the sign-in page, as people will see it for this app. */
function SignInPreview({
  name,
  logoUri,
}: {
  name: string;
  logoUri: string | null;
}) {
  const shown = name || "Your app";
  return (
    <Card title="On the sign-in page">
      <div
        className="admin-preview"
        role="group"
        aria-label={`Preview: Sign in to ${shown}`}
      >
        <span className="admin-preview__bar">
          <span className="admin-preview__tile">
            <AppMark name={shown} logoUri={logoUri} />
          </span>
          <span>{shown}</span>
        </span>
        <div className="admin-preview__page">
          <p className="admin-preview__title">Sign in to {shown}</p>
          <span className="admin-preview__field" aria-hidden="true">
            Email
          </span>
          <span className="admin-preview__field" aria-hidden="true">
            Password
          </span>
          <span className="admin-preview__button" aria-hidden="true">
            Sign in
          </span>
          <span className="admin-preview__footer">
            <OpenEarthMark className="admin-preview__swirl" />
            Secured by OpenEarth Identity
          </span>
        </div>
      </div>
    </Card>
  );
}

/** A multi-line text field in the GDS text field's look. */
function TextArea({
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

function validLogo(value: string): string | null {
  const logo = value.trim();
  return logo && !logoProblem(logo) ? logo : null;
}

function logoProblem(logo: string): string | null {
  try {
    const url = new URL(logo);
    const local =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname);
    return url.protocol === "https:" || local ? null : "Use an https address.";
  } catch {
    return "Enter a full address, starting with https://.";
  }
}

/** The same rules the API applies, so most mistakes show before saving. */
function check({
  name,
  logoUri,
  uris,
}: {
  name: string;
  logoUri: string;
  uris: string[];
}) {
  const errors: Errors = {};
  if (!name.trim()) errors.name = "Enter the app's name.";
  const logo = logoUri.trim();
  if (logo) {
    const problem = logoProblem(logo);
    if (problem) errors.logoUri = problem;
  }
  if (uris.length === 0) {
    errors.redirectUris = "Enter at least one address.";
  } else {
    for (const uri of uris) {
      try {
        new URL(uri);
      } catch {
        errors.redirectUris = `“${uri}” isn't a full address.`;
        break;
      }
      if (uri.includes("#")) {
        errors.redirectUris = `“${uri}” can't have a # part.`;
        break;
      }
    }
  }
  return errors;
}
