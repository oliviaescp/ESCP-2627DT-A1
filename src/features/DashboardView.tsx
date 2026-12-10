import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { scenarioLabel } from "../domain/businessTemplates";

import type {
  Dashboard,
  DateRange,
  DecisionEntry,
  GuideLesson,
  KpiResult,
  SourceReference,
  Warning,
  WarningReview,
} from "../domain/models";
import { formatMetric } from "../domain/calculations";
import { Sheet } from "../components/Sheet";
import { DashboardProcessingDialog } from "../components/DashboardProcessing";
import { useDashboardTask } from "../app/useDashboardTask";
import { buildDashboard } from "../app/workflow";
import { Icon } from "../components/Icon";
import { Badge } from "../components/Badge";
import { BusinessSummary } from "./BusinessSummary";
import { DashboardFilters } from "./DashboardFilters";
import { DecisionLog, RecordDecision } from "./DecisionLog";
import {
  alertStatus,
  getWarningReview,
  type AlertAction,
} from "../domain/warningReviews";
import { AlertActions } from "../components/AlertActions";
import { ReviewExport } from "./ReviewExport";
import {
  dashboardReview,
  formatPeriod,
  samePeriod,
  targetPresentation,
} from "../domain/dashboardReview";
import { activeFilters } from "../domain/filters";
import type { EvidencePeriod } from "./PeriodComparison";

const TrendChart = lazy(() => import("./TrendChart"));

