import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import ClientService, { type ClientDto } from "@/backend/oauth/ClientService";
import SessionService from "@/backend/SessionService";
import { OAuthTokenType, signOAuthToken } from "@/lib/oauth-signing";
import { db } from "@/models";
import { OAuthClient } from "@/models/OAuthClient";
import { User } from "@/models/User";
import { GET as endSessionRoute } from "@/app/oauth/end-session/route";
import { POST as confirmRoute } from "@/app/api/oauth/end-session/route";

const hasDbCredentials = Boolean(
  process.env.DATABASE_NAME && process.env.DATABASE_USER,
);
const describeDb = hasDbCredentials ? describe : describe.skip;

const ISSUER = "http://localhost:3000";
const APP_HOME = "http://localhost:3101/";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.OAUTH_SIGNING_KEY = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();
process.env.OAUTH_ISSUER = ISSUER;
process.env.OAUTH_AUDIENCE = ISSUER;

describeDb("signing out (RP-Initiated Logout)", () => {
  const suffix = randomUUID().slice(0, 8);
  const ids = { person: randomUUID(), someoneElse: randomUUID() };
  let app: ClientDto;
  let otherApp: ClientDto;

  beforeAll(async () => {
    await db.initialize();
    await User.bulkCreate(
      Object.entries(ids).map(([key, userId]) => ({
        userId,
        email: `${key.toLowerCase()}-${suffix}@example.com`,
        emailVerifiedAt: new Date(),
      })),
    );
    app = await ClientService.create({
      name: { en: `Signing out ${suffix}` },
      redirectUris: [`${APP_HOME}auth/callback`, APP_HOME],
      firstParty: true,
    });
    otherApp = await ClientService.create({
      name: { en: `Another app ${suffix}` },
      redirectUris: ["http://localhost:3102/"],
    });
  });

  afterAll(async () => {
    await OAuthClient.destroy({
      where: { clientId: [app.clientId, otherApp.clientId] },
    });
    await User.destroy({ where: { userId: Object.values(ids) } });
    await db.close();
  });

  /** An ID token as the token endpoint issues it. */
  function idToken(
    userId: string,
    clientId = app.clientId,
    options: { expired?: boolean; key?: string; type?: OAuthTokenType } = {},
  ): string {
    if (options.key) {
      return jwt.sign({}, options.key, {
        algorithm: "RS256",
        header: { alg: "RS256", typ: OAuthTokenType.Id },
        expiresIn: 300,
        issuer: ISSUER,
        audience: clientId,
        subject: userId,
      });
    }
    const now = Math.floor(Date.now() / 1000);
    return signOAuthToken(
      options.type ?? OAuthTokenType.Id,
      options.expired ? { iat: now - 3600, exp: now - 1800 } : {},
      {
        ...(options.expired ? {} : { expiresIn: 300 }),
        issuer: ISSUER,
        audience: clientId,
        subject: userId,
      },
    );
  }

  async function endSession(
    params: Record<string, string>,
    cookie?: string,
  ): Promise<{ location: URL; cleared: boolean }> {
    const url = new URL(`${ISSUER}/oauth/end-session/`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    const res = await endSessionRoute(
      new Request(url, {
        headers: cookie ? { cookie: `op_session=${cookie}` } : {},
      }),
      { params: Promise.resolve({}) },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("cache-control")).toBe("no-store");
    return {
      location: new URL(res.headers.get("location")!),
      cleared: /op_session=;/.test(res.headers.get("set-cookie") ?? ""),
    };
  }

  const stillSignedIn = async (cookie: string) =>
    Boolean(await SessionService.resolve(cookie));

  it("ends the session at once with an ID token the person got from the app", async () => {
    const { cookieValue } = await SessionService.create(ids.person, "pwd");
    const { location, cleared } = await endSession(
      {
        client_id: app.clientId,
        id_token_hint: idToken(ids.person),
        post_logout_redirect_uri: APP_HOME,
        state: "s-123",
      },
      cookieValue,
    );
    expect(location.href).toBe(`${APP_HOME}?state=s-123`);
    expect(cleared).toBe(true);
    expect(await stillSignedIn(cookieValue)).toBe(false);
  });

  it("takes an expired ID token, and the app from it when client_id is left out", async () => {
    const { cookieValue } = await SessionService.create(ids.person, "pwd");
    const { location } = await endSession(
      {
        id_token_hint: idToken(ids.person, app.clientId, { expired: true }),
        post_logout_redirect_uri: APP_HOME,
      },
      cookieValue,
    );
    expect(location.href).toBe(APP_HOME);
    expect(await stillSignedIn(cookieValue)).toBe(false);
  });

  it("asks the person first when nothing proves they asked", async () => {
    const { cookieValue } = await SessionService.create(ids.person, "pwd");
    const hints: Record<string, string | undefined> = {
      none: undefined,
      "someone else's": idToken(ids.someoneElse),
      "another app's": idToken(ids.person, otherApp.clientId),
      "signed with another key": idToken(ids.person, app.clientId, {
        key: generateKeyPairSync("rsa", { modulusLength: 2048 })
          .privateKey.export({ type: "pkcs8", format: "pem" })
          .toString(),
      }),
      "an access token": idToken(ids.person, app.clientId, {
        type: OAuthTokenType.Access,
      }),
      garbage: "not-a-token",
    };
    for (const [kind, hint] of Object.entries(hints)) {
      const { location, cleared } = await endSession(
        {
          client_id: app.clientId,
          ...(hint ? { id_token_hint: hint } : {}),
          post_logout_redirect_uri: APP_HOME,
          state: "s-1",
        },
        cookieValue,
      );
      expect({ kind, page: location.pathname }).toEqual({
        kind,
        page: "/signout/",
      });
      expect(Object.fromEntries(location.searchParams)).toEqual({
        client_id: app.clientId,
        post_logout_redirect_uri: APP_HOME,
        state: "s-1",
      });
      expect(cleared).toBe(false);
    }
    expect(await stillSignedIn(cookieValue)).toBe(true);
    await SessionService.revokeByCookie(cookieValue);
  });

  it("sends a browser with no session straight on, and never to an unregistered address", async () => {
    const registered = await endSession({
      client_id: app.clientId,
      post_logout_redirect_uri: APP_HOME,
    });
    expect(registered.location.href).toBe(APP_HOME);

    const unregistered = await endSession({
      client_id: app.clientId,
      post_logout_redirect_uri: "https://evil.example/",
    });
    expect(unregistered.location.href).toBe(`${ISSUER}/login/`);

    const noApp = await endSession({ post_logout_redirect_uri: APP_HOME });
    expect(noApp.location.href).toBe(`${ISSUER}/login/`);
  });

  it("signs out when the person confirms, and checks the address again", async () => {
    const confirm = async (body: Record<string, string>, cookie: string) => {
      const res = await confirmRoute(
        new Request(`${ISSUER}/api/oauth/end-session/`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `op_session=${cookie}`,
          },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({}) },
      );
      expect(res.status).toBe(200);
      return (await res.json()) as { redirectUrl: string };
    };

    const first = await SessionService.create(ids.person, "pwd");
    const back = await confirm(
      {
        client_id: app.clientId,
        post_logout_redirect_uri: APP_HOME,
        state: "s-9",
      },
      first.cookieValue,
    );
    expect(back.redirectUrl).toBe(`${APP_HOME}?state=s-9`);
    expect(await stillSignedIn(first.cookieValue)).toBe(false);

    const second = await SessionService.create(ids.person, "pwd");
    const elsewhere = await confirm(
      {
        client_id: app.clientId,
        post_logout_redirect_uri: "https://evil.example/",
      },
      second.cookieValue,
    );
    expect(elsewhere.redirectUrl).toBe(`${ISSUER}/login/`);
    expect(await stillSignedIn(second.cookieValue)).toBe(false);
  });
});
