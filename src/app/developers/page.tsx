import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import AccountFrame from "@/components/AccountFrame";
import { docsViewer } from "@/lib/developer-page";
import { pageIssuer } from "@/lib/page-issuer";
import CodeBlock from "./CodeBlock";

export const metadata: Metadata = {
  title: "Developer docs · OpenEarth Identity",
  description:
    "Sign people in to your app with OpenEarth Identity: OpenID Connect with PKCE, the endpoints, tokens and claims, and errors.",
};

const SECTIONS = [
  { id: "overview", title: "What it is" },
  { id: "quick-start", title: "Quick start" },
  { id: "register", title: "Register an app" },
  { id: "sign-in", title: "Sign people in" },
  { id: "tokens", title: "Tokens and claims" },
  { id: "refresh", title: "Stay signed in" },
  { id: "sign-out", title: "Sign out" },
  { id: "apis", title: "Protect your API" },
  { id: "errors", title: "Errors" },
  { id: "developer-api", title: "Developer API" },
  { id: "endpoints", title: "All endpoints" },
  { id: "not-yet", title: "Not there yet" },
] as const;

/** Example values, the same everywhere on the page. */
const APP = "https://app.example.org";
const CALLBACK = `${APP}/auth/callback`;

/**
 * The developer docs: how an app signs people in with OpenEarth Identity.
 * Public: anyone may read them, signed in or not. Every value here is what this
 * server does (discovery.ts, the oauth routes, the developer API).
 */