const statusNames: Record<string, string> = {
  "on-track": "On track",
  watch: "Watch",
  critical: "Needs attention",
  unavailable: "Needs review",
};
function rangeLabel(range: DateRange) {
  return `${range.start} – ${range.end}`;
}
function SourcesEvidence({
  references,
  onReviewSource,
}: {
  references: SourceReference[];
  onReviewSource: (id: string) => void;
}) {
  const grouped = new Map<string, SourceReference[]>();
  for (const reference of references) {
    const key = JSON.stringify([
      reference.sourceId,
      reference.sheet,
      reference.period.start,
      reference.period.end,
      reference.rowCount,
    ]);
    const current = grouped.get(key);
    if (current) current.push(reference);
    else grouped.set(key, [reference]);
  }
  return (
    <div className="stack">
      {references.length === 0 ? (
        <p>No confirmed source supports this result.</p>
      ) : (
        [...grouped].map(([key, fields]) => {
          const [source] = fields;
          const columns = new Set(
            fields.map((field) => `${field.field} → ${field.inputName}`),
          );
          return (
            <div className="notice evidence-source" key={key}>
              <strong>{source.sourceName}</strong>
              <p>
                {rangeLabel(source.period)} · {source.rowCount}{" "}
                {source.rowCount === 1 ? "supporting row" : "supporting rows"}
                {source.sheet && ` · ${source.sheet}`}
              </p>
              <ul aria-label="Mapped fields">
                {[...columns].map((column) => (
                  <li key={column}>{column}</li>
                ))}
              </ul>
              <button
                className="text-button"
                onClick={() => onReviewSource(source.sourceId)}
              >
                Review source <Icon name="arrow" />
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
export function WarningDetails({
  warning,
  review,
  onSaveReview,
  onManageAlert,
  onClose,
  onReviewSource,
}: {
  warning: Warning;
  review?: WarningReview;
  onSaveReview?: (review: WarningReview) => void;
  onManageAlert?: (action: AlertAction) => void;
  onClose: () => void;
  onReviewSource: (id: string) => void;
}) {
  const [note, setNote] = useState(review?.note ?? "");
  const [reviewed, setReviewed] = useState(Boolean(review?.reviewedAt));
  const reviewChanged =
    note.trim() !== (review?.note ?? "") ||
    reviewed !== Boolean(review?.reviewedAt);
  return (
    <Sheet
      title={warning.title}
      eyebrow="Prioritized warning"
      onClose={onClose}
      footer={
        <div className="actions">
          <button className="secondary" onClick={onClose}>
            Close
          </button>
          {onSaveReview && (
            <button
              className="primary"
              disabled={!reviewChanged}
              onClick={() => {
                onSaveReview({
                  note: note.trim(),
                  reviewedAt: reviewed
                    ? (review?.reviewedAt ?? new Date().toISOString())
                    : undefined,
                });
                onClose();
              }}
            >
              Save follow-up
            </button>
          )}
        </div>
      }
    >
      <div className="stack">
        <div className="actions">
          <Badge
            status={
              warning.priority === "high"
                ? "critical"
                : warning.priority === "medium"
                  ? "watch"
                  : "unavailable"
            }
          >
            {warning.priority} priority
          </Badge>
          {review?.resolvedAt && <Badge status="on-track">Resolved</Badge>}
        </div>
        <p>{warning.explanation}</p>
        {onManageAlert && (
          <div className="actions alert-detail-actions">
            <AlertActions
              resolved={!!review?.resolvedAt}
              onAction={onManageAlert}
            />
          </div>
        )}
        {onSaveReview && (
          <section className="panel stack" aria-labelledby="warning-follow-up">
            <h3 id="warning-follow-up">Follow-up</h3>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
              />
              Mark as reviewed
            </label>
            <label className="field">
              What will you check next?
              <textarea
                maxLength={1000}
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Compare the latest invoices against last month's costs"
              />
            </label>
          </section>
        )}
        <section>
          <h3>What changed</h3>
          {warning.changedValues.map((v, i) => (
            <p key={i}>{v}</p>
          ))}
          <p>
            <strong>Rule:</strong> {warning.ruleKey.replaceAll("-", " ")}
          </p>
        </section>
        {warning.impact && (
          <section>
            <h3>Potential impact</h3>
            <p>{warning.impact}</p>
          </section>
        )}
        <section>
          <h3>Source evidence</h3>
          <SourcesEvidence
            references={warning.sourceReferences}
            onReviewSource={(id) => {
              onClose();
              onReviewSource(id);
            }}
          />
        </section>
        {warning.caveats.length > 0 && (
          <section>
            <h3>Data notes</h3>
            {warning.caveats.map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </section>
        )}
        {warning.possibleNextStep && (
          <div className="human-note">
            <h3>Possible next step</h3>
            <p>{warning.possibleNextStep}</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
function KpiEvidence({
  result,
  dashboard,
  onClose,
  onReviewSource,
  onGuideHelp,
}: {
  result: KpiResult;
  dashboard: Dashboard;
  onClose: () => void;
  onReviewSource: (id: string) => void;
  onGuideHelp?: () => void;
}) {
  const def = dashboard.definitions.find((k) => k.id === result.kpiId);
  const { noTarget, withinTolerance, difference } = targetPresentation(
    dashboard,
    result,
  );
  return (
    <Sheet
      title={result.name}
      eyebrow="KPI evidence"
      onClose={onClose}
      footer={
        <div className="actions">
          {onGuideHelp && (
            <button className="text-button" onClick={onGuideHelp}>
              Practice reading evidence
            </button>
          )}
          <button className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      }
    >
      <div className="stack">
        <div>
          <p className="eyebrow">Current value</p>
          <div className="kpi-value">
            {formatMetric(result.value, result.unit)}
          </div>
          <Badge
            status={noTarget || withinTolerance ? undefined : result.status}
          >
            {noTarget
              ? "No target"
              : withinTolerance
                ? "Within tolerance"
                : statusNames[result.status]}
          </Badge>
        </div>
        <section>
          <h3>Calculation</h3>
          <p>{def?.description}</p>
          <div className="notice">
            <code>{result.formula}</code>
            {Object.entries(result.operands).map(([name, value]) => (
              <p key={name}>
                {name.replaceAll("_", " ")}:{" "}
                {new Intl.NumberFormat("en-GB", {
                  maximumFractionDigits: 4,
                }).format(value)}
              </p>
            ))}
          </div>
        </section>
        <section>
          <h3>Reporting and comparison</h3>
          <p>Reporting: {rangeLabel(result.period)}</p>
          <p>
            Compared with:{" "}
            {result.comparisonPeriod
              ? rangeLabel(result.comparisonPeriod)
              : "No comparison period"}
          </p>
          <p>
            Previous: {formatMetric(result.previousValue, result.unit)} · Trend:{" "}
            {result.trend}
          </p>
          <p>
            {result.target === undefined
              ? "No target set"
              : `Target: ${formatMetric(result.target, result.unit)}`}
            {difference && ` · ${difference}`}
          </p>
          {def && (
            <p>
              Watch at {def.warningThreshold}% adverse target deviation; needs
              attention at {def.criticalThreshold}%. Percentage KPI deltas are
              percentage points; thresholds are relative deviations from the
              target.
            </p>
          )}
        </section>
        <section>
          <h3>Source evidence</h3>
          <SourcesEvidence
            references={result.sourceReferences}
            onReviewSource={(id) => {
              onClose();
              onReviewSource(id);
            }}
          />
        </section>
        {result.qualityNotes.length > 0 && (
          <section>
            <h3>Data notes</h3>
            {result.qualityNotes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </section>
        )}
      </div>
    </Sheet>
  );
}

function PeriodEvidence({
  result,
  scope,
  onClose,
  onReviewSource,
}: {
  result: KpiResult;
  scope: EvidencePeriod;
  onClose: () => void;
  onReviewSource: (id: string) => void;
}) {
  const comparison = scope === "comparison";
  const range = comparison ? result.comparisonPeriod : result.period;
  const name = comparison ? "Comparison evidence" : "Reporting evidence";
  const baseline = comparison ? result.operands.previous_revenue : undefined;
  return (
    <Sheet
      title={`${result.name} · ${name}`}
      onClose={onClose}
      footer={
        <button className="secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="stack">
        {range && <p>{formatPeriod(range)}</p>}
        {baseline !== undefined && (
          <p className="eyebrow">Comparison revenue</p>
        )}
        <p className="kpi-value">
          {formatMetric(
            baseline ?? (comparison ? result.previousValue : result.value),
            baseline === undefined ? result.unit : "currency",
          )}
        </p>
        <p>
          <strong>Calculation</strong> {result.formula}
        </p>
        <h3>Source evidence</h3>
        <SourcesEvidence
          references={result.sourceReferences.filter(
            (reference) => range && samePeriod(reference.period, range),
          )}
          onReviewSource={(id) => {
            onClose();
            onReviewSource(id);
          }}
        />
      </div>
    </Sheet>
  );
}

export function DashboardView({
  dashboard,
  freshnessDays = 45,
  onEdit,
  onRecover,
  onUpdate,
  onReviewSource,
  onSaveReview,
  onRecordDecision,
  onManageAlert,
  onGuideHelp,
}: {
  dashboard: Dashboard;
  freshnessDays?: number;
  onEdit?: () => void;
  onRecover?: (kind: "source" | "mapping") => void;
  onUpdate: (d: Dashboard) => void;
  onReviewSource: (id: string) => void;
  onSaveReview?: (warning: Warning, review: WarningReview) => void;
  onRecordDecision?: (entry: DecisionEntry) => void;
  onManageAlert?: (warning: Warning, action: AlertAction) => void;
  onGuideHelp?: (lesson: GuideLesson) => void;
}) {
  const [detail, setDetail] = useState<KpiResult | null>(null),
    [warning, setWarning] = useState<Warning | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [decisionEvidence, setDecisionEvidence] = useState<string | null>(null);
  const decisionLog = useRef<HTMLDetailsElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const {
    phase: analysisPhase,
    start: startAnalysis,
    cancel: cancelAnalysis,
  } = useDashboardTask("analyze");
  const [periodEvidence, setPeriodEvidence] = useState<{
    result: KpiResult;
    period: EvidencePeriod;
  } | null>(null);
  const [viewChange, setViewChange] = useState<{
    before: KpiResult[];
    id: number;
  } | null>(null);
  const { issue, warnings: visibleWarnings } = dashboardReview(dashboard);
  const warnings = visibleWarnings.filter(
    (item) => alertStatus(getWarningReview(dashboard, item)) !== "resolved",
  );
  const selectedAlertDeleted =
    warning && alertStatus(getWarningReview(dashboard, warning)) === "deleted";
  useEffect(() => {
    if (selectedAlertDeleted) setWarning(null);
  }, [selectedAlertDeleted]);
  const noValues = dashboard.kpiResults.every(
    (result) => result.value === undefined,
  );
  const noRows = dashboard.kpiResults.some((result) =>
    result.sourceReferences.some(
      (reference) =>
        samePeriod(reference.period, result.period) && reference.rowCount === 0,
    ),
  );
  const filtered = activeFilters(dashboard.filters).length > 0;
  const changed =
    viewChange && viewChange.before !== dashboard.kpiResults
      ? new Set(
          dashboard.kpiResults
            .filter((result, index) => {
              const before = viewChange.before[index];
              return (
                before &&
                (before.value !== result.value ||
                  before.previousValue !== result.previousValue ||
                  before.status !== result.status)
              );
            })
            .map((result) => result.id),
        )
      : null;
  const applyView = (next: Dashboard) => {
    startAnalysis(
      () => buildDashboard(next, next.name, next, freshnessDays),
      (built) => {
        setViewChange({
          before: dashboard.kpiResults,
          id: (viewChange?.id ?? 0) + 1,
        });
        onUpdate(built);
        setFilterOpen(false);
      },
    );
  };
  const actions = (
    <>
      {onEdit && (
        <button className="secondary" onClick={onEdit}>
          <Icon name="edit" /> Edit dashboard
        </button>
      )}
      <button className="secondary" onClick={() => setExportOpen(true)}>
        <Icon name="download" /> Export review
      </button>
    </>
  );
  const cards = (
    <div className="kpi-grid">
      {dashboard.kpiResults.map((k) => {
        const { noTarget, withinTolerance, difference } = targetPresentation(
          dashboard,
          k,
        );
        return (
          <article className="kpi-card" key={k.id}>
            {changed?.has(k.id) && (
              <span
                className="kpi-update-flash"
                key={viewChange?.id}
                aria-hidden="true"
              />
            )}
            <div className="card-top">
              <h3>{k.name}</h3>
              <Badge
                status={withinTolerance || noTarget ? undefined : k.status}
              >
                {noTarget
                  ? "No target"
                  : withinTolerance
                    ? "Within tolerance"
                    : statusNames[k.status]}
              </Badge>
            </div>
            <div className="kpi-value">
              {formatMetric(k.value, k.unit, true)}
            </div>
            <div className="kpi-meta">
              {k.target !== undefined && (
                <span>Target {formatMetric(k.target, k.unit, true)}</span>
              )}
              {!noTarget && (
                <strong className={withinTolerance ? "" : k.status}>
                  {difference ??
                    (k.value === undefined
                      ? "No valid result"
                      : "No comparable target")}
                </strong>
              )}
              <span>Trend: {k.trend}</span>
            </div>
            <button
              className="card-footer"
              onClick={() => setDetail(k)}
              aria-label={`View evidence for ${k.name}`}
            >
              View evidence <Icon name="chevron" size={16} />
            </button>
          </article>
        );
      })}
    </div>
  );
  return (
    <div className="stack dashboard-view">
      <header className="dashboard-heading">
        <div>
          <p className="eyebrow">
            {scenarioLabel(dashboard.context)} dashboard
          </p>
          <h1>{dashboard.name}</h1>
        </div>
        <div className="actions dashboard-action-row">{actions}</div>
        <details
          className="dashboard-mobile-actions"
          onKeyDown={(event) => {
            if (event.key === "Escape" && event.currentTarget.open) {
              event.preventDefault();
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}
        >
          <summary className="secondary">
            More <Icon name="chevron" size={14} />
          </summary>
          <div className="dashboard-more-menu">{actions}</div>
        </details>
      </header>
      <BusinessSummary
        dashboard={dashboard}
        onReviewKpi={setDetail}
        onReviewWarning={setWarning}
        onRecordDecision={(evidence) => setDecisionEvidence(evidence?.id ?? "")}
        onViewDecision={() => {
          if (!decisionLog.current) return;
          decisionLog.current.open = true;
          decisionLog.current
            .querySelector("summary")
            ?.focus({ preventScroll: true });
          decisionLog.current.scrollIntoView({ block: "start" });
        }}
      />
      <DashboardFilters
        dashboard={dashboard}
        onUpdate={applyView}
        open={filterOpen}
        onOpenChange={setFilterOpen}
        changedKpis={changed?.size}
        onGuideHelp={onGuideHelp && (() => onGuideHelp("filters"))}
      />
      <p className="sr-only" role="status" aria-atomic="true">
        {changed && (
          <span key={viewChange?.id}>
            {formatPeriod(dashboard.dateRange)} applied.{" "}
            {changed.size
              ? `${changed.size} ${changed.size === 1 ? "KPI" : "KPIs"} updated.`
              : "KPI values unchanged."}
          </span>
        )}
      </p>
      <section aria-labelledby="performance-heading">
        <div className="section-heading">
          <h2 id="performance-heading">Key performance</h2>
        </div>
        {noValues && (
          <div className="panel dashboard-recovery">
            <h3>
              {issue?.kind === "source"
                ? "Add a data source"
                : issue
                  ? "Confirm source mappings"
                  : !dashboard.kpiResults.length
                    ? "Choose your KPIs"
                    : noRows
                      ? "No records for this view"
                      : "No KPI values yet"}
            </h3>
            <p>
              {issue
                ? `${issue.count} ${issue.count === 1 ? "KPI needs" : "KPIs need"} ${issue.kind === "source" ? "a source with dates and values." : "confirmed date and value fields from the same source."}`
                : !dashboard.kpiResults.length
                  ? "Choose the measures that support this decision."
                  : noRows
                    ? filtered
                      ? "There are no matching records in this reporting period with the current filters."
                      : "There are no source records in this reporting period."
                    : filtered
                      ? "Clear the filters to check whether the selected fields are preventing a calculation."
                      : "KPI evidence shows which data or calculation needs attention."}
            </p>
            <div className="actions">
              {issue && onRecover ? (
                <button
                  className="primary"
                  onClick={() => onRecover(issue.kind)}
                >
                  {issue.kind === "source"
                    ? "Upload a source"
                    : "Review mappings"}
                </button>
              ) : !dashboard.kpiResults.length && onEdit ? (
                <button className="primary" onClick={onEdit}>
                  Choose KPIs
                </button>
              ) : noRows || filtered ? (
                <>
                  {filtered && (
                    <button
                      className="primary"
                      onClick={() => applyView({ ...dashboard, filters: {} })}
                    >
                      Clear filters
                    </button>
                  )}
                  {noRows ? (
                    <button
                      className={filtered ? "secondary" : "primary"}
                      onClick={() => setFilterOpen(true)}
                    >
                      Adjust dates
                    </button>
                  ) : (
                    <button
                      className="secondary"
                      onClick={() => setDetail(dashboard.kpiResults[0])}
                    >
                      Open KPI evidence
                    </button>
                  )}
                </>
              ) : (
                dashboard.kpiResults.length > 0 && (
                  <button
                    className="primary"
                    onClick={() => setDetail(dashboard.kpiResults[0])}
                  >
                    Open KPI evidence
                  </button>
                )
              )}
            </div>
          </div>
        )}
        {dashboard.kpiResults.length > 0 &&
          (noValues ? (
            <details className="pending-kpis">
              <summary>Show KPI details</summary>
              {cards}
            </details>
          ) : (
            cards
          ))}
      </section>
      <div
        className={
          issue || (noValues && !warnings.length)
            ? "stack"
            : "dashboard-columns"
        }
      >
        {!issue && (
          <Suspense
            fallback={
              <div className="panel trend-loading" role="status">
                <span>Loading trends…</span>
                <span className="trend-skeleton" aria-hidden="true" />
              </div>
            }
          >
            <TrendChart
              dashboard={dashboard}
              onUpdate={onUpdate}
              onEditPeriods={() => setFilterOpen(true)}
              onEvidence={(result, period) =>
                setPeriodEvidence({ result, period })
              }
            />
          </Suspense>
        )}
        {(!noValues || warnings.length > 0) && (
          <section className="panel attention-panel">
            <div className="section-heading">
              <h2>Needs your attention</h2>
              <small>
                {warnings.length}{" "}
                {warnings.length === 1 ? "warning" : "warnings"}
              </small>
            </div>
            {warnings.map((w) => (
              <button
                key={w.id}
                className="warning-row"
                onClick={() => setWarning(w)}
              >
                <span
                  className={`warning-icon ${w.priority === "high" ? "high" : "medium"}`}
                >
                  <Icon name="warning" />
                </span>
                <span className="warning-copy">
                  <strong>{w.title}</strong>
                  <small>
                    {w.priority} priority · {w.changedValues[0] ?? w.ruleKey}
                    {getWarningReview(dashboard, w)?.reviewedAt &&
                      " · Reviewed"}
                  </small>
                </span>
                <Icon name="chevron" />
              </button>
            ))}
            {!warnings.length && (
              <p>There are no current alerts for this view.</p>
            )}
          </section>
        )}
      </div>
      <DecisionLog ref={decisionLog} entries={dashboard.decisions ?? []} />
      {dashboard.assumptions.length > 0 && (
        <details className="panel">
          <summary>Decision and assumptions</summary>
          {dashboard.assumptions.map((a) => (
            <div key={a.id}>
              <h3>{a.title}</h3>
              <p>{a.description}</p>
              <p>Expected outcome: {a.expectedOutcome}</p>
            </div>
          ))}
        </details>
      )}
      {detail && (
        <KpiEvidence
          result={detail}
          dashboard={dashboard}
          onClose={() => setDetail(null)}
          onReviewSource={onReviewSource}
          onGuideHelp={onGuideHelp && (() => onGuideHelp("evidence"))}
        />
      )}{" "}
      {warning && !selectedAlertDeleted && (
        <WarningDetails
          warning={warning}
          onClose={() => setWarning(null)}
          onReviewSource={onReviewSource}
          review={getWarningReview(dashboard, warning)}
          onSaveReview={
            onSaveReview && ((review) => onSaveReview(warning, review))
          }
          onManageAlert={
            onManageAlert && ((action) => onManageAlert(warning, action))
          }
        />
      )}
      {periodEvidence && (
        <PeriodEvidence
          result={periodEvidence.result}
          scope={periodEvidence.period}
          onClose={() => setPeriodEvidence(null)}
          onReviewSource={onReviewSource}
        />
      )}
      {exportOpen && (
        <ReviewExport
          dashboard={dashboard}
          onClose={() => setExportOpen(false)}
        />
      )}
      {decisionEvidence !== null && (
        <RecordDecision
          dashboard={dashboard}
          initialEvidence={decisionEvidence}
          onClose={() => setDecisionEvidence(null)}
          onSave={(entry) => {
            if (onRecordDecision) onRecordDecision(entry);
            else
              onUpdate({
                ...dashboard,
                decisions: [entry, ...(dashboard.decisions ?? [])],
              });
            setDecisionEvidence(null);
          }}
        />
      )}
      {analysisPhase !== null && (
        <DashboardProcessingDialog
          title="Analyzing dashboard"
          kind="analyze"
          phase={analysisPhase}
          onCancel={cancelAnalysis}
        />
      )}
    </div>
  );
}
