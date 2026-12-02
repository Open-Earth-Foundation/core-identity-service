import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "@jest/globals";
import { randomUUID } from "node:crypto";
import { db } from "@/models";
import { User } from "@/models/User";
import { Session } from "@/models/Session";
import UserDeletionService from "@/backend/UserDeletionService";
import { requireServiceClient } from "@/lib/service-auth";
import { hashPassword } from "@/lib/password";

const hasDbCredentials = Boolean(
  process.env.DATABASE_NAME && process.env.DATABASE_USER,
);
const describeDb = hasDbCredentials ? describe : describe.skip;

describe("requireServiceClient (no DB)", () => {
  const previous = process.env.IDENTITY_SERVICE_CLIENTS;

  beforeEach(() => {
    process.env.IDENTITY_SERVICE_CLIENTS = "citycatalyst:test-secret-value";
  });

  afterAll(() => {
    if (previous === undefined) {
      delete process.env.IDENTITY_SERVICE_CLIENTS;
    } else {
      process.env.IDENTITY_SERVICE_CLIENTS = previous;
    }
  });

  it("accepts a matching service name and key", () => {
    const req = new Request("http://localhost/api/internal/users/x", {
      headers: {
        "X-Service-Name": "citycatalyst",
        "X-Service-Key": "test-secret-value",
      },
    });
    expect(requireServiceClient(req)).toBe("citycatalyst");
  });

  it("rejects a wrong key", () => {
    const req = new Request("http://localhost/api/internal/users/x", {
      headers: {
        "X-Service-Name": "citycatalyst",
        "X-Service-Key": "wrong",
      },
    });
    expect(() => requireServiceClient(req)).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });

  it("rejects when no clients are configured", () => {
    delete process.env.IDENTITY_SERVICE_CLIENTS;
    const req = new Request("http://localhost/api/internal/users/x", {
      headers: {
        "X-Service-Name": "citycatalyst",
        "X-Service-Key": "test-secret-value",
      },
    });
    expect(() => requireServiceClient(req)).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });
});

describeDb("UserDeletionService (CC-1284)", () => {
  const userId = randomUUID();

  beforeAll(async () => {
    await db.initialize();
  });

  afterAll(async () => {
    await Session.destroy({ where: { userId } });
    await User.destroy({ where: { userId } });
    await db.close();
  });

  it("deletes the user and cascades a session, then is idempotent", async () => {
    await User.create({
      userId,
      email: `delete-${userId.slice(0, 8)}@example.com`,
      name: "Delete Me",
      passwordHash: await hashPassword("Secret1a"),
    });
    const now = new Date();
    await Session.create({
      sessionHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
      userId,
      amr: "pwd",
      authTime: now,
      lastSeenAt: now,
      expires: new Date(Date.now() + 60_000),
    });

    const first = await UserDeletionService.deleteBySub(userId);
    expect(first.existed).toBe(true);
    expect(await User.findByPk(userId)).toBeNull();
    expect(await Session.count({ where: { userId } })).toBe(0);

    const second = await UserDeletionService.deleteBySub(userId);
    expect(second.existed).toBe(false);
  });
});
