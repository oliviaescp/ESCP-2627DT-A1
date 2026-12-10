import { createPortal } from "react-dom";
import { Sheet } from "../components/Sheet";
import { Icon } from "../components/Icon";
import { formatMetric } from "../domain/calculations";
import { activeFilters, describeFilters, filterLabel } from "../domain/filters";
import type { Dashboard } from "../domain/models";
import { getWarningReview } from "../domain/warningReviews";
import {
  comparisonChange,
  dashboardReview,
  formatPeriod,
  samePeriod,
  targetPresentation,
} from "../domain/dashboardReview";
import { decisionLabels } from "./DecisionLog";

const shorten = (text: string, max: number) => {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

const status = {
  "on-track": "On track",
  watch: "Watch",
  critical: "Needs attention",
  unavailable: "Unavailable",
};

export function ReviewExport({
  dashboard,
  onClose,
}: {
  dashboard: Dashboard;
  onClose: () => void;
}) {
  const kpis = dashboard.kpiResults.slice(0, 4);
  const priorities = { high: 0, medium: 1, low: 2 };
  const { issue, warnings: independentWarnings } = dashboardReview(dashboard);
  const warnings = independentWarnings
    .map((warning) => ({
      warning,
      review: getWarningReview(dashboard, warning),
    }))
    .sort(
      (a, b) =>
        Number(Boolean(b.review?.note)) - Number(Boolean(a.review?.note)) ||
        priorities[a.warning.priority] - priorities[b.warning.priority],
    )
    .slice(0, 3);
  const filters = activeFilters(dashboard.filters);
  const decision = dashboard.decisions?.[0];
  const decisionSources = [
    ...new Set(decision?.evidence?.sources.map(({ sourceName }) => sourceName)),
  ];
  const decisionUsesDifferentView =
    decision &&
    (!samePeriod(decision.reportingPeriod, dashboard.dateRange) ||
      !samePeriod(decision.comparisonPeriod, dashboard.comparisonPeriod) ||
      describeFilters(decision.filters) !== describeFilters(dashboard.filters));
  const filterSummary = filters
    .map(({ field, values }) => {
      const visible = values.slice(0, 3).map((value) => shorten(value, 22));
      if (values.length > visible.length)
        visible.push(`+${values.length - visible.length} more`);
      return `${filterLabel(field)}: ${visible.join(", ")}`;
    })
    .join(" · ");
  const references = new Map<string, Set<string>>();
  for (const ref of [
    ...kpis.flatMap((kpi) => kpi.sourceReferences),
    ...warnings.flatMap(({ warning }) => warning.sourceReferences),
  ]) {
    if (!references.has(ref.sourceName))
      references.set(ref.sourceName, new Set());
    references.get(ref.sourceName)!.add(ref.field);
  }

  return createPortal(
    <Sheet
      className="review-export-sheet"
      title="Export review"
      scrollLabel="Review preview"
      onClose={onClose}
      footer={
        <div className="actions">
          <button className="secondary" onClick={onClose}>
            Close
          </button>
          <button className="primary" onClick={() => window.print()}>
            <Icon name="download" /> Print or save PDF
          </button>
        </div>
      }
    >
      <article className="review-document" aria-label="Dashboard review">
        <header>
          <p className="eyebrow">
            dAIshi · Dashboard review
            {decision?.includesSample ||
            dashboard.sources.some((source) => source.isSample)
              ? " · Includes sample data"
              : ""}
          </p>
          <h2>{shorten(dashboard.name, 100)}</h2>
          <p>
            <strong>Decision goal</strong>{" "}
            {shorten(dashboard.context.goal, 190) || "No goal recorded"}
          </p>
        </header>
        <dl className="review-context">
          <div>
            <dt>Reporting period</dt>
            <dd>
              {dashboard.dateRange.start} – {dashboard.dateRange.end}
            </dd>
          </div>
          <div>
            <dt>Comparison period</dt>
            <dd>
              {dashboard.comparisonPeriod.start} –{" "}
              {dashboard.comparisonPeriod.end}
            </dd>
          </div>
          <div>
            <dt>Active filters</dt>
            <dd>{shorten(filterSummary, 220) || "All records"}</dd>
          </div>
        </dl>
        {decision && (
          <section aria-label="Recorded decision">
            <h3>Recorded decision</h3>
            <p>
              <strong>{decisionLabels[decision.outcome]}</strong> ·{" "}
              <time dateTime={decision.recordedAt}>
                {new Date(decision.recordedAt).toLocaleDateString()}
              </time>
            </p>
            <p>{decision.rationale}</p>
            {(decisionUsesDifferentView ||
              decision.goal !== dashboard.context.goal) && (
              <p>
                {decision.goal !== dashboard.context.goal &&
                  `${shorten(decision.goal, 120)} · `}
                {formatPeriod(decision.reportingPeriod)} vs{" "}
                {formatPeriod(decision.comparisonPeriod)} ·{" "}
                {shorten(describeFilters(decision.filters), 100)}
              </p>
            )}
            {decision.evidence && (
              <p>
                {decision.evidence.name}:{" "}
                {formatMetric(decision.evidence.value, decision.evidence.unit)}
                {decisionSources.length > 0 &&
                  ` · ${shorten(decisionSources.join(", "), 100)}`}
              </p>
            )}
          </section>
        )}
        <section>
          <h3>Key findings</h3>
          {kpis.length ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">KPI</th>
                  <th scope="col">Current</th>
                  <th scope="col">Comparison</th>
                  <th scope="col">Change</th>
                </tr>
              </thead>
              <tbody>
                {kpis.map((kpi) => {
                  const change = comparisonChange(kpi);
                  const { noTarget, withinTolerance } = targetPresentation(
                    dashboard,
                    kpi,
                  );
                  return (
                    <tr key={kpi.id}>
                      <th scope="row">
                        {shorten(kpi.name, 56)}
                        <small>
                          {noTarget
                            ? "No target"
                            : withinTolerance
                              ? "Within tolerance"
                              : status[kpi.status]}
                        </small>
                      </th>
                      <td>{formatMetric(kpi.value, kpi.unit)}</td>
                      <td>{formatMetric(kpi.previousValue, kpi.unit)}</td>
                      <td>
                        {change ? (
                          <>
                            {change.absolute}
                            {change.relative && (
                              <small>{change.relative}</small>
                            )}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p>No KPIs selected.</p>
          )}
          {dashboard.kpiResults.length > kpis.length && (
            <small>
              Showing {kpis.length} of {dashboard.kpiResults.length} KPIs in
              dashboard order.
            </small>
          )}
        </section>
        <section>
          <h3>Warnings and follow-ups</h3>
          {issue && (
            <p>
              {issue.count} {issue.count === 1 ? "KPI needs" : "KPIs need"}{" "}
              {issue.kind === "source" ? "a source." : "confirmed mappings."}
            </p>
          )}
          {warnings.length ? (
            <ul>
              {warnings.map(({ warning, review }) => (
                <li key={warning.id}>
                  <strong>{shorten(warning.title, 100)}</strong> ·{" "}
                  {review?.resolvedAt
                    ? "Resolved"
                    : review?.reviewedAt
                      ? "Reviewed"
                      : "Open"}
                  <p>
                    {shorten(
                      warning.changedValues[0] ?? warning.explanation,
                      150,
                    )}
                  </p>
                  {review?.note && (
                    <p>
                      <strong>Next check</strong> {shorten(review.note, 140)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            !issue && <p>No warnings in this view.</p>
          )}
          {independentWarnings.length > warnings.length && (
            <small>
              Showing {warnings.length} of {independentWarnings.length}{" "}
              warnings.
            </small>
          )}
        </section>
        <section>
          <h3>Source references</h3>
          {references.size > 0 ? (
            <ul>
              {[...references].map(([file, fields]) => (
                <li key={file}>
                  <strong>{shorten(file, 75)}</strong> ·{" "}
                  {shorten([...fields].join(", "), 88)}
                </li>
              ))}
            </ul>
          ) : (
            <p>No confirmed sources in this view.</p>
          )}
        </section>
      </article>
    </Sheet>,
    document.body,
  );
}
