"use strict";

/**
 * A developer who isn't approved yet asks for their app to leave testing.
 *
 * - OAuthClient.publish_requested_at: when its developer asked an admin to let
 *   everyone sign in. Null when nobody is asking. Cleared when the app leaves
 *   testing or goes back to it, or when an admin declines.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("OAuthClient", "publish_requested_at", {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("OAuthClient", "publish_requested_at");
  },
};
