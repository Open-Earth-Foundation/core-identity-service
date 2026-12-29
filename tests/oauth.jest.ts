import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { createHash, generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { buildDiscoveryDocument } from "@/backend/oauth/discovery";
import AuthorizationCodeService from "@/backend/oauth/AuthorizationCodeService";
import AuthorizationService from "@/backend/oauth/AuthorizationService";
import ClientService, { ClientDto } from "@/backend/oauth/ClientService";
import { authenticateClient } from "@/backend/oauth/ClientAuthentication";
import {
  assertNotProtected,
  assertSameOrigin,
  isProtectedClient,
} from "@/lib/admin";
import RefreshTokenService from "@/backend/oauth/RefreshTokenService";
import {
  grantCovers,
  grantedScopes,
  hasActiveGrant,
  recordGrant,
} from "@/backend/oauth/grants";
import { sha256Hex } from "@/lib/crypto";
import {
  OAuthTokenType,
  signOAuthToken,
  verifyAccessToken,
} from "@/lib/oauth-signing";
import { db } from "@/models";
import { AuthorizationCode } from "@/models/AuthorizationCode";
import { OAuthClient } from "@/models/OAuthClient";
import { RefreshToken } from "@/models/RefreshToken";
import { User } from "@/models/User";
import { POST as tokenRoute } from "@/app/oauth/token/route";
import { POST as revokeRoute } from "@/app/oauth/revoke/route";
import { GET as userinfoRoute } from "@/app/oauth/userinfo/route";

const hasDbCredentials = Boolean(
  process.env.DATABASE_NAME && process.env.DATABASE_USER,
);
const describeDb = hasDbCredentials ? describe : describe.skip;

const ISSUER = "http://localhost:3000";
const REDIRECT_URI = "http://localhost:4000/callback";

// A throwaway key, so the tests need no OAUTH_SIGNING_KEY in .env.
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.OAUTH_SIGNING_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();
process.env.OAUTH_ISSUER = ISSUER;
process.env.OAUTH_AUDIENCE = ISSUER;

/** PKCE S256 pair. */
function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/** A form-encoded POST to a route handler. */
function formRequest(path: string, fields: Record<string, string>): Request {
  return new Request(`${ISSUER}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
}

/** Calls a route handler, which Next normally does with a params promise. */
const ctx = { params: Promise.resolve({}) };

describe("admin changes from a browser (no DB)", () => {
  const request = (origin?: string) =>
    new Request("http://localhost:4000/api/admin/clients/", {
      method: "POST",
      headers: origin ? { origin } : {},
    });

  it("accepts this server's own pages and scripts without an Origin", () => {
    expect(() => assertSameOrigin(request("http://localhost:4000"))).not.toThrow();
    expect(() => assertSameOrigin(request())).not.toThrow();
  });

  it("refuses a page on another site", () => {
    expect(() => assertSameOrigin(request("https://evil.example"))).toThrow(
      "Cross-site request refused.",
    );
  });
});

describe("protected apps (no DB)", () => {
  const before = process.env.IDENTITY_PROTECTED_CLIENTS;
  afterAll(() => {
    if (before === undefined) delete process.env.IDENTITY_PROTECTED_CLIENTS;
    else process.env.IDENTITY_PROTECTED_CLIENTS = before;
  });

  it("refuses to delete a listed app or give it a new secret", () => {
    process.env.IDENTITY_PROTECTED_CLIENTS = "ds-shell, other-app";
    expect(isProtectedClient("ds-shell")).toBe(true);
    expect(isProtectedClient("other-app")).toBe(true);
    expect(() => assertNotProtected("ds-shell", "deleted")).toThrow(
      "ds-shell is a protected app (IDENTITY_PROTECTED_CLIENTS), so it can't be deleted.",
    );
  });

  it("leaves every other app alone, and all of them when none is listed", () => {
    process.env.IDENTITY_PROTECTED_CLIENTS = "ds-shell";
    expect(isProtectedClient("ds-shell-2")).toBe(false);
    expect(() => assertNotProtected("dummy-app", "deleted")).not.toThrow();
    delete process.env.IDENTITY_PROTECTED_CLIENTS;
    expect(isProtectedClient("ds-shell")).toBe(false);
    expect(isProtectedClient("")).toBe(false);
  });
});

describe("discovery document (no DB)", () => {
  it("lists the protocol endpoints under the issuer", () => {
    const doc = buildDiscoveryDocument(ISSUER);
    expect(doc.issuer).toBe(ISSUER);
    expect(doc.authorization_endpoint).toBe(`${ISSUER}/oauth/authorize/`);
    expect(doc.token_endpoint).toBe(`${ISSUER}/oauth/token/`);
    expect(doc.userinfo_endpoint).toBe(`${ISSUER}/oauth/userinfo/`);
    expect(doc.revocation_endpoint).toBe(`${ISSUER}/oauth/revoke/`);
    expect(doc.introspection_endpoint).toBe(`${ISSUER}/oauth/introspect/`);
    expect(doc.end_session_endpoint).toBe(`${ISSUER}/oauth/end-session/`);
    expect(doc.jwks_uri).toBe(`${ISSUER}/.well-known/jwks.json/`);
    expect(doc.code_challenge_methods_supported).toEqual(["S256"]);
    expect(doc.service_documentation).toBe(`${ISSUER}/developers/`);
  });
});

describeDb("OAuth protocol characterization (CC-1280)", () => {
  const suffix = randomUUID().slice(0, 8);
  let userId = "";
  let publicClient: ClientDto;
  let firstPartyClient: ClientDto;

  beforeAll(async () => {
    await db.initialize();
    const user = await User.create({
      userId: randomUUID(),
      email: `oauth-${suffix}@example.com`,
      name: "OAuth Tester",
    });
    userId = user.userId;

    publicClient = await ClientService.create({
      redirectUris: [REDIRECT_URI, "http://localhost:4000/other"],
      name: { en: `Test app ${suffix}` },
      description: { en: "Characterization client" },
      logoUri: "https://example.org/logo.svg",
    });
    firstPartyClient = await ClientService.create({
      redirectUris: [REDIRECT_URI],
      name: { en: `First party ${suffix}` },
      firstParty: true,
    });
  });

  afterAll(async () => {
    // Grants, codes, tokens, URIs and text go with the client (ON DELETE CASCADE).
    await OAuthClient.destroy({
      where: { clientId: [publicClient.clientId, firstPartyClient.clientId] },
    });
    await User.destroy({ where: { userId } });
    await db.close();
  });

  /** Issues a code the way the authorize endpoint does and exchanges it. */
  async function exchange(clientId: string, scope: string) {
    const { verifier, challenge } = pkce();
    const code = await AuthorizationCodeService.issue({
      clientId,
      userId,
      redirectUri: REDIRECT_URI,
      codeChallenge: challenge,
      scope,
      nonce: "n-123",
    });
    await recordGrant(clientId, userId, scope);
    const res = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
      }),
      ctx,
    );
    return { res, code, verifier };
  }

  it("creates a client with several redirect URIs and no secret leak", async () => {
    expect(publicClient.redirectUris).toHaveLength(2);
    expect(publicClient.confidential).toBe(false);
    expect(publicClient.name.en).toContain("Test app");
    expect(firstPartyClient.firstParty).toBe(true);

    const row = await OAuthClient.findByPk(publicClient.clientId);
    // The legacy column holds the first URI.
    expect(row!.redirectURI).toBe(REDIRECT_URI);

    expect(
      await ClientService.findClientByRedirectUri(
        publicClient.clientId,
        "http://localhost:4000/other",
      ),
    ).not.toBeNull();
    expect(
      await ClientService.findClientByRedirectUri(
        publicClient.clientId,
        "http://localhost:4000/nope",
      ),
    ).toBeNull();
  });

  it("keeps the scopes of a grant, adding the ones allowed later", async () => {
    expect(await hasActiveGrant(publicClient.clientId, userId)).toBe(false);
    expect(await grantedScopes(publicClient.clientId, userId)).toBeNull();
    await recordGrant(publicClient.clientId, userId, "openid");
    await recordGrant(publicClient.clientId, userId, "read openid read");
    expect(await hasActiveGrant(publicClient.clientId, userId)).toBe(true);
    expect(await grantedScopes(publicClient.clientId, userId)).toEqual([
      "openid",
      "read",
    ]);
    expect(
      await grantCovers(publicClient.clientId, userId, "read openid"),
    ).toBe(true);
    expect(
      await grantCovers(publicClient.clientId, userId, "openid write"),
    ).toBe(false);
  });

  it("issues a code and exchanges it with PKCE for access, refresh and id tokens", async () => {
    const { res } = await exchange(publicClient.clientId, "openid read");
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.token_type).toBe("Bearer");
    expect(body.refresh_token).toBeTruthy();
    expect(body.id_token).toBeTruthy();

    const claims = verifyAccessToken(body.access_token, {
      issuer: ISSUER,
      audience: ISSUER,
    });
    expect(claims.sub).toBe(userId);
    expect(claims.client_id).toBe(publicClient.clientId);
    expect(claims.scope).toBe("openid read");
  });

  it("rejects a wrong PKCE verifier and spends the code", async () => {
    const { challenge } = pkce();
    const code = await AuthorizationCodeService.issue({
      clientId: publicClient.clientId,
      userId,
      redirectUri: REDIRECT_URI,
      codeChallenge: challenge,
      scope: "read",
    });
    const res = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: publicClient.clientId,
        code_verifier: "not-the-verifier",
      }),
      ctx,
    );
    expect(res.status).toBe(400);
    // As RFC 6749 section 5.2 says, so client libraries can read it.
    expect(await res.json()).toEqual({
      error: "invalid_grant",
      error_description: "PKCE verification failed.",
    });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("answers the token endpoint's other errors with their OAuth codes", async () => {
    const unknownGrant = await tokenRoute(
      formRequest("/oauth/token/", { grant_type: "password" }),
      ctx,
    );
    expect(unknownGrant.status).toBe(400);
    expect((await unknownGrant.json()).error).toBe("unsupported_grant_type");

    const missing = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "authorization_code",
        client_id: publicClient.clientId,
      }),
      ctx,
    );
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toBe("invalid_request");

    const app = await ClientService.create({
      redirectUris: [REDIRECT_URI],
      name: { en: `Secret app ${suffix}` },
      secret: "a-secret-of-at-least-sixteen",
    });
    try {
      const wrongSecret = await tokenRoute(
        new Request(`${ISSUER}/oauth/token/`, {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${Buffer.from(`${app.clientId}:not-it`).toString("base64")}`,
          },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: "whatever",
          }).toString(),
        }),
        ctx,
      );
      expect(wrongSecret.status).toBe(401);
      expect((await wrongSecret.json()).error).toBe("invalid_client");
      expect(wrongSecret.headers.get("www-authenticate")).toContain("Basic");
    } finally {
      await ClientService.delete(app.clientId);
    }
  });

  it("answers userinfo errors with a Bearer challenge (RFC 6750)", async () => {
    const call = (authorization?: string) =>
      userinfoRoute(
        new Request(`${ISSUER}/oauth/userinfo/`, {
          headers: authorization ? { authorization } : {},
        }),
        ctx,
      );

    const none = await call();
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toBe(
      'Bearer realm="OpenEarth Identity"',
    );

    const bad = await call("Bearer not-a-token");
    expect(bad.status).toBe(401);
    expect((await bad.json()).error).toBe("invalid_token");
    expect(bad.headers.get("www-authenticate")).toContain(
      'error="invalid_token"',
    );

    const noOpenid = signOAuthToken(
      OAuthTokenType.Access,
      { client_id: publicClient.clientId, scope: "read" },
      { expiresIn: 60, issuer: ISSUER, audience: ISSUER, subject: userId },
    );
    const scoped = await call(`Bearer ${noOpenid}`);
    expect(scoped.status).toBe(403);
    expect((await scoped.json()).error).toBe("insufficient_scope");

    const good = signOAuthToken(
      OAuthTokenType.Access,
      { client_id: publicClient.clientId, scope: "openid" },
      { expiresIn: 60, issuer: ISSUER, audience: ISSUER, subject: userId },
    );
    const ok = await call(`Bearer ${good}`);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({
      sub: userId,
      email: `oauth-${suffix}@example.com`,
      name: "OAuth Tester",
    });
  });

  it("rotates refresh tokens and revokes the family when one is reused", async () => {
    const { res } = await exchange(publicClient.clientId, "read");
    const first = await res.json();

    const rotated = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "refresh_token",
        refresh_token: first.refresh_token,
        client_id: publicClient.clientId,
      }),
      ctx,
    );
    expect(rotated.status).toBe(200);
    const second = await rotated.json();
    expect(second.refresh_token).not.toBe(first.refresh_token);

    // Presenting the used token again is a replay: the family is revoked.
    const replay = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "refresh_token",
        refresh_token: first.refresh_token,
        client_id: publicClient.clientId,
      }),
      ctx,
    );
    expect(replay.status).toBe(400);
    expect((await replay.json()).error).toBe("invalid_grant");

    const afterRevoke = await tokenRoute(
      formRequest("/oauth/token/", {
        grant_type: "refresh_token",
        refresh_token: second.refresh_token,
        client_id: publicClient.clientId,
      }),
      ctx,
    );
    expect(afterRevoke.status).toBe(400);
  });

  it("revokes the refresh-token family through the revoke endpoint", async () => {
    const { res } = await exchange(publicClient.clientId, "read");
    const tokens = await res.json();

    const revoked = await revokeRoute(
      formRequest("/oauth/revoke/", {
        token: tokens.refresh_token,
        client_id: publicClient.clientId,
      }),
      ctx,
    );
    expect(revoked.status).toBe(200);

    await expect(
      RefreshTokenService.rotate({
        token: tokens.refresh_token,
        clientId: publicClient.clientId,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("revokes the tokens of a code that is replayed", async () => {
    const { res, code, verifier } = await exchange(
      publicClient.clientId,
      "read",
    );
    const tokens = await res.json();

    // The code reserved the family its refresh token belongs to.
    const row = await AuthorizationCode.findByPk(sha256Hex(code));
    expect(row!.familyId).toBeTruthy();
    expect(
      await RefreshToken.count({ where: { familyId: row!.familyId! } }),
    ).toBe(1);

    await expect(
      AuthorizationCodeService.redeem({
        code,
        clientId: publicClient.clientId,
        redirectUri: REDIRECT_URI,
        codeVerifier: verifier,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      RefreshTokenService.rotate({
        token: tokens.refresh_token,
        clientId: publicClient.clientId,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("keeps a client's logo for the sign-in pages", async () => {
    expect((await ClientService.get(publicClient.clientId))!.logoUri).toBe(
      "https://example.org/logo.svg",
    );
    expect(firstPartyClient.logoUri).toBeNull();
  });

  it("lets an admin change a client's text, logo and URIs, keeping its id", async () => {
    const app = await ClientService.create({
      redirectUris: ["http://localhost:4100/a"],
      name: { en: "Before", pt: "Antes" },
      description: { en: "Old" },
      logoUri: "https://example.org/old.svg",
    });
    try {
      const after = await ClientService.update(app.clientId, {
        name: { en: "After" },
        description: { en: "" },
        logoUri: null,
        redirectUris: ["http://localhost:4100/b", "http://localhost:4100/b"],
        firstParty: true,
      });
      expect(after).toMatchObject({
        clientId: app.clientId,
        name: { en: "After", pt: "Antes" },
        description: {},
        logoUri: null,
        redirectUris: ["http://localhost:4100/b"],
        firstParty: true,
      });
      expect((await OAuthClient.findByPk(app.clientId))!.redirectURI).toBe(
        "http://localhost:4100/b",
      );
      // A field left out stays as it is.
      const same = await ClientService.update(app.clientId, { firstParty: false });
      expect(same).toMatchObject({ name: { en: "After" }, firstParty: false });
      await expect(
        ClientService.update(app.clientId, { redirectUris: [] }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(
        await ClientService.update("no-such-client", { firstParty: true }),
      ).toBeNull();
    } finally {
      await ClientService.delete(app.clientId);
    }
  });

  it("gives a client a new secret that replaces the old one", async () => {
    const app = await ClientService.create({
      redirectUris: ["http://localhost:4100/a"],
      name: { en: "Secret test" },
      secret: "an-old-secret-of-sixteen-chars",
    });
    const basic = (secret: string) =>
      new Request("http://localhost/oauth/token", {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${app.clientId}:${secret}`).toString("base64")}`,
        },
      });
    try {
      const secret = await ClientService.newSecret(app.clientId);
      expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
      await expect(
        authenticateClient(basic(secret!), undefined),
      ).resolves.toBeTruthy();
      await expect(
        authenticateClient(basic("an-old-secret-of-sixteen-chars"), undefined),
      ).rejects.toMatchObject({ statusCode: 401 });
      expect((await ClientService.get(app.clientId))!.confidential).toBe(true);
      expect(await ClientService.newSecret("no-such-client")).toBeNull();
    } finally {
      await ClientService.delete(app.clientId);
    }
  });

  describe("authorization decisions", () => {
    const { challenge } = pkce();
    const base = {
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "openid",
      state: "xyz",
      code_challenge: challenge,
      code_challenge_method: "S256",
    };

    async function decide(
      clientId: string,
      session: string | null,
      extra: Record<string, string> = {},
    ) {
      const validated = await AuthorizationService.validateAuthorizeRequest({
        ...base,
        client_id: clientId,
        ...extra,
      });
      if ("redirectUrl" in validated) return validated;
      return AuthorizationService.decide(
        validated,
        session,
        "/oauth/authorize/?x=1",
        "x=1",
      );
    }

    it("refuses an unregistered redirect URI without redirecting", async () => {
      await expect(
        decide(publicClient.clientId, null, {
          redirect_uri: "http://evil.example/cb",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("redirects a request without PKCE back to the client with an error", async () => {
      const result = await decide(publicClient.clientId, null, {
        code_challenge_method: "plain",
      });
      expect(result.redirectUrl).toContain("error=invalid_request");
      expect(result.redirectUrl).toContain("state=xyz");
    });

    it("sends a signed-out user to login, or answers login_required for prompt=none", async () => {
      const login = await decide(publicClient.clientId, null);
      expect(login.redirectUrl).toMatch(/^\/login\/\?returnTo=/);

      const silent = await decide(publicClient.clientId, null, {
        prompt: "none",
      });
      expect(silent.redirectUrl).toContain("error=login_required");
    });

    it("sends a new user of a third-party client to consent", async () => {
      // Use a client the user has not agreed to yet.
      const fresh = await ClientService.create({
        redirectUris: [REDIRECT_URI],
        name: { en: `Fresh ${suffix}` },
      });
      try {
        const consent = await decide(fresh.clientId, userId);
        expect(consent.redirectUrl).toBe("/consent/?x=1");

        const silent = await decide(fresh.clientId, userId, {
          prompt: "none",
        });
        expect(silent.redirectUrl).toContain("error=consent_required");
      } finally {
        await ClientService.delete(fresh.clientId);
      }
    });

    it("asks again when an app wants a scope the person never allowed it", async () => {
      const app = await ClientService.create({
        redirectUris: [REDIRECT_URI],
        name: { en: `Scopes ${suffix}` },
      });
      try {
        await recordGrant(app.clientId, userId, "openid");
        const more = await decide(app.clientId, userId, {
          scope: "openid read",
        });
        expect(more.redirectUrl).toBe("/consent/?x=1");

        // Allowing it on the consent page records it with the rest.
        const validated = await AuthorizationService.validateAuthorizeRequest({
          ...base,
          client_id: app.clientId,
          scope: "openid read",
        });
        if ("redirectUrl" in validated) throw new Error("request refused");
        await AuthorizationService.issueCode(validated, userId);
        expect(await grantedScopes(app.clientId, userId)).toEqual([
          "openid",
          "read",
        ]);

        const allowed = await decide(app.clientId, userId, {
          scope: "read",
          prompt: "none",
        });
        expect(allowed.redirectUrl).toContain(`${REDIRECT_URI}?code=`);

        const write = await decide(app.clientId, userId, {
          scope: "openid read write",
          prompt: "none",
        });
        expect(write.redirectUrl).toContain("error=consent_required");
      } finally {
        await ClientService.delete(app.clientId);
      }
    });

    it("issues a code at once for a first-party client or an existing grant", async () => {
      const firstParty = await decide(firstPartyClient.clientId, userId);
      expect(firstParty.redirectUrl).toContain(`${REDIRECT_URI}?code=`);
      expect(firstParty.redirectUrl).toContain("state=xyz");
      expect(await hasActiveGrant(firstPartyClient.clientId, userId)).toBe(
        true,
      );

      const granted = await decide(publicClient.clientId, userId, {
        prompt: "none",
      });
      expect(granted.redirectUrl).toContain(`${REDIRECT_URI}?code=`);
    });
  });
});
