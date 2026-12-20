"use strict";

/**
 * Sign-in pages in the look of the app that asked.
 *
 * OAuthClient gets logo_uri, as in OAuth 2.0 Dynamic Client Registration
 * (RFC 7591, section 2): the address of the client's logo. The sign-in pages
 * show it with the client's name. Null means no logo.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("OAuthClient", "logo_uri", {
      type: Sequelize.STRING(2048),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("OAuthClient", "logo_uri");
  },
};
