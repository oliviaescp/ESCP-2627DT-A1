import { activeFilters } from "./filters";
import type { Dashboard, Warning, WarningReview } from "./models";

export type AlertAction = "resolve" | "reopen" | "delete";

export function warningReviewKey(dashboard: Dashboard, warning: Warning) {
  if (
    warning.ruleKey === "setup-source" ||
    warning.ruleKey === "setup-mapping"
  ) {
    return JSON.stringify([warning.ruleKey, warning.changedValues]);
  }
  return JSON.stringify([
    [dashboard.dateRange.start, dashboard.dateRange.end],
    [dashboard.comparisonPeriod.start, dashboard.comparisonPeriod.end],
    activeFilters(dashboard.filters)
      .map(({ field, values }) => [field, [...new Set(values)].sort()] as const)
      .sort(([a], [b]) => a.localeCompare(b)),
    warning.id,
    warning.ruleKey,
    warning.changedValues,
  ]);
}

export function getWarningReview(dashboard: Dashboard, warning: Warning) {
  return dashboard.warningReviews?.[warningReviewKey(dashboard, warning)];
}

export function alertStatus(review: WarningReview | undefined) {
  if (review?.deletedAt) return "deleted";
  if (review?.resolvedAt) return "resolved";
  return review?.reviewedAt ? "reviewed" : "open";
}
