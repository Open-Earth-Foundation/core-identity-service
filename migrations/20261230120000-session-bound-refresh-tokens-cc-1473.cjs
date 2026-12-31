"use strict";

/**
 * CC-1473: signing out ends the session in every app.
 *
 * AuthorizationCode and RefreshToken get session_hash: the identity session
 * (Session.session_hash) the user approved the app in. The code passes it to the
 * refresh-token family, and every rotation keeps it. end-session revokes every
 * refresh token with that hash, so the other apps' next refresh fails.
 *
 * Null for codes and tokens issued before this migration: those keep working
 * until they expire or are revoked another way.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("AuthorizationCode", "session_hash", {
      type: Sequelize.CHAR(64),
      allowNull: true,
    });
    await queryInterface.addColumn("RefreshToken", "session_hash", {
      type: Sequelize.CHAR(64),
      allowNull: true,
    });
    await queryInterface.addIndex("RefreshToken", ["session_hash"], {
      name: "RefreshToken_session_hash_idx",
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex("RefreshToken", "RefreshToken_session_hash_idx");
    await queryInterface.removeColumn("RefreshToken", "session_hash");
    await queryInterface.removeColumn("AuthorizationCode", "session_hash");
  },
};
