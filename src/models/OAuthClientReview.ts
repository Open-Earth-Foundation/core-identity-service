import { DataTypes, Model, Optional, Sequelize } from "sequelize";

/**
 * A decision about who may sign in to an app:
 * - `approved`: an admin let everyone sign in, after reviewing the app;
 * - `declined`: an admin turned down its developer's request, with a reason;
 * - `testing`: it went back to testing, where only its developer can sign in.
 */
export type ReviewDecision = "approved" | "declined" | "testing";

/** One decision, kept for good. */
export interface OAuthClientReviewAttributes {
  reviewId: string;
  clientId: string;
  decision: ReviewDecision;
  reason?: string | null;
  /** The person who decided; null once their account is deleted. */
  decidedBy?: string | null;
  decidedAt?: Date;
}

export type OAuthClientReviewCreationAttributes = Optional<
  OAuthClientReviewAttributes,
  "reviewId" | "reason" | "decidedBy" | "decidedAt"
>;

export class OAuthClientReview
  extends Model<
    OAuthClientReviewAttributes,
    OAuthClientReviewCreationAttributes
  >
  implements OAuthClientReviewAttributes
{
  declare reviewId: string;
  declare clientId: string;
  declare decision: ReviewDecision;
  declare reason: string | null;
  declare decidedBy: string | null;
  declare decidedAt: Date;

  static initModel(sequelize: Sequelize): typeof OAuthClientReview {
    return OAuthClientReview.init(
      {
        reviewId: {
          type: DataTypes.UUID,
          allowNull: false,
          primaryKey: true,
          defaultValue: DataTypes.UUIDV4,
          field: "review_id",
        },
        clientId: {
          type: DataTypes.STRING(64),
          allowNull: false,
          field: "client_id",
        },
        decision: {
          type: DataTypes.STRING(16),
          allowNull: false,
        },
        reason: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        decidedBy: {
          type: DataTypes.UUID,
          allowNull: true,
          field: "decided_by",
        },
        decidedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          field: "decided_at",
        },
      },
      {
        sequelize,
        tableName: "OAuthClientReview",
        schema: "public",
        timestamps: false,
      },
    );
  }
}
