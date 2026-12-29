"use strict";

/**
 * Consent per scope.
 *
 * - OAuthClientAuthz.scope: the scopes the person allowed the app, space
 *   separated. An app that later asks for one more scope (write, say) is asked
 *   about it, instead of getting it with the grant it already had.
 *
 * Existing grants keep the scopes of the person's live refresh tokens for that
 * app, which they did agree to; without any, just openid, so the app asks
 * again for anything more.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "OAuthClientAuthz",
        "scope",
        { type: Sequelize.TEXT, allowNull: false, defaultValue: "openid" },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `UPDATE "OAuthClientAuthz" AS grant_row
            SET scope = live.scope
           FROM (
             SELECT token.client_id, token.user_id,
                    string_agg(DISTINCT item, ' ' ORDER BY item) AS scope
               FROM "RefreshToken" AS token,
                    unnest(string_to_array(token.scope, ' ')) AS item
              WHERE token.revoked_at IS NULL
                AND token.used_at IS NULL
                AND token.expires > now()
                AND item <> ''
              GROUP BY token.client_id, token.user_id
           ) AS live
          WHERE live.client_id = grant_row.client_id
            AND live.user_id = grant_row.user_id`,
        { transaction },
      );
      await queryInterface.changeColumn(
        "OAuthClientAuthz",
        "scope",
        { type: Sequelize.TEXT, allowNull: false },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("OAuthClientAuthz", "scope");
  },
};
