import createHttpError from "http-errors";
import { Op } from "sequelize";
import { randomToken } from "@/lib/crypto";
import { OAuthClient } from "@/models/OAuthClient";
import { OAuthClientAuthz } from "@/models/OAuthClientAuthz";
import { OAuthClientI18N } from "@/models/OAuthClientI18N";
import { OAuthClientRedirectUri } from "@/models/OAuthClientRedirectUri";
import {
  OAuthClientReview,
  type ReviewDecision,
} from "@/models/OAuthClientReview";
import { RefreshToken } from "@/models/RefreshToken";
import { User } from "@/models/User";
import { hashSecret } from "./ClientAuthentication";

/** Language code (ISO 639-1) to text. */
export type LangMap = Record<string, string>;

/** A decision about who may sign in to an app (OAuthClientReview). */
export interface ClientReviewDto {
  decision: ReviewDecision;
  /** Why: required to decline, optional otherwise. */
  reason: string | null;
  /** ISO 8601. */
  decidedAt: string;
  /** Who decided; null once their account is gone. */
  decidedByEmail: string | null;
}

/** A client as the admin API and the consent page show it. Never has a secret. */
export interface ClientDto {
  clientId: string;
  redirectUris: string[];
  firstParty: boolean;
  /** True when the client has a secret and must authenticate with it. */
  confidential: boolean;
  name: LangMap;
  description: LangMap;
  /** Shown with the name on the sign-in pages. Null when there is none. */
  logoUri: string | null;
  /** When the client was registered (ISO 8601). */
  created: string;
  /**
   * Who registered it: a developer from a portal or the developer pages, or
   * an admin from the admin pages. Null for apps registered before apps had
   * owners.
   */
  ownerUserId: string | null;
  /** That developer's email, when there is one. */
  ownerEmail: string | null;
  /** In testing, only the owner can sign in to it. */
  testing: boolean;
  /**
   * When its developer asked an admin to let everyone sign in (ISO 8601), or
   * null when nobody is asking.
   */
  publishRequestedAt: string | null;
  /** Every decision about who may sign in to it, newest first. */
  reviews: ClientReviewDto[];
}

export interface CreateClientParams {
  redirectUris: string[];
  name: LangMap;
  description?: LangMap;
  /** Plain secret. Stored as a hash. Leave out for a public (PKCE-only) client. */
  secret?: string;
  firstParty?: boolean;
  logoUri?: string;
  /** Who registers it. Leave out only for the platform's own apps. */
  ownerUserId?: string;
  /** Start in testing: only the owner can sign in. */
  testing?: boolean;
  /**
   * Count it against the owner's MAX_CLIENTS_PER_OWNER. False for an admin,
   * who registers the Tech Team's apps.
   */
  ownerLimit?: boolean;
}

/** What an admin can change. A field left out stays as it is. */
export interface UpdateClientParams {
  redirectUris?: string[];
  /** Per language. A language left out keeps its text. */
  name?: LangMap;
  /** Per language. An empty string removes that language's description. */
  description?: LangMap;
  firstParty?: boolean;
  /** Null removes the logo. */
  logoUri?: string | null;
}

type ClientWithRelations = OAuthClient & {
  i18n?: OAuthClientI18N[];
  redirectUris?: OAuthClientRedirectUri[];
  owner?: User | null;
  reviews?: (OAuthClientReview & { decider?: User | null })[];
};

/** Loads clients with their text, URIs, owner's email and reviews, in one query. */
const INCLUDE_RELATIONS = [
  { model: OAuthClientI18N, as: "i18n", required: false },
  { model: OAuthClientRedirectUri, as: "redirectUris", required: false },
  { model: User, as: "owner", required: false, attributes: ["userId", "email"] },
  {
    model: OAuthClientReview,
    as: "reviews",
    required: false,
    include: [
      { model: User, as: "decider", required: false, attributes: ["userId", "email"] },
    ],
  },
];

