import { formatMetric } from "./calculations";
import type { Dashboard, DateRange, KpiResult, Warning } from "./models";
import { alertStatus, getWarningReview } from "./warningReviews";

export function dashboardReview(dashboard: Dashboard) {
  const ids = dashboard.definitions.filter(
    (definition) => definition.requiredInputs.length > 0,
  );
  const unavailable = new Set(
    dashboard.kpiResults
      .filter((result) => result.value === undefined)
      .map((result) => result.kpiId),
  );
  const missing = ids.filter(
    (def) =>
      unavailable.has(def.id) &&
      !dashboard.sources.some((source) =>
        ["date", ...def.requiredInputs].every((input) =>
          dashboard.mappings.some(
            (mapping) =>
              mapping.kpiId === def.id &&
              mapping.sourceId === source.id &&
              mapping.inputName === input &&
              mapping.status === "confirmed" &&
              source.fieldNames.includes(mapping.sourceField),
          ),
        ),
      ),
  );
  const grouped =
    missing.length &&
    (missing.length === ids.length || !dashboard.sources.length)
      ? new Set(missing.map((definition) => definition.id))
      : null;

  const kind = dashboard.sources.length
    ? ("mapping" as const)
    : ("source" as const);
  const warnings = dashboard.warnings.filter(
    (warning) =>
      alertStatus(getWarningReview(dashboard, warning)) !== "deleted" &&
      !(
        warning.ruleKey === "missing-input" &&
        warning.kpiId &&
        grouped?.has(warning.kpiId)
      ),
  );
  const setupAlert: Warning | null = grouped
    ? {
        id: `setup-${kind}`,
        ruleKey: `setup-${kind}`,
        title:
          kind === "source" ? "Add a data source" : "Review field mappings",
        priority: "medium",
        explanation: `${grouped.size} ${grouped.size === 1 ? "KPI needs" : "KPIs need"} ${kind === "source" ? "a source" : "confirmed fields"}.`,
        changedValues: [...grouped].sort(),
        sourceReferences: [],
        caveats: [],
      }
    : null;

  return {
    issue: grouped ? { kind, count: grouped.size } : null,
    setupAlert,
    warnings,
  };
}

export function dashboardAlerts(dashboard: Dashboard) {
  const { issue, setupAlert, warnings } = dashboardReview(dashboard);
  const alerts =
    setupAlert &&
    alertStatus(getWarningReview(dashboard, setupAlert)) !== "deleted"
      ? [setupAlert, ...warnings]
      : warnings;
  return alerts.map((warning) => ({
    warning,
    status: alertStatus(getWarningReview(dashboard, warning)),
    setup: warning === setupAlert ? issue?.kind : undefined,
  }));
}

export const openAlertCount = (dashboard: Dashboard) =>
  dashboardAlerts(dashboard).filter(({ status }) => status === "open").length;

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const formatPeriod = (period: DateRange) =>
  dateLabel.formatRange(new Date(period.start), new Date(period.end));
export const samePeriod = (a: DateRange, b: DateRange) =>
  a.start === b.start && a.end === b.end;

export function targetPresentation(dashboard: Dashboard, result: KpiResult) {
  const definition = dashboard.definitions.find(
    (item) => item.id === result.kpiId,
  );
  const variance = result.variance;
  const adverse =
    variance !== undefined &&
    (definition?.direction === "lower-is-better" ? variance > 0 : variance < 0);
  return {
    noTarget: result.value !== undefined && result.target === undefined,
    withinTolerance: adverse && result.status === "on-track",
    difference:
      variance === undefined
        ? null
        : Math.abs(variance) < 1e-9
          ? "At target"
          : `${result.unit === "percentage" ? `${formatMetric(Math.abs(variance), "number")} pts` : formatMetric(Math.abs(variance), result.unit)} ${variance > 0 ? "above" : "below"} target`,
  };
}

export function comparisonChange(result: KpiResult) {
  const { comparisonChange: delta, previousValue, unit } = result;
  if (delta === undefined || !Number.isFinite(delta)) return null;
  const sign = delta < 0 ? "−" : delta > 0 ? "+" : "";
  const absolute = `${sign}${unit === "percentage" ? `${formatMetric(Math.abs(delta), "number")} pts` : formatMetric(Math.abs(delta), unit)}`;
  const percent =
    previousValue && previousValue > 0
      ? Math.abs(delta / previousValue) * 100
      : NaN;
  const relative =
    unit !== "percentage" && Number.isFinite(percent)
      ? `${sign}${formatMetric(percent, "percentage")}`
      : null;
  return { absolute, relative };
}
