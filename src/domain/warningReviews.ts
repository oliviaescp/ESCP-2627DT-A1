import { activeFilters } from "./filters";
import type { Dashboard, Warning } from "./models";

export function warningReviewKey(dashboard: Dashboard, warning: Warning) {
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