/** A decision, written in the same transaction as the change it records. */
interface Review {
  decision: ReviewDecision;
  /** The person deciding. */
  decidedBy: string;
  reason?: string | null;
}

/** Most apps one developer may register. */
export const MAX_CLIENTS_PER_OWNER = 10;

function toDto(client: ClientWithRelations): ClientDto {
  const name: LangMap = {};
  const description: LangMap = {};
  for (const row of client.i18n ?? []) {
    name[row.language] = row.name;
    if (row.description) description[row.language] = row.description;
  }
  return {
    clientId: client.clientId,
    redirectUris: (client.redirectUris ?? [])
      .map((row) => row.redirectURI)
      .sort(),
    firstParty: client.firstParty,
    confidential: Boolean(client.clientSecretHash),
    name,
    description,
    logoUri: client.logoUri ?? null,
    created: new Date(client.created).toISOString(),
    ownerUserId: client.ownerUserId ?? null,
    ownerEmail: client.owner?.email ?? null,
    testing: Boolean(client.testing),
    publishRequestedAt: client.publishRequestedAt
      ? new Date(client.publishRequestedAt).toISOString()
      : null,
    reviews: (client.reviews ?? [])
      .map((review) => ({
        decision: review.decision,
        reason: review.reason ?? null,
        decidedAt: new Date(review.decidedAt).toISOString(),
        decidedByEmail: review.decider?.email ?? null,
      }))
      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt)),
  };
}

/** Registration and lookup of OAuth clients. */
export default class ClientService {
  public static async list(): Promise<ClientDto[]> {
    const clients = await OAuthClient.findAll({
      include: INCLUDE_RELATIONS,
      order: [["created", "ASC"]],
    });
    return clients.map((client) => toDto(client as ClientWithRelations));
  }

  /** The apps a developer registered, oldest first. */
  public static async listOwnedBy(ownerUserId: string): Promise<ClientDto[]> {
    const clients = await OAuthClient.findAll({
      where: { ownerUserId },
      include: INCLUDE_RELATIONS,
      order: [["created", "ASC"]],
    });
    return clients.map((client) => toDto(client as ClientWithRelations));
  }

  /** @returns the client, or null when the id is unknown. */
  public static async get(clientId: string): Promise<ClientDto | null> {
    const client = await OAuthClient.findByPk(clientId, {
      include: INCLUDE_RELATIONS,
    });
    return client ? toDto(client as ClientWithRelations) : null;
  }

  /**
   * @throws a 409 when the owner already has MAX_CLIENTS_PER_OWNER apps.
   */
  public static async create(params: CreateClientParams): Promise<ClientDto> {
    if (params.redirectUris.length === 0) {
      throw createHttpError.BadRequest("At least one redirect URI is required.");
    }
    const redirectUris = [...new Set(params.redirectUris)];
    const clientId = randomToken(24);

    // Client, text and URIs are written together or not at all.
    await OAuthClient.sequelize!.transaction(async (transaction) => {
      if (params.ownerUserId && params.ownerLimit !== false) {
        // Locking the developer's row makes two registrations at once take
        // turns, so they can't both pass the count.
        await User.findByPk(params.ownerUserId, {
          transaction,
          lock: transaction.LOCK.NO_KEY_UPDATE,
        });
        const owned = await OAuthClient.count({
          where: { ownerUserId: params.ownerUserId },
          transaction,
        });
        if (owned >= MAX_CLIENTS_PER_OWNER) {
          throw createHttpError.Conflict(
            `You have ${MAX_CLIENTS_PER_OWNER} apps, the most one developer can register. Delete one to register another.`,
          );
        }
      }
      await OAuthClient.create(
        {
          clientId,
          // Copy of the first URI for the legacy column. See the CC-1280
          // migration. OAuthClientRedirectUri is the source of truth.
          redirectURI: redirectUris[0],
          clientSecretHash: params.secret ? hashSecret(params.secret) : null,
          firstParty: params.firstParty ?? false,
          logoUri: params.logoUri ?? null,
          ownerUserId: params.ownerUserId ?? null,
          testing: params.testing ?? false,
        },
        { transaction },
      );
      await OAuthClientRedirectUri.bulkCreate(
        redirectUris.map((redirectURI) => ({ clientId, redirectURI })),
        { transaction },
      );
      for (const [language, name] of Object.entries(params.name)) {
        await OAuthClientI18N.create(
          {
            clientId,
            language,
            name,
            description: params.description?.[language] ?? null,
          },
          { transaction },
        );
      }
    });

    return (await ClientService.get(clientId))!;
  }

