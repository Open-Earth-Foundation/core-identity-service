import { DataTypes, Model, Optional, Sequelize } from "sequelize";

/**
 * Opaque refresh token, stored as a SHA-256 hash. Tokens belong to a family
 * that starts at the code exchange. Each use marks the token used and issues
 * the next one. Presenting a used token again revokes the whole family.
 */
export interface RefreshTokenAttributes {
  tokenHash: string;
  familyId: string;
  clientId: string;
  userId: string;
  scope: string;
  expires: Date;
  /**
   * The identity session the family started in (Session.session_hash). Ending
   * that session revokes the family. Null for tokens issued before CC-1473.
   */
  sessionHash?: string | null;
  usedAt?: Date | null;
  revokedAt?: Date | null;
  created?: Date;
}

export type RefreshTokenCreationAttributes = Optional<
  RefreshTokenAttributes,
  "sessionHash" | "usedAt" | "revokedAt" | "created"
>;

export class RefreshToken
  extends Model<RefreshTokenAttributes, RefreshTokenCreationAttributes>
  implements RefreshTokenAttributes
{
  declare tokenHash: string;
  declare familyId: string;
  declare clientId: string;
  declare userId: string;
  declare scope: string;
  declare expires: Date;
  declare sessionHash: string | null;
  declare usedAt: Date | null;
  declare revokedAt: Date | null;
  declare created: Date;

  static initModel(sequelize: Sequelize): typeof RefreshToken {
    return RefreshToken.init(
      {
        tokenHash: {
          type: DataTypes.STRING(64),
          allowNull: false,
          primaryKey: true,
          field: "token_hash",
        },
        familyId: {
          type: DataTypes.UUID,
          allowNull: false,
          field: "family_id",
        },
        clientId: {
          type: DataTypes.STRING(64),
          allowNull: false,
          field: "client_id",
        },
        userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
        scope: { type: DataTypes.TEXT, allowNull: false },
        expires: { type: DataTypes.DATE, allowNull: false },
        sessionHash: {
          type: DataTypes.CHAR(64),
          allowNull: true,
          field: "session_hash",
        },
        usedAt: { type: DataTypes.DATE, allowNull: true, field: "used_at" },
        revokedAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: "revoked_at",
        },
        created: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
        },
      },
      {
        sequelize,
        tableName: "RefreshToken",
        schema: "public",
        timestamps: false,
      },
    );
  }
}
