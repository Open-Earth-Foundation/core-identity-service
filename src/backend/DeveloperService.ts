import { ApprovedDeveloper } from "@/models/ApprovedDeveloper";

/** Whether a developer is approved, and since when. */
export interface DeveloperApproval {
  approved: boolean;
  approvedAt: string | null;
}

/**
 * Approved developers: people whose apps may be opened to everyone without an
 * admin each time. The Tech Team approves them; the row is the approval.
 */
export default class DeveloperService {
  public static async approval(userId: string): Promise<DeveloperApproval> {
    const row = await ApprovedDeveloper.findByPk(userId);
    return {
      approved: Boolean(row),
      approvedAt: row ? new Date(row.approvedAt).toISOString() : null,
    };
  }

  /** Approves a developer, or keeps an earlier approval as it was. */
  public static async approve(
    userId: string,
    approvedBy: string,
  ): Promise<DeveloperApproval> {
    await ApprovedDeveloper.findOrCreate({
      where: { userId },
      defaults: { userId, approvedBy },
    });
    return DeveloperService.approval(userId);
  }

  /** Takes an approval back. Their apps stay as they are. */
  public static async revoke(userId: string): Promise<void> {
    await ApprovedDeveloper.destroy({ where: { userId } });
  }
}