  /**
   * Changes a client's text, logo, redirect URIs or consent setting. Its id and
   * secret stay. Everything is written together or not at all.
   * @returns the client, or null when the id is unknown.
   */
  public static async update(
    clientId: string,
    params: UpdateClientParams,
  ): Promise<ClientDto | null> {
    const client = await OAuthClient.findByPk(clientId);
    if (!client) return null;
    if (params.redirectUris && params.redirectUris.length === 0) {
      throw createHttpError.BadRequest("At least one redirect URI is required.");
    }

    await OAuthClient.sequelize!.transaction(async (transaction) => {
      const redirectUris = params.redirectUris
        ? [...new Set(params.redirectUris)]
        : undefined;
      await client.update(
        {
          ...(params.firstParty === undefined ? {} : { firstParty: params.firstParty }),
          ...(params.logoUri === undefined ? {} : { logoUri: params.logoUri }),
          // The legacy column keeps a copy of the first URI (CC-1280 migration).
          ...(redirectUris ? { redirectURI: redirectUris[0] } : {}),
        },
        { transaction },
      );
      if (redirectUris) {
        await OAuthClientRedirectUri.destroy({ where: { clientId }, transaction });
        await OAuthClientRedirectUri.bulkCreate(
          redirectUris.map((redirectURI) => ({ clientId, redirectURI })),
          { transaction },
        );
      }
      const languages = new Set([
        ...Object.keys(params.name ?? {}),
        ...Object.keys(params.description ?? {}),
      ]);
      for (const language of languages) {
        const row = await OAuthClientI18N.findOne({
          where: { clientId, language },
          transaction,
        });
        const name = params.name?.[language] ?? row?.name;
        if (!name) {
          throw createHttpError.BadRequest(`A name is required for "${language}".`);
        }
        const description =
          params.description && language in params.description
            ? params.description[language] || null
            : (row?.description ?? null);
        if (row) {
          await row.update({ name, description }, { transaction });
        } else {
          await OAuthClientI18N.create(
            { clientId, language, name, description },
            { transaction },
          );
        }
      }
    });

    return ClientService.get(clientId);
  }

  /**
   * An admin lets everyone sign in to an app, having reviewed it: its testing
   * ends and any request is answered. The decision is recorded. An app that is
   * already open stays as it is, and nothing is recorded.
   * @returns the client, or null when the id is unknown.
   */
  public static async approve(
    clientId: string,
    decidedBy: string,
  ): Promise<ClientDto | null> {
    return ClientService.setTesting(clientId, false, {
      decision: "approved",
      decidedBy,
    });
  }

  /**
   * Puts an app back in testing, where only its developer can sign in: by an
   * admin (with a reason, when they give one) or by the developer. Recorded.
   *
   * Everyone else loses the app, as if each of them had revoked it: their
   * refresh tokens are revoked and their grants deleted. Introspection then
   * reports their access tokens inactive, and they are asked for consent
   * again if the app opens later. An app already in testing stays as it is.
   * @returns the client, or null when the id is unknown.
   */
  public static async putInTesting(
    clientId: string,
    decidedBy: string,
    reason?: string | null,
  ): Promise<ClientDto | null> {
    return ClientService.setTesting(clientId, true, {
      decision: "testing",
      decidedBy,
      reason: reason || null,
    });
  }

