import { db } from "@/models";
import { logger } from "@/lib/logger";

export type DeleteIdentityResult = {
  /** False when the user was already gone (still a success for the caller). */
  existed: boolean;
};

/**
 * Removes an identity user by OpenID `sub` (`user_id`). Database FKs cascade
 * sessions, refresh tokens, authorization codes, grants, and email tokens.
 * Idempotent: missing users are a no-op success.
 */
export default class UserDeletionService {
  static async deleteBySub(sub: string): Promise<DeleteIdentityResult> {
    if (!db.models) {
      throw new Error("Database is not initialized");
    }

    const deleted = await db.models.User.destroy({ where: { userId: sub } });
    logger.info(
      { sub, existed: deleted > 0 },
      "identity user delete",
    );
    return { existed: deleted > 0 };
  }
}
