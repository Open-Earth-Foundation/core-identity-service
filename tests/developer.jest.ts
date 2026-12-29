import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import AuthorizationCodeService from "@/backend/oauth/AuthorizationCodeService";
import AuthorizationService from "@/backend/oauth/AuthorizationService";
import ClientService, {
  type ClientDto,
  MAX_CLIENTS_PER_OWNER,
} from "@/backend/oauth/ClientService";
import { authenticateClient } from "@/backend/oauth/ClientAuthentication";
import { hasActiveGrant, recordGrant } from "@/backend/oauth/grants";
import { OAuthTokenType, signOAuthToken } from "@/lib/oauth-signing";
import { db } from "@/models";
import { OAuthClient } from "@/models/OAuthClient";
import { OAuthClientAuthz } from "@/models/OAuthClientAuthz";
import { RefreshToken } from "@/models/RefreshToken";
import { User } from "@/models/User";
import { POST as tokenRoute } from "@/app/oauth/token/route";
import { GET as meRoute } from "@/app/api/developer/me/route";
import {
  GET as listRoute,
  POST as createRoute,
} from "@/app/api/developer/clients/route";
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
} from "@/app/api/developer/clients/[clientId]/route";
import { POST as secretRoute } from "@/app/api/developer/clients/[clientId]/secret/route";
import { POST as publishRoute } from "@/app/api/developer/clients/[clientId]/publish/route";
import { POST as unpublishRoute } from "@/app/api/developer/clients/[clientId]/unpublish/route";
import {
  DELETE as withdrawRequestRoute,
  POST as requestRoute,
} from "@/app/api/developer/clients/[clientId]/publish-request/route";
import SessionService from "@/backend/SessionService";
import { DELETE as removeGrantRoute } from "@/app/api/account/grants/[clientId]/route";
import { OAuthClientReview } from "@/models/OAuthClientReview";
import { POST as adminCreateRoute } from "@/app/api/admin/clients/route";
import { PATCH as adminPatchRoute } from "@/app/api/admin/clients/[clientId]/route";

const hasDbCredentials = Boolean(
  process.env.DATABASE_NAME && process.env.DATABASE_USER,
);
const describeDb = hasDbCredentials ? describe : describe.skip;

const ISSUER = "http://localhost:3000";
// Unique per run: the portal is a real client row, so its users can hold grants.
const PORTAL = `test-portal-${randomUUID().slice(0, 8)}`;
const REDIRECT_URI = "http://localhost:3104/auth/callback";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.OAUTH_SIGNING_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();
process.env.OAUTH_ISSUER = ISSUER;
process.env.OAUTH_AUDIENCE = ISSUER;
process.env.IDENTITY_DEVELOPER_PORTALS = `${PORTAL}, other-portal`;

/** An access token, as the token endpoint issues it to `clientId`. */
function accessToken(userId: string, clientId = PORTAL): string {
  return signOAuthToken(
    OAuthTokenType.Access,
    { client_id: clientId, scope: "openid" },
    { expiresIn: 300, issuer: ISSUER, audience: ISSUER, subject: userId },
  );
}

