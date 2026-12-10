import { formatMetric } from "../domain/calculations";
import {
  comparisonChange,
  formatPeriod,
  samePeriod,
} from "../domain/dashboardReview";
import { activeFilters, filterLabel } from "../domain/filters";
import type { Dashboard, KpiResult } from "../domain/models";
import { Icon } from "../components/Icon";

export type EvidencePeriod = "reporting" | "comparison";

export function PeriodComparison({
  dashboard,
  result,
  onEditPeriods,
  onEvidence,
}: {
  dashboard: Dashboard;
  result: KpiResult;
  onEditPeriods: () => void;
  onEvidence: (period: EvidencePeriod) => void;
}) {
  const delta = comparisonChange(result);
  const filters = activeFilters(dashboard.filters);
  const scopes = [
    {
      key: "reporting",
      name: "Reporting period",
      dates: result.period,
      value: result.value,
    },
    {
      key: "comparison",
      name: "Comparison period",
      dates: dashboard.comparisonPeriod,
      value: result.previousValue,
    },
  ] as const;

  return (
    <section
      className="period-comparison"
      aria-label={`${result.name} period comparison`}
    >
      <div className="section-heading">
        <h3>{result.name}</h3>
        <button className="text-button" onClick={onEditPeriods}>
          Edit periods
        </button>
      </div>
      {filters.length > 0 && (
        <p className="period-comparison-filters">
          {filters
            .map(
              ({ field, values }) =>
                `${filterLabel(field)}: ${values.join(", ")}`,
            )
            .join(" · ")}
        </p>
      )}
      <div className="period-comparison-grid">
        {scopes.map(({ key, name, dates, value }) => (
          <div
            className={`period-comparison-value period-comparison-value--${key}`}
            key={key}
          >
            <p>
              <strong>{name}</strong>
            </p>
            <p>{formatPeriod(dates)}</p>
            <p className="period-comparison-number">
              {value === undefined
                ? "No value"
                : formatMetric(value, result.unit, true)}
            </p>
            {(value !== undefined ||
              result.sourceReferences.some((reference) =>
                samePeriod(reference.period, dates),
              )) && (
              <button className="text-button" onClick={() => onEvidence(key)}>
                {key === "reporting"
                  ? "Reporting evidence"
                  : "Comparison evidence"}{" "}
                <Icon name="chevron" size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      {delta ? (
        <p className="period-change">
          <strong>Change</strong> {delta.absolute}
          {delta.relative && ` (${delta.relative})`}
        </p>
      ) : (
        <p className="summary-note">
          {dashboard.definitions.find(
            (definition) => definition.id === result.kpiId,
          )?.formulaKey === "growth"
            ? "Growth already compares these periods. A third period is needed to compare growth rates."
            : "Choose two periods with a value for this KPI to see the change."}
        </p>
      )}
    </section>
  );
}