export default async function DeveloperDocsPage() {
  const [viewer, issuer] = await Promise.all([docsViewer(), pageIssuer()]);

  return (
    <AccountFrame viewer={viewer} section="docs" wide>
      <header className="docs-hero">
        <p className="docs-eyebrow">Developer docs</p>
        <h1 className="docs-title">Sign people in with OpenEarth Identity</h1>
        <p className="docs-lead">
          Your app sends people here to sign in, and gets back who they are. It
          is standard OpenID Connect, so any certified library works. Register
          the app, point the library at the issuer, and you are done.
        </p>
        <div className="docs-hero__actions">
          <Link className="docs-button" href="/developers/apps/new/">
            Register an app
          </Link>
          <a className="docs-button docs-button--quiet" href="#quick-start">
            Quick start
          </a>
        </div>
      </header>
      <div className="docs">
        <nav className="docs-toc" aria-labelledby="docs-toc-title">
          <p id="docs-toc-title" className="docs-toc__title">
            On this page
          </p>
          <ol className="docs-toc__list">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a className="docs-toc__link" href={`#${section.id}`}>
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="docs-article">
          <Section id="overview" title="What it is">
            <p>
              OpenEarth Identity is the account people use across the apps that
              trust it. Your app never sees a password. It sends people to
              OpenEarth Identity, they sign in (with a second factor if they set
              one up), they agree to share their name and email with your app
              the first time, and they come back with a one-time code your
              server exchanges for tokens.
            </p>
            <dl className="docs-facts">
              <Fact term="Issuer">
                <code>{issuer}</code>
              </Fact>
              <Fact term="Discovery">
                <a href={`${issuer}/.well-known/openid-configuration`}>
                  <code>{issuer}/.well-known/openid-configuration</code>
                </a>
              </Fact>
              <Fact term="Flow">
                Authorization code with PKCE (<code>S256</code>), always
              </Fact>
              <Fact term="Your server signs in as the app with">
                HTTP Basic: client ID and secret (
                <code>client_secret_basic</code>)
              </Fact>
              <Fact term="Scopes">
                <code>openid</code>, <code>read</code>, <code>write</code>
              </Fact>
              <Fact term="Tokens">
                JWTs signed with RS256. Public key at{" "}
                <code>{issuer}/.well-known/jwks.json/</code>
              </Fact>
            </dl>
          </Section>

          <Section id="quick-start" title="Quick start">
            <ol className="docs-steps">
              <li>
                <strong>Register the app.</strong> Sign in, open{" "}
                <Link href="/developers/apps/new/">Register an app</Link>, and
                give its name, logo and the address people come back to (the
                redirect URI). Copy the client ID and the secret: the secret is
                shown once.
              </li>
              <li>
                <strong>Keep the secret on your server.</strong> Put the client
                ID and secret in its environment. Never ship the secret to a
                browser or a phone.
              </li>
              <li>
                <strong>
                  Point your OpenID Connect library at the issuer.
                </strong>{" "}
                It reads every endpoint from discovery.
              </li>
              <li>
                <strong>Sign in yourself.</strong> A new app is in testing: you
                are the only one who can sign in, so try it end to end.
              </li>
              <li>
                <strong>Open it to everyone.</strong> When it works, let
                everyone sign in from the app&apos;s page, or ask an OpenEarth
                Identity admin to.
              </li>
            </ol>
            <p>
              With Node.js and{" "}
              <a href="https://github.com/panva/openid-client">openid-client</a>{" "}
              6, the whole sign-in is this:
            </p>
            <CodeBlock
              label="Node.js · openid-client 6"
              code={`import * as client from "openid-client";

// Once, when your server starts.
const config = await client.discovery(
  new URL("${issuer}"),
  process.env.OPENEARTH_CLIENT_ID,
  undefined,
  client.ClientSecretBasic(process.env.OPENEARTH_CLIENT_SECRET),
  // Only while the issuer is http://localhost.
  { execute: [client.allowInsecureRequests] },
);

// 1. Send the person to sign in. Keep verifier, state and nonce in a
//    short-lived, signed, HttpOnly cookie until they come back.
const verifier = client.randomPKCECodeVerifier();
const state = client.randomState();
const nonce = client.randomNonce();
const signInUrl = client.buildAuthorizationUrl(config, {
  redirect_uri: "${CALLBACK}",
  scope: "openid",
  code_challenge: await client.calculatePKCECodeChallenge(verifier),
  code_challenge_method: "S256",
  state,
  nonce,
});
// Redirect the browser to signInUrl.

// 2. On ${CALLBACK}: the full URL the browser came back to.
const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
  pkceCodeVerifier: verifier,
  expectedState: state,
  expectedNonce: nonce,
  idTokenExpected: true,
});
const person = tokens.claims(); // sub, email, name, amr
// Start your own session for person.sub.`}
            />
            <p className="docs-note">
              Keep the person by <code>sub</code>, never by email: an email can
              change, <code>sub</code> doesn&apos;t. Roles and permissions are
              your app&apos;s to decide from <code>sub</code>; the tokens carry
              none.
            </p>
          </Section>

          <Section id="register" title="Register an app">
            <p>
              Anyone with an OpenEarth Identity account and a verified email can
              register apps, up to 10 each, at{" "}
              <Link href="/developers/apps/">Your apps</Link>.
            </p>
            <dl className="docs-defs">
              <dt>Name, description and logo</dt>
              <dd>
                People see them on the sign-in and permission pages: “Sign in to{" "}
                <em>your app</em>”. The logo is an <code>https</code> address
                (or <code>http://localhost</code> while you develop).
              </dd>
              <dt>Redirect URIs</dt>
              <dd>
                The addresses OpenEarth Identity may send people back to, up to
                20. They must match what your app sends, character for
                character, and can&apos;t carry a <code>#fragment</code>. Each
                is an <code>https</code> address; plain <code>http</code> works
                only on your own machine (<code>localhost</code>,{" "}
                <code>127.0.0.1</code> or <code>[::1]</code>) while you develop.
                Register the address you send people to after they sign out too,
                such as your home page.
              </dd>
              <dt>Client ID and secret</dt>
              <dd>
                The secret is made by OpenEarth Identity, shown once and kept
                only as a hash. Lost it? Make a new one on the app&apos;s page:
                the old one stops working at once.
              </dd>
              <dt>Testing</dt>
              <dd>
                A new app is in testing: only you can sign in. Anyone else is
                sent back to your app with <code>error=access_denied</code>.
              </dd>
              <dt>Letting everyone sign in</dt>
              <dd>
                Ask from the app&apos;s page. An OpenEarth Identity admin
                reviews each app before everyone can sign in, every app and
                every time; if they decline, their reason is on the same page.
                Putting an app back in testing signs everyone else out of it:
                their refresh tokens stop working, and they are asked for
                permission again if it opens later.
              </dd>
              <dt>Permission</dt>
              <dd>
                People are asked before your app gets their name and email, the
                first time they sign in to it. They can take that back from{" "}
                <Link href="/account/security/#apps">their account</Link>.
              </dd>
            </dl>
            <p>
              Developer portals, such as Digital Service, can register apps for
              their users through the <a href="#developer-api">developer API</a>
              . An app registered there shows up in Your apps too, and the other
              way round: it is the same app.
            </p>
          </Section>

          <Section id="sign-in" title="Sign people in">
            <p>
              What your library does, on the wire. Send the browser to the
              authorization endpoint:
            </p>
            <CodeBlock
              label="Request"
              code={`GET ${issuer}/oauth/authorize/
  ?response_type=code
  &client_id=YOUR_CLIENT_ID
  &redirect_uri=${encodeURIComponent(CALLBACK)}
  &scope=openid
  &state=af0ifjsldkj
  &nonce=n-0S6_WzA2Mj
  &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
  &code_challenge_method=S256`}
            />
            <table className="docs-table">
              <caption className="admin-visually-hidden">
                Parameters of the authorization request
              </caption>
              <thead>
                <tr>
                  <th scope="col">Parameter</th>
                  <th scope="col">What to send</th>
                </tr>
              </thead>
              <tbody>
                <Row name="response_type">
                  <code>code</code>
                </Row>
                <Row name="client_id">Your app&apos;s client ID</Row>
                <Row name="redirect_uri">One of its redirect URIs, exactly</Row>
                <Row name="scope">
                  <code>openid</code> to get an ID token. <code>read</code> and{" "}
                  <code>write</code> are for APIs that check them.
                </Row>
                <Row name="code_challenge">
                  Base64url SHA-256 of a random verifier: 43 characters.
                  Required.
                </Row>
                <Row name="code_challenge_method">
                  <code>S256</code>. Required.
                </Row>
                <Row name="state">
                  Random, checked when the person comes back. Recommended.
                </Row>
                <Row name="nonce">
                  Random, returned in the ID token. Recommended, up to 255
                  characters.
                </Row>
                <Row name="prompt">
                  <code>none</code> to check silently: the person comes back
                  with a code, or with <code>login_required</code> or{" "}
                  <code>consent_required</code>, and never sees a page.
                </Row>
              </tbody>
            </table>
            <p>
              The person signs in and, the first time, agrees to share their
              name and email. They come back with a code that works once, for 60
              seconds:
            </p>
            <CodeBlock
              label="Callback"
              code={`302 Found
Location: ${CALLBACK}?code=SplxlOBeZQQYbYS6WxSbIA&state=af0ifjsldkj`}
            />
            <p>
              Check <code>state</code>, then your server exchanges the code,
              with the verifier, for tokens:
            </p>
            <CodeBlock
              label="Request"
              code={`curl -X POST ${issuer}/oauth/token/ \\
  -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \\
  -d grant_type=authorization_code \\
  -d code=SplxlOBeZQQYbYS6WxSbIA \\
  -d redirect_uri=${CALLBACK} \\
  -d code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`}
            />
            <CodeBlock
              label="Response"
              code={`{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6ImF0K2p3dCJ9…",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "8xLOxBtZp8kJ2rWq…",
  "scope": "openid",
  "id_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9…"
}`}
            />
          </Section>

          <Section id="tokens" title="Tokens and claims">
            <p>
              The <strong>ID token</strong> tells your app who signed in. It is
              for your app only: <code>aud</code> is your client ID. Check its
              signature against the public key, <code>iss</code>,{" "}
              <code>aud</code>, <code>exp</code> and your <code>nonce</code>;
              your library does this.
            </p>
            <CodeBlock
              label="ID token, decoded"
              code={`{
  "iss": "${issuer}",
  "sub": "5f0c8a2e-3b1d-4c55-9a8e-2d7b6f1e4a90",
  "aud": "YOUR_CLIENT_ID",
  "exp": 1766500800,
  "iat": 1766499900,
  "nonce": "n-0S6_WzA2Mj",
  "amr": ["pwd", "otp"],
  "email": "ana@yourcity.org",
  "name": "Ana Souza",
  "org_ids": []
}`}
            />
            <table className="docs-table">
              <caption className="admin-visually-hidden">Claims</caption>
              <thead>
                <tr>
                  <th scope="col">Claim</th>
                  <th scope="col">What it is</th>
                </tr>
              </thead>
              <tbody>
                <Row name="sub">
                  The person, for good. Keep your records by this.
                </Row>
                <Row name="email">Their email address, when they have one</Row>
                <Row name="name">Their name, when they gave one</Row>
                <Row name="amr">
                  How they signed in: <code>pwd</code> (password), plus{" "}
                  <code>otp</code> with a second factor (an authenticator app or
                  a recovery code)
                </Row>
                <Row name="nonce">The nonce your app sent</Row>
                <Row name="org_ids">
                  Always empty for now. It stays so existing apps keep parsing
                  the token.
                </Row>
              </tbody>
            </table>
            <p>
              The <strong>access token</strong> is for calling APIs, a JWT of
              type <code>at+jwt</code> with <code>sub</code>,{" "}
              <code>client_id</code> and <code>scope</code>. Your app
              shouldn&apos;t read it; send it as{" "}
              <code>Authorization: Bearer …</code>. With the <code>openid</code>{" "}
              scope it opens the userinfo endpoint, which answers the same
              claims, always fresh:
            </p>
            <CodeBlock
              label="Request"
              code={`curl ${issuer}/oauth/userinfo/ \\
  -H "Authorization: Bearer ACCESS_TOKEN"`}
            />
            <CodeBlock
              label="Response"
              code={`{
  "sub": "5f0c8a2e-3b1d-4c55-9a8e-2d7b6f1e4a90",
  "org_ids": [],
  "email": "ana@yourcity.org",
  "name": "Ana Souza"
}`}
            />
            <table className="docs-table">
              <caption className="admin-visually-hidden">
                How long things last
              </caption>
              <thead>
                <tr>
                  <th scope="col">Thing</th>
                  <th scope="col">Lasts</th>
                </tr>
              </thead>
              <tbody>
                <Row plain name="Authorization code">
                  60 seconds, once
                </Row>
                <Row plain name="Access token">
                  15 minutes
                </Row>
                <Row plain name="ID token">
                  15 minutes
                </Row>
                <Row plain name="Refresh token">
                  30 days, replaced every time it is used
                </Row>
                <Row plain name="Sign-in on OpenEarth Identity">
                  12 hours
                </Row>
              </tbody>
            </table>
          </Section>

          <Section id="refresh" title="Stay signed in">
            <p>
              Before the access token runs out, swap the refresh token for new
              ones. Each refresh token works once: keep the new one. Using an
              old one again is treated as theft and ends that sign-in, for your
              app and anyone holding a copy.
            </p>
            <CodeBlock
              label="Request"
              code={`curl -X POST ${issuer}/oauth/token/ \\
  -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \\
  -d grant_type=refresh_token \\
  -d refresh_token=8xLOxBtZp8kJ2rWq…`}
            />
            <CodeBlock
              label="Response"
              code={`{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6ImF0K2p3dCJ9…",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "Q2hbV9mXq1sTn4uP…",
  "scope": "openid"
}`}
            />
            <p>
              An <code>invalid_grant</code> answer means the sign-in is over:
              the token expired, was used before, or the person removed your
              app. Sign them in again.
            </p>
          </Section>

          <Section id="sign-out" title="Sign out">
            <p>
              End your app&apos;s own session first, then send the browser to
              the end-session endpoint to end the sign-in on OpenEarth Identity
              too:
            </p>
            <CodeBlock
              label="Request"
              code={`GET ${issuer}/oauth/end-session/
  ?client_id=YOUR_CLIENT_ID
  &id_token_hint=THE_ID_TOKEN_YOU_GOT_AT_SIGN_IN
  &post_logout_redirect_uri=${encodeURIComponent(`${APP}/`)}
  &state=OPTIONAL`}
            />
            <p>
              Send the ID token you got when the person signed in as{" "}
              <code>id_token_hint</code>, even if it has expired: it shows the
              request comes from your app, for that person. Without it, anyone
              could link to this address, so OpenEarth Identity asks the person
              whether they want to sign out before it does.
            </p>
            <p>
              The person comes back to <code>post_logout_redirect_uri</code>{" "}
              only if it is one of your app&apos;s redirect URIs, exactly, with
              your <code>state</code>; otherwise they land on the OpenEarth
              Identity sign-in page.
            </p>
            <p>
              To end a sign-in from your server, revoke its refresh token. It
              stops working, with every token that came from it; the access
              token runs out within 15 minutes. The answer is <code>200</code>{" "}
              either way, so it tells nothing about the token.
            </p>
            <CodeBlock
              label="Request"
              code={`curl -X POST ${issuer}/oauth/revoke/ \\
  -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \\
  -d token=8xLOxBtZp8kJ2rWq…`}
            />
          </Section>

          <Section id="apis" title="Protect your API">
            <p>
              An API that takes OpenEarth Identity access tokens checks them in
              one of two ways:
            </p>
            <ul className="docs-list">
              <li>
                <strong>On its own,</strong> as a JWT: the signature with the
                key from <code>{issuer}/.well-known/jwks.json/</code> (pick it
                by <code>kid</code>), the header <code>typ</code> is{" "}
                <code>at+jwt</code>, <code>iss</code> is the issuer, and{" "}
                <code>exp</code> hasn&apos;t passed. Then the <code>scope</code>{" "}
                it needs. Fast, but a token stays good until it runs out.
              </li>
              <li>
                <strong>By asking,</strong> with introspection: also says no as
                soon as the person removes the app. Your API needs its own
                credentials for this; an OpenEarth Identity admin sets them up.
              </li>
            </ul>
            <CodeBlock
              label="Request"
              code={`curl -X POST ${issuer}/oauth/introspect/ \\
  -u "YOUR_API_ID:YOUR_API_SECRET" \\
  -d token=ACCESS_TOKEN`}
            />
            <CodeBlock
              label="Response"
              code={`{
  "active": true,
  "scope": "openid read",
  "client_id": "YOUR_CLIENT_ID",
  "sub": "5f0c8a2e-3b1d-4c55-9a8e-2d7b6f1e4a90",
  "token_type": "Bearer",
  "iss": "${issuer}",
  "aud": "${issuer}",
  "exp": 1766500800,
  "iat": 1766499900
}`}
            />
            <p>
              A token that isn&apos;t good gets{" "}
              <code>{`{ "active": false }`}</code> and nothing else.
            </p>
            <p>
              <strong>Check whose token it is, too.</strong> Every access token
              has the same <code>aud</code> today, the issuer, so a token
              OpenEarth Identity issued to another app passes the checks above.
              Take only tokens whose <code>client_id</code> is your own
              app&apos;s, or one of the apps you choose to trust. An audience
              per API, which would make this check part of <code>aud</code>, is
              planned.
            </p>
          </Section>

          <Section id="errors" title="Errors">
            <p>
              <strong>On the way back to your app</strong>, a problem arrives as{" "}
              <code>error</code> and <code>error_description</code> on the
              redirect URI, with your <code>state</code>:
            </p>
            <table className="docs-table">
              <caption className="admin-visually-hidden">
                Errors on the redirect URI
              </caption>
              <thead>
                <tr>
                  <th scope="col">error</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                <Row name="access_denied">
                  The person said no, or the app is in testing and they
                  aren&apos;t its developer
                </Row>
                <Row name="login_required">
                  <code>prompt=none</code> and nobody is signed in
                </Row>
                <Row name="consent_required">
                  <code>prompt=none</code> and the person hasn&apos;t agreed yet
                </Row>
                <Row name="invalid_request">
                  No PKCE, a challenge that isn&apos;t 43 characters, or a nonce
                  that is too long
                </Row>
                <Row name="invalid_scope">
                  A scope other than <code>openid</code>, <code>read</code>,{" "}
                  <code>write</code>
                </Row>
                <Row name="unsupported_response_type">
                  <code>response_type</code> isn&apos;t <code>code</code>
                </Row>
              </tbody>
            </table>
            <p>
              An unknown <code>client_id</code>, or a <code>redirect_uri</code>{" "}
              that isn&apos;t registered, is never sent anywhere: OpenEarth
              Identity answers with a <code>400</code> instead.
            </p>
            <p>
              <strong>
                From the token, revocation and introspection endpoints
              </strong>
              , as OAuth 2.0 says:
            </p>
            <CodeBlock
              label="Response · 400"
              code={`{
  "error": "invalid_grant",
  "error_description": "PKCE verification failed."
}`}
            />
            <table className="docs-table">
              <caption className="admin-visually-hidden">
                Errors from the token endpoint
              </caption>
              <thead>
                <tr>
                  <th scope="col">error</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                <Row name="invalid_grant">
                  The code or refresh token is unknown, expired, used, for
                  another app or redirect URI, fails PKCE, or the person removed
                  the app
                </Row>
                <Row name="invalid_client">
                  <code>401</code>: wrong client ID or secret
                </Row>
                <Row name="unsupported_grant_type">
                  Only <code>authorization_code</code> and{" "}
                  <code>refresh_token</code>
                </Row>
                <Row name="invalid_request">A field is missing or wrong</Row>
              </tbody>
            </table>
            <p>
              <strong>From userinfo</strong>, a <code>401</code> with{" "}
              <code>WWW-Authenticate: Bearer</code> and{" "}
              <code>error=&quot;invalid_token&quot;</code> for a token that
              isn&apos;t good, or a <code>403</code>{" "}
              <code>insufficient_scope</code> for one without{" "}
              <code>openid</code>.
            </p>
          </Section>

          <Section id="developer-api" title="Developer API">
            <p>
              Everything Your apps does, for a developer portal that lets people
              register apps from its own pages. A portal calls it with the
              access token OpenEarth Identity gave it for the person, as{" "}
              <code>Authorization: Bearer …</code>; the portal must be on the
              server&apos;s list of developer portals, and the person needs a
              verified email. Answers are <code>{`{ "data": … }`}</code>; errors
              are <code>{`{ "error": { "message": … } }`}</code> with the HTTP
              status, and <code>422</code> with the <code>issues</code> for
              fields that don&apos;t pass.
            </p>
            <table className="docs-table">
              <caption className="admin-visually-hidden">Developer API</caption>
              <thead>
                <tr>
                  <th scope="col">Endpoint</th>
                  <th scope="col">What it does</th>
                </tr>
              </thead>
              <tbody>
                <Row name="GET /api/developer/me/">
                  The person, and whether they review apps (<code>isAdmin</code>
                  )
                </Row>
                <Row name="GET /api/developer/clients/">Their apps</Row>
                <Row name="POST /api/developer/clients/">
                  Registers an app, in testing. The answer has the secret, the
                  only time it is shown. <code>409</code> past 10 apps.
                </Row>
                <Row name="GET, PATCH, DELETE /api/developer/clients/{clientId}/">
                  One app: read, change, delete
                </Row>
                <Row name="POST …/{clientId}/secret/">
                  A new secret, shown once. The old one stops working.
                </Row>
                <Row name="POST …/{clientId}/publish/">
                  Lets everyone sign in: the app&apos;s review. Admins only; a
                  developer gets <code>403</code> and asks instead.
                </Row>
                <Row name="POST …/{clientId}/unpublish/">
                  Back to testing. Optional <code>reason</code>.
                </Row>
                <Row name="POST, DELETE …/{clientId}/publish-request/">
                  Asks an admin to review the app, or takes it back. An admin
                  declines with <code>DELETE</code> and a <code>reason</code>.
                </Row>
              </tbody>
            </table>
            <CodeBlock
              label="POST /api/developer/clients/"
              code={`{
  "name": { "en": "Tree tracker" },
  "description": { "en": "Counts the trees your city plants." },
  "logoUri": "${APP}/logo.svg",
  "redirectUris": ["${CALLBACK}", "${APP}/"]
}`}
            />
            <CodeBlock
              label="Response · 201"
              code={`{
  "data": {
    "clientId": "jmZYXggQLeasKzq5Fb6fw-B5CDUdxM2a",
    "name": { "en": "Tree tracker" },
    "description": { "en": "Counts the trees your city plants." },
    "logoUri": "${APP}/logo.svg",
    "redirectUris": ["${CALLBACK}", "${APP}/"],
    "confidential": true,
    "firstParty": false,
    "testing": true,
    "publishRequestedAt": null,
    "ownerUserId": "5f0c8a2e-3b1d-4c55-9a8e-2d7b6f1e4a90",
    "ownerEmail": "ana@yourcity.org",
    "created": "2026-12-23T14:46:00.341Z",
    "secret": "Hq3v…"
  }
}`}
            />
          </Section>

          <Section id="endpoints" title="All endpoints">
            <table className="docs-table">
              <caption className="admin-visually-hidden">Endpoints</caption>
              <thead>
                <tr>
                  <th scope="col">Endpoint</th>
                  <th scope="col">Address</th>
                </tr>
              </thead>
              <tbody>
                <Row plain name="Discovery">
                  <code>{issuer}/.well-known/openid-configuration</code>
                </Row>
                <Row plain name="Authorization">
                  <code>{issuer}/oauth/authorize/</code>
                </Row>
                <Row plain name="Token">
                  <code>{issuer}/oauth/token/</code>
                </Row>
                <Row plain name="Userinfo">
                  <code>{issuer}/oauth/userinfo/</code> (GET or POST)
                </Row>
                <Row plain name="Revocation">
                  <code>{issuer}/oauth/revoke/</code>
                </Row>
                <Row plain name="Introspection">
                  <code>{issuer}/oauth/introspect/</code>
                </Row>
                <Row plain name="End session">
                  <code>{issuer}/oauth/end-session/</code>
                </Row>
                <Row plain name="Public keys (JWKS)">
                  <code>{issuer}/.well-known/jwks.json/</code>
                </Row>
              </tbody>
            </table>
          </Section>

          <Section id="not-yet" title="Not there yet">
            <ul className="docs-list">
              <li>
                <code>email_verified</code> isn&apos;t in the tokens yet.
              </li>
              <li>
                <code>org_ids</code> is always empty: OpenEarth Identity
                doesn&apos;t know about organizations.
              </li>
              <li>The sign-in pages are in English only.</li>
              <li>
                Accounts for services and for AI agents, which act for a person
                with their permission, are planned.
              </li>
            </ul>
          </Section>
        </article>
      </div>
    </AccountFrame>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="docs-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="docs-h2">
        <a id={id} className="docs-anchor" href={`#${id}`}>
          {title}
        </a>
      </h2>
      {children}
    </section>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="docs-facts__item">
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Row({
  name,
  plain = false,
  children,
}: {
  name: string;
  /** A name in words, not code. */
  plain?: boolean;
  children: ReactNode;
}) {
  return (
    <tr>
      <th scope="row">{plain ? name : <code>{name}</code>}</th>
      <td>{children}</td>
    </tr>
  );
}
