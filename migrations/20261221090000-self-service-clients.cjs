"use strict";

/**
 * Developers register their own apps.
 *
 * - OAuthClient.owner_user_id: the developer who registered the app from a
 *   portal (Digital Service). Null means the Tech Team registered it in the
 *   admin pages. A deleted user leaves the app without an owner.
 * - OAuthClient.testing: an app in testing lets only its owner sign in. A new
 *   self-registered app starts in testing; existing apps are not.
 * - ApprovedDeveloper: people whose apps the Tech Team trusts to open to
 *   everyone without asking each time.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "OAuthClient",
        "owner_user_id",
        {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: "User", key: "user_id" },
          onDelete: "SET NULL",
        },
        { transaction },
      );
      await queryInterface.addIndex("OAuthClient", ["owner_user_id"], {
        name: "OAuthClient_owner_user_id_idx",
        transaction,
      });
      await queryInterface.addColumn(
        "OAuthClient",
        "testing",
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction },
      );
      await queryInterface.createTable(
        "ApprovedDeveloper",
        {
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            references: { model: "User", key: "user_id" },
            onDelete: "CASCADE",
          },
          approved_by: { type: Sequelize.STRING(255), allowNull: true },
          approved_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
        },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("ApprovedDeveloper", { transaction });
      await queryInterface.removeColumn("OAuthClient", "testing", {
        transaction,
      });
      await queryInterface.removeIndex(
        "OAuthClient",
        "OAuthClient_owner_user_id_idx",
        { transaction },
      );
      await queryInterface.removeColumn("OAuthClient", "owner_user_id", {
        transaction,
      });
    });
  },
};
