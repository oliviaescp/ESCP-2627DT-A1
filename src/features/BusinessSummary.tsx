import { Badge } from "../components/Badge";
import { Icon } from "../components/Icon";
import { formatMetric } from "../domain/calculations";
import { formatPeriod } from "../domain/dashboardReview";
import type { Dashboard, KpiResult, Warning } from "../domain/models";
import { alertStatus, getWarningReview } from "../domain/warningReviews";
import { decisionLabels } from "./DecisionLog";

function comparisonPhrase(result: KpiResult) {
  const change = result.comparisonChange;
  if (change === undefined || !Number.isFinite(change)) return "";
  if (Math.abs(change) < 0.05)
    return ", roughly unchanged from the comparison period";

  const magnitude =
    result.unit === "percentage"
      ? `${formatMetric(Math.abs(change), "number")} percentage points`
      : formatMetric(Math.abs(change), result.unit, true);
  return `, ${change > 0 ? "up" : "down"} ${magnitude} from the comparison period`;
}

export function BusinessSummary({
  dashboard,
  onReviewKpi,
  onReviewWarning,
  onRecordDecision,
  onViewDecision,
}: {
  dashboard: Dashboard;
  onReviewKpi: (result: KpiResult) => void;
  onReviewWarning: (warning: Warning) => void;
  onRecordDecision: (result?: KpiResult) => void;
  onViewDecision: () => void;
}) {
  const available = dashboard.kpiResults.filter(
    (result) => result.value !== undefined,
  );
  const lead =
    available.find((result) => result.unit === "currency") ?? available[0];
  const review =
    available.find((result) => result.status === "critical") ??
    available.find((result) => result.status === "watch");
  const otherFlagged = available.filter(
    (result) =>
      result !== review &&
      (result.status === "critical" || result.status === "watch"),
  ).length;
  const alertState = (warning: Warning) =>
    alertStatus(getWarningReview(dashboard, warning));
  const reviewWarning =
    review &&
    dashboard.warnings.find(
      (warning) =>
        warning.kpiId === review.kpiId &&
        warning.ruleKey.endsWith("-deviation"),
    );
  const targetAlertState = reviewWarning
    ? alertState(reviewWarning)
    : undefined;
  const targetAlertClosed =
    targetAlertState === "resolved" || targetAlertState === "deleted";
  const sourceWarnings = dashboard.warnings.filter((warning) => {
    const status = alertState(warning);
    return status !== "resolved" && status !== "deleted";
  });
  const sourceWarning =
    sourceWarnings.find(
      (warning) => warning.ruleKey === "conflicting-source",
    ) ?? sourceWarnings.find((warning) => warning.ruleKey === "stale-source");
  const sample = dashboard.sources.some((source) => source.isSample);
  const dataLabel = sample
    ? dashboard.sources.every((source) => source.isSample)
      ? "Sample data"
      : "Includes sample data"
    : dashboard.sources.length
      ? "Local uploads"
      : "No sources";
  const latestDecision = dashboard.decisions?.[0];
  const evidence = review ?? lead;
  const hasSupportingMetric = Boolean(lead && review && lead !== review);
  const reviewFirst = Boolean(
    evidence && review && !targetAlertClosed && !sourceWarning,
  );
  const sources = [
    ...new Set(
      evidence?.sourceReferences
        .filter(({ rowCount }) => rowCount > 0)
        .map(({ sourceName }) => sourceName),
    ),
  ];

  return (
    <section
      className="business-summary"
      aria-labelledby="business-summary-title"
    >
      <div className="business-summary-heading">
        <span className="business-summary-icon">
          <Icon name="sparkle" size={20} />
        </span>
        <div>
          <h2 id="business-summary-title">AI summary</h2>
        </div>
        <Badge>{dataLabel}</Badge>
      </div>
      <p className="summary-goal">
        <span>Decision goal</span>
        <strong>
          {dashboard.context.goal || "Review this dashboard’s results"}
        </strong>
      </p>
      <div
        className={
          hasSupportingMetric
            ? "business-summary-copy has-supporting-metric"
            : "business-summary-copy"
        }
      >
        {lead ? (
          <>
            {review ? (
              <p className="business-summary-lead">
                <strong
                  className={targetAlertClosed ? undefined : review.status}
                >
                  {review.name}{" "}
                  {targetAlertClosed
                    ? "is outside target"
                    : review.status === "critical"
                      ? "needs attention"
                      : "is on watch"}
                  .
                </strong>{" "}
                {formatMetric(review.value, review.unit, true)} vs{" "}
                {formatMetric(review.target, review.unit, true)} target.
                {otherFlagged > 0 &&
                  ` ${otherFlagged} other ${otherFlagged === 1 ? "KPI is" : "KPIs are"} also flagged.`}
              </p>
            ) : null}
            <p
              className={
                review
                  ? "summary-note summary-lead-metric"
                  : "business-summary-lead"
              }
            >
              <strong>
                {lead.name} was {formatMetric(lead.value, lead.unit, true)}
              </strong>
              {comparisonPhrase(lead)}.
            </p>
            {!review &&
              available.some((result) => result.target !== undefined) && (
                <p className="summary-note">
                  All available KPIs with targets are within their alert
                  thresholds.
                </p>
              )}
          </>
        ) : (
          <p className="business-summary-lead">
            {dashboard.sources.length === 0
              ? "Add a data source and confirm its fields to see a summary here."
              : dashboard.kpiResults.length === 0
                ? "Choose KPIs in Edit dashboard to see a summary here."
                : "The current view has no KPI values to summarize. Try different dates or filters, or check the source mappings."}
          </p>
        )}
        {sourceWarning && (
          <p className="summary-note">
            {sourceWarning.ruleKey === "conflicting-source"
              ? "Some sources report different totals for overlapping dates."
              : "A source has been flagged as outdated."}
          </p>
        )}
      </div>
      <ul className="summary-facts" aria-label="Reporting and evidence details">
        <li>{formatPeriod(dashboard.dateRange)}</li>
        <li>
          {available.length} of {dashboard.kpiResults.length} KPIs available
        </li>
        {sources.length > 0 && (
          <li>
            Source: {sources[0]}
            {sources.length > 1 && ` +${sources.length - 1} more`}
          </li>
        )}
        <li>
          Updated{" "}
          <time dateTime={dashboard.updatedAt}>
            {new Date(dashboard.updatedAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
        </li>
      </ul>
      <div className="actions summary-actions">
        {sourceWarning && (
          <button
            className="primary"
            onClick={() => onReviewWarning(sourceWarning)}
          >
            Check source warning <Icon name="chevron" size={16} />
          </button>
        )}
        {evidence && (
          <button
            className={reviewFirst ? "primary" : "text-button"}
            onClick={() => onReviewKpi(evidence)}
          >
            Review {evidence.name} <Icon name="arrow" size={16} />
          </button>
        )}
        <button
          className={
            reviewFirst || sourceWarning || !evidence
              ? "text-button"
              : "primary"
          }
          onClick={() => onRecordDecision(evidence)}
        >
          Record decision
        </button>
        {latestDecision && (
          <button className="text-button" onClick={onViewDecision}>
            View decision log · {decisionLabels[latestDecision.outcome]}
          </button>
        )}
      </div>
    </section>
  );
}