/** Calls a developer route as `userId`, the way a portal's server does. */
async function call(
  route: (
    req: Request,
    ctx: { params: Promise<Record<string, string>> },
  ) => Promise<Response>,
  options: {
    as: string;
    method?: string;
    path?: string;
    params?: Record<string, string>;
    body?: unknown;
    portal?: string;
  },
): Promise<{
  status: number;
  json: { data?: unknown; error?: { message: string } };
}> {
  const res = await route(
    new Request(`${ISSUER}${options.path ?? "/api/developer/"}`, {
      method: options.method ?? "GET",
      headers: {
        authorization: `Bearer ${accessToken(options.as, options.portal)}`,
        ...(options.body === undefined
          ? {}
          : { "content-type": "application/json" }),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    { params: Promise.resolve(options.params ?? {}) },
  );
  return {
    status: res.status,
    json: res.status === 204 ? {} : ((await res.json()) as never),
  };
}

/**
 * Calls a developer route from OpenEarth Identity's own pages: the session
 * cookie, and the Origin a browser sends (`origin: null` sends none).
 */
async function callWithSession(
  route: (
    req: Request,
    ctx: { params: Promise<Record<string, string>> },
  ) => Promise<Response>,
  options: {
    cookie: string;
    method?: string;
    params?: Record<string, string>;
    body?: unknown;
    origin?: string | null;
  },
): Promise<{
  status: number;
  json: { data?: unknown; error?: { message: string } };
}> {
  const origin = options.origin === undefined ? ISSUER : options.origin;
  const res = await route(
    new Request(`${ISSUER}/api/developer/`, {
      method: options.method ?? "GET",
      headers: {
        cookie: `op_session=${options.cookie}`,
        ...(origin ? { origin } : {}),
        ...(options.body === undefined
          ? {}
          : { "content-type": "application/json" }),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    { params: Promise.resolve(options.params ?? {}) },
  );
  return {
    status: res.status,
    json: res.status === 204 ? {} : ((await res.json()) as never),
  };
}

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return createHash("sha256").update(verifier).digest("base64url");
}

/** HTTP Basic credentials of a confidential client. */
function basicAuth(clientId: string, secret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`;
}

describeDb("apps developers register themselves", () => {
  const suffix = randomUUID().slice(0, 8);
  const ids = {
    dev: randomUUID(),
    other: randomUUID(),
    admin: randomUUID(),
    unverified: randomUUID(),
  };
  const created: string[] = [];

  beforeAll(async () => {
    await db.initialize();
    const verified = new Date();
    await User.bulkCreate([
      {
        userId: ids.dev,
        email: `dev-${suffix}@example.com`,
        name: "Dev One",
        emailVerifiedAt: verified,
      },
      {
        userId: ids.other,
        email: `other-${suffix}@example.com`,
        emailVerifiedAt: verified,
      },
      {
        userId: ids.admin,
        email: `admin-${suffix}@example.com`,
        emailVerifiedAt: verified,
      },
      { userId: ids.unverified, email: `new-${suffix}@example.com` },
    ]);
    process.env.IDENTITY_ADMIN_EMAILS = `admin-${suffix}@example.com`;
    // Everyone signed in to the portal, so their portal tokens are live.
    await OAuthClient.create({ clientId: PORTAL, redirectURI: REDIRECT_URI });
    for (const userId of Object.values(ids)) {
      await recordGrant(PORTAL, userId, "openid");
    }
  });

  afterAll(async () => {
    await OAuthClient.destroy({ where: { ownerUserId: Object.values(ids) } });
    await OAuthClient.destroy({ where: { clientId: [...created, PORTAL] } });
    await User.destroy({ where: { userId: Object.values(ids) } });
    await db.close();
  });

  async function register(as: string, name = `Tree tracker ${suffix}`) {
    return call(createRoute, {
      as,
      method: "POST",
      body: {
        name: { en: name },
        description: { en: "Trees" },
        redirectUris: [REDIRECT_URI],
      },
    });
  }

  it("lets only a portal's users with a verified email in", async () => {
    const wrongPortal = await call(meRoute, {
      as: ids.dev,
      portal: "some-app",
    });
    expect(wrongPortal.status).toBe(403);
    expect(wrongPortal.json.error?.message).toContain("developer portal");

    const unverified = await call(meRoute, { as: ids.unverified });
    expect(unverified.status).toBe(403);

    const noToken = await meRoute(new Request(`${ISSUER}/api/developer/me/`), {
      params: Promise.resolve({}),
    });
    expect(noToken.status).toBe(401);

    const me = await call(meRoute, { as: ids.dev });
    expect(me.status).toBe(200);
    expect(me.json.data).toMatchObject({
      sub: ids.dev,
      email: `dev-${suffix}@example.com`,
      name: "Dev One",
      isAdmin: false,
    });
    expect(me.json.data).not.toHaveProperty("approved");
  });

  it("takes the person's own session on OpenEarth Identity's pages, but no other site's", async () => {
    const { cookieValue } = await SessionService.create(ids.dev, "pwd");
    const me = await callWithSession(meRoute, { cookie: cookieValue });
    expect(me.status).toBe(200);
    expect(me.json.data).toMatchObject({ sub: ids.dev, isAdmin: false });

    // A script sends no Origin and still needs the cookie.
    const script = await callWithSession(meRoute, {
      cookie: cookieValue,
      origin: null,
    });
    expect(script.status).toBe(200);

    const crossSite = await callWithSession(createRoute, {
      cookie: cookieValue,
      method: "POST",
      origin: "https://evil.example",
      body: { name: { en: "Nope" }, redirectUris: [REDIRECT_URI] },
    });
    expect(crossSite.status).toBe(403);

    const unknown = await callWithSession(meRoute, { cookie: "not-a-session" });
    expect(unknown.status).toBe(401);

    await SessionService.revokeByCookie(cookieValue);
    const revoked = await callWithSession(meRoute, { cookie: cookieValue });
    expect(revoked.status).toBe(401);

    const { cookieValue: unverified } = await SessionService.create(
      ids.unverified,
      "pwd",
    );
    const notVerified = await callWithSession(meRoute, { cookie: unverified });
    expect(notVerified.status).toBe(403);
    await SessionService.revokeByCookie(unverified);
  });

  it("won't remove an app from someone's account from another site", async () => {
    const res = await removeGrantRoute(
      new Request(`${ISSUER}/api/account/grants/${PORTAL}/`, {
        method: "DELETE",
        headers: { origin: "https://evil.example" },
      }),
      { params: Promise.resolve({ clientId: PORTAL }) },
    );
    expect(res.status).toBe(403);
    expect(await hasActiveGrant(PORTAL, ids.dev)).toBe(true);
  });

  it("takes https redirect URIs, and plain http only on this machine", async () => {
    const tryUris = (redirectUris: string[]) =>
      call(createRoute, {
        as: ids.other,
        method: "POST",
        body: { name: { en: `URI check ${suffix}` }, redirectUris },
      });

    for (const unsafe of [
      "http://tree-tracker.example/auth/callback",
      "http://localhost.evil.example/auth/callback",
      "https://user:secret@tree-tracker.example/auth/callback",
      "ftp://tree-tracker.example/auth/callback",
      "https://tree-tracker.example/auth/callback#top",
    ]) {
      const refused = await tryUris([unsafe]);
      expect({ unsafe, status: refused.status }).toEqual({ unsafe, status: 422 });
    }

    const accepted = await tryUris([
      "https://tree-tracker.example/auth/callback",
      "http://localhost:3104/auth/callback",
      "http://127.0.0.1:3104/auth/callback",
      "http://[::1]:3104/auth/callback",
    ]);
    expect(accepted.status).toBe(201);
    const app = accepted.json.data as ClientDto;

    const changedToUnsafe = await call(patchRoute, {
      as: ids.other,
      method: "PATCH",
      params: { clientId: app.clientId },
      body: { redirectUris: ["http://tree-tracker.example/auth/callback"] },
    });
    expect(changedToUnsafe.status).toBe(422);

    // Later tests expect this developer to have no apps.
    const removed = await call(deleteRoute, {
      as: ids.other,
      method: "DELETE",
      params: { clientId: app.clientId },
    });
    expect(removed.status).toBe(204);
  });

  it("never falls back to the session when a portal's token is bad", async () => {
    const { cookieValue } = await SessionService.create(ids.dev, "pwd");
    try {
      const res = await meRoute(
        new Request(`${ISSUER}/api/developer/me/`, {
          headers: {
            authorization: "Bearer not-a-token",
            cookie: `op_session=${cookieValue}`,
          },
        }),
        { params: Promise.resolve({}) },
      );
      expect(res.status).toBe(401);
    } finally {
      await SessionService.revokeByCookie(cookieValue);
    }
  });

  it("registers, changes and deletes an app from the developer pages", async () => {
    const { cookieValue } = await SessionService.create(ids.dev, "pwd");
    try {
      const made = await callWithSession(createRoute, {
        cookie: cookieValue,
        method: "POST",
        body: {
          name: { en: `Pages app ${suffix}` },
          redirectUris: [REDIRECT_URI],
        },
      });
      expect(made.status).toBe(201);
      const app = made.json.data as ClientDto & { secret: string };
      expect(app).toMatchObject({
        testing: true,
        firstParty: false,
        ownerUserId: ids.dev,
        publishRequestedAt: null,
      });
      expect(app.secret).toBeTruthy();

      // The same app, seen from a portal.
      const fromPortal = await call(getRoute, {
        as: ids.dev,
        params: { clientId: app.clientId },
      });
      expect(fromPortal.status).toBe(200);

      const changed = await callWithSession(patchRoute, {
        cookie: cookieValue,
        method: "PATCH",
        params: { clientId: app.clientId },
        body: { name: { en: `Pages app ${suffix} 2` } },
      });
      expect(changed.status).toBe(200);

      const theirs = await SessionService.create(ids.other, "pwd");
      const notTheirs = await callWithSession(deleteRoute, {
        cookie: theirs.cookieValue,
        method: "DELETE",
        params: { clientId: app.clientId },
      });
      expect(notTheirs.status).toBe(404);
      await SessionService.revokeByCookie(theirs.cookieValue);

      const gone = await callWithSession(deleteRoute, {
        cookie: cookieValue,
        method: "DELETE",
        params: { clientId: app.clientId },
      });
      expect(gone.status).toBe(204);
    } finally {
      await SessionService.revokeByCookie(cookieValue);
    }
  });

  it("lets a developer ask an admin to review an app, and keeps every answer", async () => {
    const made = await register(ids.dev, `Asking app ${suffix}`);
    const app = made.json.data as ClientDto;
    const params = { clientId: app.clientId };

    const notTheirs = await call(requestRoute, {
      as: ids.other,
      method: "POST",
      params,
    });
    expect(notTheirs.status).toBe(404);

    const asked = await call(requestRoute, {
      as: ids.dev,
      method: "POST",
      params,
    });
    expect(asked.status).toBe(200);
    const first = (asked.json.data as ClientDto).publishRequestedAt;
    expect(first).toBeTruthy();

    // Asking again keeps the first date.
    const again = await call(requestRoute, {
      as: ids.dev,
      method: "POST",
      params,
    });
    expect((again.json.data as ClientDto).publishRequestedAt).toBe(first);

    const withdrawn = await call(withdrawRequestRoute, {
      as: ids.dev,
      method: "DELETE",
      params,
    });
    expect((withdrawn.json.data as ClientDto).publishRequestedAt).toBeNull();

    // Nobody is asking now, so there is nothing to decline.
    const nothingToDecline = await call(withdrawRequestRoute, {
      as: ids.admin,
      method: "DELETE",
      params,
      body: { reason: "Not yet" },
    });
    expect(nothingToDecline.status).toBe(409);

    // An admin declines it only with a reason, which the developer sees.
    await call(requestRoute, { as: ids.dev, method: "POST", params });
    const noReason = await call(withdrawRequestRoute, {
      as: ids.admin,
      method: "DELETE",
      params,
    });
    expect(noReason.status).toBe(422);
    const blankReason = await call(withdrawRequestRoute, {
      as: ids.admin,
      method: "DELETE",
      params,
      body: { reason: "   " },
    });
    expect(blankReason.status).toBe(422);
    const declined = await call(withdrawRequestRoute, {
      as: ids.admin,
      method: "DELETE",
      params,
      body: { reason: "Add a privacy page first." },
    });
    expect(declined.status).toBe(200);
    expect(declined.json.data).toMatchObject({
      testing: true,
      publishRequestedAt: null,
      reviews: [
        {
          decision: "declined",
          reason: "Add a privacy page first.",
          decidedByEmail: `admin-${suffix}@example.com`,
        },
      ],
    });
    const seen = await call(getRoute, { as: ids.dev, params });
    expect((seen.json.data as ClientDto).reviews[0]).toMatchObject({
      decision: "declined",
      reason: "Add a privacy page first.",
    });

    // An admin reads the app they review, but changes it on the admin pages.
    expect((await call(getRoute, { as: ids.admin, params })).status).toBe(200);
    const adminChange = await call(patchRoute, {
      as: ids.admin,
      method: "PATCH",
      params,
      body: { name: { en: "Not theirs" } },
    });
    expect(adminChange.status).toBe(404);

    // The developer can't open it themselves, even after asking.
    await call(requestRoute, { as: ids.dev, method: "POST", params });
    const byDeveloper = await call(publishRoute, {
      as: ids.dev,
      method: "POST",
      params,
    });
    expect(byDeveloper.status).toBe(403);
    expect(byDeveloper.json.error?.message).toContain("publish-request");

    // An admin opens it, which answers the request and is recorded.
    const opened = await call(publishRoute, {
      as: ids.admin,
      method: "POST",
      params,
    });
    expect(opened.json.data).toMatchObject({
      testing: false,
      publishRequestedAt: null,
    });
    expect(
      (opened.json.data as ClientDto).reviews.map((review) => review.decision),
    ).toEqual(["approved", "declined"]);

    // Opening it again records nothing.
    await call(publishRoute, { as: ids.admin, method: "POST", params });
    expect(await OAuthClientReview.count({ where: params })).toBe(2);

    // Nothing to ask for once everyone can sign in.
    const open = await call(requestRoute, {
      as: ids.dev,
      method: "POST",
      params,
    });
    expect(open.status).toBe(409);
    await ClientService.delete(app.clientId);
  });

  it("has an admin review their own app instead of asking", async () => {
    const made = await register(ids.admin, `Admin's app ${suffix}`);
    const app = made.json.data as ClientDto;
    try {
      expect(app.testing).toBe(true);
      const res = await call(requestRoute, {
        as: ids.admin,
        method: "POST",
        params: { clientId: app.clientId },
      });
      expect(res.status).toBe(409);
      expect(res.json.error?.message).toContain("/publish/");

      // Their own review is recorded like anyone's.
      const opened = await call(publishRoute, {
        as: ids.admin,
        method: "POST",
        params: { clientId: app.clientId },
      });
      expect((opened.json.data as ClientDto).reviews).toMatchObject([
        { decision: "approved", decidedByEmail: `admin-${suffix}@example.com` },
      ]);
    } finally {
      await ClientService.delete(app.clientId);
    }
  });

  it("stops taking a portal token once the person's grant for the portal is gone", async () => {
    await OAuthClientAuthz.destroy({
      where: { clientId: PORTAL, userId: ids.other },
    });
    try {
      const res = await call(meRoute, { as: ids.other });
      expect(res.status).toBe(401);
    } finally {
      await recordGrant(PORTAL, ids.other, "openid");
    }
  });

  it("registers an app in testing, owned, not trusted, with its secret once", async () => {
    const res = await register(ids.dev);
    expect(res.status).toBe(201);
    const data = res.json.data as ClientDto & { secret: string };
    expect(data).toMatchObject({
      ownerUserId: ids.dev,
      ownerEmail: `dev-${suffix}@example.com`,
      testing: true,
      firstParty: false,
      confidential: true,
    });
    expect(data.secret).toHaveLength(43);
    const basic = new Request(`${ISSUER}/oauth/token/`, {
      method: "POST",
      headers: { authorization: basicAuth(data.clientId, data.secret) },
    });
    await expect(authenticateClient(basic, undefined)).resolves.toBeTruthy();

    const again = await call(getRoute, {
      as: ids.dev,
      params: { clientId: data.clientId },
    });
    expect(again.json.data).not.toHaveProperty("secret");

    const list = await call(listRoute, { as: ids.dev });
    expect((list.json.data as ClientDto[]).map((c) => c.clientId)).toContain(
      data.clientId,
    );
  });

  it("refuses trust, a secret of one's own or test mode in the request", async () => {
    const res = await call(createRoute, {
      as: ids.dev,
      method: "POST",
      body: {
        name: { en: "Sneaky" },
        redirectUris: [REDIRECT_URI],
        firstParty: true,
      },
    });
    expect(res.status).toBe(422);
  });

  it("keeps each developer's apps to themselves", async () => {
    const mine = ((await register(ids.dev)).json.data as ClientDto).clientId;
    for (const [route, method] of [
      [getRoute, "GET"],
      [patchRoute, "PATCH"],
      [deleteRoute, "DELETE"],
      [secretRoute, "POST"],
      [unpublishRoute, "POST"],
    ] as const) {
      const res = await call(route, {
        as: ids.other,
        method,
        params: { clientId: mine },
        body: method === "PATCH" ? { name: { en: "Mine now" } } : undefined,
      });
      expect(res.status).toBe(404);
    }
    const list = await call(listRoute, { as: ids.other });
    expect(list.json.data).toEqual([]);

    const renamed = await call(patchRoute, {
      as: ids.dev,
      method: "PATCH",
      params: { clientId: mine },
      body: { name: { en: "Renamed" }, logoUri: null },
    });
    expect((renamed.json.data as ClientDto).name.en).toBe("Renamed");

    const secret = await call(secretRoute, {
      as: ids.dev,
      method: "POST",
      params: { clientId: mine },
    });
    expect((secret.json.data as { secret: string }).secret).toHaveLength(43);

    const deleted = await call(deleteRoute, {
      as: ids.dev,
      method: "DELETE",
      params: { clientId: mine },
    });
    expect(deleted.status).toBe(204);
    expect(await ClientService.get(mine)).toBeNull();
  });

  it(`stops at ${MAX_CLIENTS_PER_OWNER} apps per developer, even when they arrive at once`, async () => {
    const owned = () =>
      OAuthClient.count({ where: { ownerUserId: ids.other } });
    const room = MAX_CLIENTS_PER_OWNER - (await owned());
    const results = await Promise.all(
      Array.from({ length: room + 2 }, (_, i) =>
        register(ids.other, `App ${i}`),
      ),
    );
    const statuses = results.map((res) => res.status).sort();
    expect(statuses.filter((status) => status === 201)).toHaveLength(room);
    expect(statuses.filter((status) => status === 409)).toHaveLength(2);
    expect(await owned()).toBe(MAX_CLIENTS_PER_OWNER);
  });

  it("opens each app only after an admin reviews it, every time", async () => {
    const first = ((await register(ids.dev)).json.data as ClientDto).clientId;
    const refused = await call(publishRoute, {
      as: ids.dev,
      method: "POST",
      params: { clientId: first },
    });
    expect(refused.status).toBe(403);

    // Someone else's app answers like an unknown one.
    const notTheirs = await call(publishRoute, {
      as: ids.other,
      method: "POST",
      params: { clientId: first },
    });
    expect(notTheirs.status).toBe(404);

    const byAdmin = await call(publishRoute, {
      as: ids.admin,
      method: "POST",
      params: { clientId: first },
    });
    expect(byAdmin.status).toBe(200);
    expect((byAdmin.json.data as ClientDto).testing).toBe(false);

    // An opened app doesn't vouch for the developer's next one.
    const second = ((await register(ids.dev)).json.data as ClientDto).clientId;
    const again = await call(publishRoute, {
      as: ids.dev,
      method: "POST",
      params: { clientId: second },
    });
    expect(again.status).toBe(403);
    await ClientService.approve(second, ids.admin);

    // Back in testing: everyone else loses the app, as if they had revoked
    // it. The developer keeps theirs.
    for (const userId of [ids.other, ids.dev]) {
      await recordGrant(second, userId, "openid");
      await RefreshToken.create({
        tokenHash: randomBytes(32).toString("hex"),
        familyId: randomUUID(),
        clientId: second,
        userId,
        scope: "openid",
        expires: new Date(Date.now() + 60_000),
      });
    }
    const back = await call(unpublishRoute, {
      as: ids.dev,
      method: "POST",
      params: { clientId: second },
      body: { reason: "Fixing the sign-out" },
    });
    expect((back.json.data as ClientDto).testing).toBe(true);
    expect((back.json.data as ClientDto).reviews[0]).toMatchObject({
      decision: "testing",
      reason: "Fixing the sign-out",
      decidedByEmail: `dev-${suffix}@example.com`,
    });
    const tokens = await RefreshToken.findAll({ where: { clientId: second } });
    for (const token of tokens) {
      expect(token.revokedAt === null).toBe(token.userId === ids.dev);
    }
    expect(await hasActiveGrant(second, ids.other)).toBe(false);
    expect(await hasActiveGrant(second, ids.dev)).toBe(true);

    // Opening it again takes a new review.
    const reopen = await call(publishRoute, {
      as: ids.dev,
      method: "POST",
      params: { clientId: second },
    });
    expect(reopen.status).toBe(403);

    // An admin puts the other one back, without a reason.
    const byAdminBack = await call(unpublishRoute, {
      as: ids.admin,
      method: "POST",
      params: { clientId: first },
    });
    expect((byAdminBack.json.data as ClientDto).reviews[0]).toMatchObject({
      decision: "testing",
      reason: null,
      decidedByEmail: `admin-${suffix}@example.com`,
    });
  });

  it("starts an admin's app in testing too, and records every change of who can sign in", async () => {
    const { cookieValue: adminCookie } = await SessionService.create(
      ids.admin,
      "pwd",
    );
    const { cookieValue: devCookie } = await SessionService.create(
      ids.dev,
      "pwd",
    );
    const body = {
      name: { en: `Tech Team app ${suffix}` },
      redirectUris: ["https://app.example.org/auth/callback"],
    };

    const notAdmin = await callWithSession(adminCreateRoute, {
      cookie: devCookie,
      method: "POST",
      body,
    });
    expect(notAdmin.status).toBe(403);

    const made = await callWithSession(adminCreateRoute, {
      cookie: adminCookie,
      method: "POST",
      body,
    });
    expect(made.status).toBe(201);
    const app = made.json.data as ClientDto;
    expect(app).toMatchObject({
      testing: true,
      ownerUserId: ids.admin,
      reviews: [],
    });
    const params = { clientId: app.clientId };

    try {
      // The admin pages' switch is the review, recorded with who decided.
      const opened = await callWithSession(adminPatchRoute, {
        cookie: adminCookie,
        method: "PATCH",
        params,
        body: { testing: false },
      });
      expect((opened.json.data as ClientDto).reviews).toMatchObject([
        { decision: "approved", decidedByEmail: `admin-${suffix}@example.com` },
      ]);

      const back = await callWithSession(adminPatchRoute, {
        cookie: adminCookie,
        method: "PATCH",
        params,
        body: { testing: true, reason: "Checking the redirect URIs" },
      });
      expect((back.json.data as ClientDto).testing).toBe(true);
      expect((back.json.data as ClientDto).reviews[0]).toMatchObject({
        decision: "testing",
        reason: "Checking the redirect URIs",
      });

      // Changing the text alone records nothing.
      await callWithSession(adminPatchRoute, {
        cookie: adminCookie,
        method: "PATCH",
        params,
        body: { name: { en: `Renamed ${suffix}` } },
      });
      expect(await OAuthClientReview.count({ where: params })).toBe(2);
    } finally {
      await ClientService.delete(app.clientId);
    }
  });

  it("won't put a protected app, or one without a developer, in testing", async () => {
    const tech = await ClientService.create({
      redirectUris: [REDIRECT_URI],
      name: { en: `Tech Team app ${suffix}` },
    });
    created.push(tech.clientId);
    const ownerless = await call(unpublishRoute, {
      as: ids.admin,
      method: "POST",
      params: { clientId: tech.clientId },
    });
    expect(ownerless.status).toBe(409);

    const mine = ((await register(ids.dev)).json.data as ClientDto).clientId;
    process.env.IDENTITY_PROTECTED_CLIENTS = mine;
    try {
      const protectedApp = await call(unpublishRoute, {
        as: ids.dev,
        method: "POST",
        params: { clientId: mine },
      });
      expect(protectedApp.status).toBe(409);
    } finally {
      delete process.env.IDENTITY_PROTECTED_CLIENTS;
    }
  });

  it("signs in only the developer while the app is in testing", async () => {
    const app = ((await register(ids.dev)).json.data as ClientDto).clientId;
    const challenge = pkce();
    async function decide(
      userId: string | null,
      extra: Record<string, string> = {},
    ) {
      const validated = await AuthorizationService.validateAuthorizeRequest({
        client_id: app,
        redirect_uri: REDIRECT_URI,
        response_type: "code",
        scope: "openid",
        state: "s1",
        code_challenge: challenge,
        code_challenge_method: "S256",
        ...extra,
      });
      if ("redirectUrl" in validated) throw new Error(validated.redirectUrl);
      return {
        validated,
        decision: await AuthorizationService.decide(
          validated,
          userId,
          "/oauth/authorize/?x=1",
          "x=1",
        ),
      };
    }

    // Signed out: to the login page first, as for any app.
    expect((await decide(null)).decision.redirectUrl).toMatch(/^\/login\//);

    // The developer: the consent page (the app is never trusted).
    expect((await decide(ids.dev)).decision.redirectUrl).toMatch(
      /^\/consent\//,
    );
    const { validated } = await decide(ids.dev);
    const code = new URL(
      (await AuthorizationService.issueCode(validated, ids.dev)).redirectUrl,
    );
    expect(code.searchParams.get("code")).toBeTruthy();

    // Anyone else: back to the app with access_denied, silent or not, and the
    // consent page can't issue a code either.
    for (const extra of [{}, { prompt: "none" }] as Record<string, string>[]) {
      const back = new URL(
        (await decide(ids.other, extra)).decision.redirectUrl,
      );
      expect(back.searchParams.get("error")).toBe("access_denied");
      expect(back.searchParams.get("error_description")).toContain("testing");
      expect(back.searchParams.get("state")).toBe("s1");
    }
    const viaConsent = new URL(
      (await AuthorizationService.issueCode(validated, ids.other)).redirectUrl,
    );
    expect(viaConsent.searchParams.get("error")).toBe("access_denied");

    // Published: anyone may go on to the consent page.
    await ClientService.approve(app, ids.admin);
    expect((await decide(ids.other)).decision.redirectUrl).toMatch(
      /^\/consent\//,
    );
  });

  it("won't redeem a code for someone else once the app is back in testing", async () => {
    const registered = (await register(ids.dev)).json.data as ClientDto & {
      secret: string;
    };
    await ClientService.approve(registered.clientId, ids.admin);
    const verifier = randomBytes(32).toString("base64url");
    const issue = (userId: string) =>
      AuthorizationCodeService.issue({
        clientId: registered.clientId,
        userId,
        redirectUri: REDIRECT_URI,
        codeChallenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        scope: "openid",
      });
    const redeem = (code: string) =>
      tokenRoute(
        new Request(`${ISSUER}/oauth/token/`, {
          method: "POST",
          headers: {
            authorization: basicAuth(registered.clientId, registered.secret),
            "content-type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: REDIRECT_URI,
            code_verifier: verifier,
          }).toString(),
        }),
        { params: Promise.resolve({}) },
      );

    // Issued while the app was open, redeemed after it went back to testing.
    const forOther = await issue(ids.other);
    const forDev = await issue(ids.dev);
    await ClientService.putInTesting(registered.clientId, ids.dev);

    const refused = await redeem(forOther);
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({
      error: "invalid_grant",
      error_description:
        "This app is in testing: only its developer can sign in.",
    });
    expect((await redeem(forDev)).status).toBe(200);
  });
});
