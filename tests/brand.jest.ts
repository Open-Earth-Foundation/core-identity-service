import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import ClientService, { ClientDto } from "@/backend/oauth/ClientService";
import { IDENTITY_BRAND } from "@/lib/brand-types";
import { brandForApp, brandForReturnTo, queryValue } from "@/lib/brand";
import { withReturnTo } from "@/lib/safe-return-to";
import { db } from "@/models";
import { OAuthClient } from "@/models/OAuthClient";

const hasDbCredentials = Boolean(
  process.env.DATABASE_NAME && process.env.DATABASE_USER,
);
const describeDb = hasDbCredentials ? describe : describe.skip;

const REDIRECT_URI = "http://localhost:3000/auth/callback";

/** The returnTo the authorize endpoint gives the login page. */
function authorizeReturnTo(clientId: string, redirectUri = REDIRECT_URI) {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "openid",
  });
  return `/oauth/authorize/?${query.toString()}`;
}

describe("sign-in page brand without an app to return to", () => {
  it("is OpenEarth Identity's own when there is no returnTo", async () => {
    await expect(brandForReturnTo(undefined)).resolves.toEqual(IDENTITY_BRAND);
  });

  it("is OpenEarth Identity's own when returnTo stays in OpenEarth Identity", async () => {
    await expect(brandForReturnTo("/account/security/")).resolves.toEqual(
      IDENTITY_BRAND,
    );
    await expect(brandForReturnTo("/admin/apps/")).resolves.toEqual(
      IDENTITY_BRAND,
    );
  });

  it("ignores a returnTo that leaves this site", async () => {
    await expect(
      brandForReturnTo(`//evil.example${authorizeReturnTo("any")}`),
    ).resolves.toEqual(IDENTITY_BRAND);
    await expect(
      brandForReturnTo(`https://evil.example${authorizeReturnTo("any")}`),
    ).resolves.toEqual(IDENTITY_BRAND);
  });

  it("needs both a client id and a return address", async () => {
    await expect(brandForApp(undefined, REDIRECT_URI)).resolves.toEqual(
      IDENTITY_BRAND,
    );
    await expect(brandForApp("ds-shell", undefined)).resolves.toEqual(
      IDENTITY_BRAND,
    );
  });

  it("reads one query value and keeps returnTo on links", () => {
    expect(queryValue("a")).toBe("a");
    expect(queryValue(["a", "b"])).toBeUndefined();
    expect(withReturnTo("/login/", undefined)).toBe("/login/");
    expect(withReturnTo("/login/", "/oauth/authorize/?client_id=x")).toBe(
      "/login/?returnTo=%2Foauth%2Fauthorize%2F%3Fclient_id%3Dx",
    );
  });
});

describeDb("sign-in page brand for the app a person returns to", () => {
  const suffix = randomUUID().slice(0, 8);
  let app: ClientDto;

  beforeAll(async () => {
    await db.initialize();
    app = await ClientService.create({
      redirectUris: [REDIRECT_URI],
      name: { en: `Brand app ${suffix}` },
      logoUri: "https://example.org/brand.svg",
    });
  });

  afterAll(async () => {
    await OAuthClient.destroy({ where: { clientId: app.clientId } });
    await db.close();
  });

  const appBrand = () => ({
    clientName: `Brand app ${suffix}`,
    logoUri: "https://example.org/brand.svg",
  });

  it("is the app's when returnTo goes back to the authorize endpoint for it", async () => {
    await expect(
      brandForReturnTo(authorizeReturnTo(app.clientId)),
    ).resolves.toEqual(appBrand());
  });

  it("is the app's on the way back through the consent page", async () => {
    const query = new URLSearchParams({
      client_id: app.clientId,
      redirect_uri: REDIRECT_URI,
    });
    await expect(
      brandForReturnTo(`/consent/?${query.toString()}`),
    ).resolves.toEqual(appBrand());
    await expect(brandForApp(app.clientId, REDIRECT_URI)).resolves.toEqual(
      appBrand(),
    );
  });

  it("is OpenEarth Identity's own for a return address the app did not register", async () => {
    await expect(
      brandForReturnTo(
        authorizeReturnTo(app.clientId, "https://evil.example/callback"),
      ),
    ).resolves.toEqual(IDENTITY_BRAND);
  });

  it("is OpenEarth Identity's own for an app that is not registered", async () => {
    await expect(
      brandForReturnTo(authorizeReturnTo(`missing-${suffix}`)),
    ).resolves.toEqual(IDENTITY_BRAND);
  });
});