  /**
   * An admin turns down a developer's request to let everyone sign in, and
   * says why; the developer sees it. The app stays in testing. Recorded.
   * @throws a 409 when nobody is asking.
   * @returns the client, or null when the id is unknown.
   */
  public static async decline(
    clientId: string,
    decidedBy: string,
    reason: string,
  ): Promise<ClientDto | null> {
    const client = await OAuthClient.findByPk(clientId);
    if (!client) return null;
    if (!client.publishRequestedAt) {
      throw createHttpError.Conflict("Nobody is asking to open this app.");
    }
    await OAuthClient.sequelize!.transaction(async (transaction) => {
      await client.update({ publishRequestedAt: null }, { transaction });
      await OAuthClientReview.create(
        { clientId, decision: "declined", decidedBy, reason },
        { transaction },
      );
    });
    return ClientService.get(clientId);
  }

  /**
   * Opens an app to everyone or puts it back in testing, and records the
   * decision, in one transaction. Either way a request to let everyone sign
   * in is answered, so it is cleared.
   */
  private static async setTesting(
    clientId: string,
    testing: boolean,
    review: Review,
  ): Promise<ClientDto | null> {
    const client = await OAuthClient.findByPk(clientId);
    if (!client) return null;
    if (client.testing === testing) return ClientService.get(clientId);
    await OAuthClient.sequelize!.transaction(async (transaction) => {
      await client.update(
        { testing, publishRequestedAt: null },
        { transaction },
      );
      await OAuthClientReview.create(
        {
          clientId,
          decision: review.decision,
          decidedBy: review.decidedBy,
          reason: review.reason ?? null,
        },
        { transaction },
      );
      if (!testing) return;
      const everyoneElse = {
        clientId,
        ...(client.ownerUserId
          ? { userId: { [Op.ne]: client.ownerUserId } }
          : {}),
      };
      await RefreshToken.update(
        { revokedAt: new Date() },
        { where: { ...everyoneElse, revokedAt: null }, transaction },
      );
      await OAuthClientAuthz.destroy({ where: everyoneElse, transaction });
    });
    return ClientService.get(clientId);
  }

  /**
   * Its developer asks an admin to let everyone sign in, or (false) takes the
   * request back. Asking again keeps the first date. An admin declining goes
   * through `decline`, which records why.
   * @returns the client, or null when the id is unknown.
   */
  public static async setPublishRequest(
    clientId: string,
    asking: boolean,
  ): Promise<ClientDto | null> {
    const client = await OAuthClient.findByPk(clientId);
    if (!client) return null;
    if (asking !== Boolean(client.publishRequestedAt)) {
      await client.update({ publishRequestedAt: asking ? new Date() : null });
    }
    return ClientService.get(clientId);
  }

  /**
   * Gives a client a new secret, made here, and returns it once. The old one
   * stops working at once. A public client becomes confidential.
   * @returns the new secret, or null when the id is unknown.
   */
  public static async newSecret(clientId: string): Promise<string | null> {
    const client = await OAuthClient.findByPk(clientId);
    if (!client) return null;
    const secret = randomToken(32);
    await client.update({ clientSecretHash: hashSecret(secret) });
    return secret;
  }

  /**
   * Deletes a client. Its text, redirect URIs, grants, codes and refresh tokens
   * go with it (ON DELETE CASCADE).
   * @returns false when the id is unknown.
   */
  public static async delete(clientId: string): Promise<boolean> {
    const deleted = await OAuthClient.destroy({ where: { clientId } });
    return deleted > 0;
  }

  /**
   * The client with this id, but only when `redirectUri` is one of its
   * registered URIs. Matching is exact (OAuth 2.0 Security BCP).
   * @returns null for an unknown client or an unregistered URI.
   */
  public static async findClientByRedirectUri(
    clientId: string,
    redirectUri: string,
  ): Promise<OAuthClient | null> {
    const registered = await OAuthClientRedirectUri.findOne({
      where: { clientId, redirectURI: redirectUri },
    });
    if (!registered) return null;
    return OAuthClient.findByPk(clientId);
  }
}
