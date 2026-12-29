"use strict";

/**
 * One review per app.
 *
 * - OAuthClientReview: every decision about who may sign in to an app, kept
 *   for good: an admin let everyone in (approved), declined a developer's
 *   request (with the reason), or the app went back to testing. Who decided
 *   and when.
 * - ApprovedDeveloper goes: approving a person let all their later apps open
 *   without a review. Each app is now reviewed on its own.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        "OAuthClientReview",
        {
          review_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal("gen_random_uuid()"),
          },
          client_id: {
            type: Sequelize.STRING(64),
            allowNull: false,
            references: { model: "OAuthClient", key: "client_id" },
            onDelete: "CASCADE",
          },
          decision: { type: Sequelize.STRING(16), allowNull: false },
          reason: { type: Sequelize.TEXT, allowNull: true },
          decided_by: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: "User", key: "user_id" },
            onDelete: "SET NULL",
          },
          decided_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
        },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "OAuthClientReview"
           ADD CONSTRAINT "OAuthClientReview_decision_check"
           CHECK (decision IN ('approved', 'declined', 'testing'))`,
        { transaction },
      );
      await queryInterface.addIndex(
        "OAuthClientReview",
        ["client_id", "decided_at"],
        {
          name: "OAuthClientReview_client_id_decided_at_idx",
          transaction,
        },
      );
      await queryInterface.dropTable("ApprovedDeveloper", { transaction });
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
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
      await queryInterface.dropTable("OAuthClientReview", { transaction });
    });
  },
};
