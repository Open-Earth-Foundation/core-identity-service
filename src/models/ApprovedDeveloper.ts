import { DataTypes, Model, Optional, Sequelize } from "sequelize";

/**
 * A developer the Tech Team approved: their apps may be opened to everyone
 * (out of testing) without an admin each time. The row's existence is the
 * approval.
 */
export interface ApprovedDeveloperAttributes {
  userId: string;
  /** Email of the admin who approved. */
  approvedBy?: string | null;
  approvedAt?: Date;
}

export type ApprovedDeveloperCreationAttributes = Optional<
  ApprovedDeveloperAttributes,
  "approvedBy" | "approvedAt"
>;

export class ApprovedDeveloper
  extends Model<
    ApprovedDeveloperAttributes,
    ApprovedDeveloperCreationAttributes
  >
  implements ApprovedDeveloperAttributes
{
  declare userId: string;
  declare approvedBy: string | null;
  declare approvedAt: Date;

  static initModel(sequelize: Sequelize): typeof ApprovedDeveloper {
    return ApprovedDeveloper.init(
      {
        userId: {
          type: DataTypes.UUID,
          allowNull: false,
          primaryKey: true,
          field: "user_id",
        },
        approvedBy: {
          type: DataTypes.STRING(255),
          allowNull: true,
          field: "approved_by",
        },
        approvedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          field: "approved_at",
        },
      },
      {
        sequelize,
        tableName: "ApprovedDeveloper",
        schema: "public",
        timestamps: false,
      },
    );
  }
}
