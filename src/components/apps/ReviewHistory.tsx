import { Card } from "@open-earth-foundation/gds-react";
import type { ClientReviewDto } from "@/backend/oauth/ClientService";
import { formatDate } from "./AppMark";

const DECISION: Record<ClientReviewDto["decision"], string> = {
  approved: "Opened to everyone",
  declined: "Request declined",
  testing: "Back to testing",
};

/**
 * Every decision about who may sign in to an app, newest first: who made it,
 * when, and why when they said. Kept for good, so the Tech Team and the
 * developer can both see how the app got where it is.
 */
export default function ReviewHistory({
  reviews,
  testing,
}: {
  reviews: ClientReviewDto[];
  testing: boolean;
}) {
  return (
    <Card title="Review history">
      {reviews.length === 0 ? (
        <p className="admin-muted">
          {testing
            ? "No decisions yet. Opening the app to everyone is its review, and is kept here with who decided."
            : "Everyone could sign in to it before decisions were kept here."}
        </p>
      ) : (
        <ol className="admin-history">
          {reviews.map((review) => (
            <li
              key={`${review.decidedAt}-${review.decision}`}
              className="admin-history__item"
            >
              <span className="admin-history__what">
                {DECISION[review.decision]}
              </span>
              <span className="admin-muted">
                {review.decidedByEmail ?? "An account that no longer exists"} ·{" "}
                {formatDate(review.decidedAt)}
              </span>
              {review.reason ? (
                <span className="admin-history__reason">{review.reason}</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
