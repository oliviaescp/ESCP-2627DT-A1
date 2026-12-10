import { useMemo, useState } from "react";
import { scenarioLabel } from "../domain/businessTemplates";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceDot,
  Cell,
} from "recharts";
import type {
  Dashboard,
  DateRange,
  GuideLesson,
  KpiResult,
  SourceReference,
  Warning,
  WarningReview,
} from "../domain/models";
import { calculateKpi, formatMetric } from "../domain/calculations";
import { Sheet } from "../components/Sheet";
import { Icon } from "../components/Icon";
import { Badge } from "../components/Badge";
import { BusinessSummary } from "./BusinessSummary";
import { DashboardFilters } from "./DashboardFilters";
import { getWarningReview } from "../domain/warningReviews";
import { ReviewExport } from "./ReviewExport";
import {
  dashboardReview,
  formatPeriod,
  samePeriod,
  targetPresentation,
} from "../domain/dashboardReview";
import { activeFilters } from "../domain/filters";
import { getMonthRanges } from "../domain/sampleScenarios";
import { PeriodComparison, type EvidencePeriod } from "./PeriodComparison";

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
  onClose,
  onReviewSource,
}: {
  warning: Warning;
  review?: WarningReview;
  onSaveReview?: (review: WarningReview) => void;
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
        <p>{warning.explanation}</p>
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
  const { withinTolerance, difference } = targetPresentation(dashboard, result);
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
          <Badge status={withinTolerance ? undefined : result.status}>
            {withinTolerance ? "Within tolerance" : statusNames[result.status]}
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
            Target: {formatMetric(result.target, result.unit)}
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
        <p className="kpi-value">
          {formatMetric(
            comparison ? result.previousValue : result.value,
            result.unit,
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

function TrendChart({
  dashboard,
  onUpdate,
  onEditPeriods,
  onEvidence,
}: {
  dashboard: Dashboard;
  onUpdate: (d: Dashboard) => void;
  onEditPeriods: () => void;
  onEvidence: (result: KpiResult, period: EvidencePeriod) => void;
}) {
  const [metricId, setMetricId] = useState("revenue");
  const [comparing, setComparing] = useState(false);
  const info = useMemo(() => {
    const defs = dashboard.definitions.filter(
      (definition) => definition.requiredInputs.length,
    );
    const revenue = defs.find(
      (d) => d.id === "revenue" || d.id === "consulting-revenue",
    );
    const selected =
      metricId === "revenue"
        ? (revenue ?? defs[0])
        : (defs.find((d) => d.id === metricId) ?? defs[0]);
    if (!selected) return null;
    const periods = dashboard.sources.flatMap((s) =>
      s.period ? [s.period] : [],
    );
    const range = periods.length
      ? {
          start: periods.map((p) => p.start).sort()[0],
          end: periods
            .map((p) => p.end)
            .sort()
            .at(-1)!,
        }
      : dashboard.dateRange;
    const result = calculateKpi(
      selected,
      dashboard.sources,
      dashboard.mappings,
      range,
      undefined,
      dashboard.filters,
    );
    const food = defs.find((d) => d.id === "food-cost");
    const cost =
      selected.unit === "currency" && food
        ? calculateKpi(
            {
              ...food,
              requiredInputs: ["food_cost"],
              formulaKey: "sum",
              unit: "currency",
            },
            dashboard.sources,
            dashboard.mappings,
            range,
            undefined,
            dashboard.filters,
          )
        : undefined;
    const dates = [
      ...new Set([
        ...result.series.map((p) => p.date),
        ...(cost?.series.map((p) => p.date) ?? []),
      ]),
    ].sort();
    return {
      selected,
      result,
      range,
      data: dates.map((date) => ({
        date,
        value: result.series.find((p) => p.date === date)?.value,
        cost: cost?.series.find((p) => p.date === date)?.value,
      })),
      hasCost: !!cost?.series.length,
    };
  }, [dashboard, metricId]);
  if (!info) return null;
  const { data, selected, result, range, hasCost } = info;
  const scopedResult = dashboard.kpiResults.find(
    (kpi) => kpi.kpiId === selected.id,
  );
  const monthRoles = (date: string) => {
    const monthEnd = getMonthRanges(date).dateRange.end;
    const overlaps = (period: DateRange) =>
      date <= period.end && monthEnd >= period.start;
    return {
      reporting: overlaps(dashboard.dateRange),
      comparison: overlaps(dashboard.comparisonPeriod),
    };
  };
  const comparisonInk = (date: string) => {
    const { reporting, comparison } = monthRoles(date);
    return reporting
      ? "var(--accent)"
      : comparison
        ? "var(--ink)"
        : "var(--line)";
  };
  const common = (
    <>
      <CartesianGrid stroke="var(--line)" vertical={false} />
      <XAxis
        dataKey="date"
        tick={{ fontSize: 11, fill: "var(--muted)" }}
        tickFormatter={(d) => String(d).slice(0, 7)}
        tickLine={false}
        axisLine={false}
      />
      <YAxis
        width={48}
        tick={{ fontSize: 10, fill: "var(--muted)" }}
        tickFormatter={(v) => formatMetric(Number(v), selected.unit, true)}
        tickLine={false}
        axisLine={false}
      />
      <Tooltip
        formatter={(v) => formatMetric(Number(v), selected.unit)}
        contentStyle={{
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: 12,
          color: "var(--ink)",
        }}
      />
      {selected.target !== undefined && (
        <ReferenceLine
          y={selected.target}
          stroke="var(--green)"
          strokeDasharray="3 3"
        />
      )}
    </>
  );
  return (
    <section className="panel stack trend-panel">
      <div className="section-heading trend-heading">
        <div>
          <h2>{hasCost ? "Revenue & cost trend" : `${selected.name} trend`}</h2>
          <p>Monthly values · {rangeLabel(range)}</p>
        </div>
        {scopedResult && (
          <button
            className="secondary"
            aria-expanded={comparing}
            onClick={() => setComparing(!comparing)}
          >
            Compare periods <Icon name="chevron" size={14} />
          </button>
        )}
      </div>
      <div className="trend-controls">
        <label className="field">
          Trend metric
          <select
            value={selected.id}
            onChange={(e) => setMetricId(e.target.value)}
          >
            {dashboard.definitions
              .filter((definition) => definition.requiredInputs.length)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          Chart style
          <select
            value={dashboard.chartType}
            onChange={(e) =>
              onUpdate({
                ...dashboard,
                chartType: e.target.value as Dashboard["chartType"],
              })
            }
          >
            <option value="line">Line chart</option>
            <option value="bar">Bar chart</option>
          </select>
        </label>
      </div>
      {comparing && scopedResult && (
        <PeriodComparison
          dashboard={dashboard}
          result={scopedResult}
          onEditPeriods={onEditPeriods}
          onEvidence={(period) => onEvidence(scopedResult, period)}
        />
      )}
      <p className="legend">
        {selected.name}
        {hasCost &&
          (dashboard.chartType === "line"
            ? " · Food cost (dashed amber)"
            : " · Food cost (amber)")}
        {selected.target !== undefined && " · Target (green)"}
      </p>
      {comparing && data.length > 0 && (
        <p className="comparison-legend">
          <span>
            <i className="reporting-marker" /> Reporting months
          </span>
          <span>
            <i className="comparison-marker" /> Comparison months
          </span>
        </p>
      )}
      {data.length > 0 ? (
        <div
          style={{ width: "100%", height: 220, minWidth: 0, overflow: "clip" }}
          aria-label={`${selected.name} monthly trend. Supporting values follow.`}
          role="img"
        >
          <ResponsiveContainer width="100%" height="100%">
            {dashboard.chartType === "bar" ? (
              <BarChart data={data} accessibilityLayer={false}>
                {common}
                <Bar
                  isAnimationActive={false}
                  dataKey="value"
                  name={selected.name}
                  fill="var(--accent)"
                >
                  {comparing &&
                    data.map(({ date }) => (
                      <Cell key={date} fill={comparisonInk(date)} />
                    ))}
                </Bar>
                {hasCost && (
                  <Bar
                    isAnimationActive={false}
                    dataKey="cost"
                    name="Food cost"
                    fill="var(--amber)"
                  />
                )}
              </BarChart>
            ) : (
              <LineChart data={data} accessibilityLayer={false}>
                {common}
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="value"
                  name={selected.name}
                  stroke={comparing ? "var(--muted)" : "var(--accent)"}
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                {comparing &&
                  data.flatMap(({ date, value }) => {
                    if (value === undefined) return [];
                    const { reporting, comparison } = monthRoles(date);
                    return reporting || comparison
                      ? [
                          <ReferenceDot
                            key={date}
                            x={date}
                            y={value}
                            fill={comparisonInk(date)}
                            stroke={
                              reporting && comparison
                                ? "var(--ink)"
                                : "var(--surface)"
                            }
                            r={5}
                          />,
                        ]
                      : [];
                  })}
                {hasCost && (
                  <Line
                    isAnimationActive={false}
                    dataKey="cost"
                    name="Food cost"
                    stroke="var(--amber)"
                    strokeDasharray="4 4"
                    dot={false}
                  />
                )}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="notice">
          No confirmed data is available for this trend. Review source mappings
          before interpreting the dashboard.
        </p>
      )}
      <p>
        {comparing
          ? "Highlighted months overlap the selected periods. The comparison uses the exact date ranges above."
          : "Chart shows the available source history. Targets apply to their configured period length."}
      </p>
      <details>
        <summary>Trend values and data notes</summary>
        <div className="stack">
          {data.map((row) => (
            <div className="notice" key={row.date}>
              <strong>{row.date}</strong>
              <p>
                {selected.name}: {formatMetric(row.value, selected.unit)}
              </p>
              {hasCost && (
                <p>Food cost: {formatMetric(row.cost, "currency")}</p>
              )}
            </div>
          ))}
          {result.qualityNotes.map((note, i) => (
            <p key={i}>{note}</p>
          ))}
        </div>
      </details>
    </section>
  );
}
export function DashboardView({
  dashboard,
  onEdit,
  onRecover,
  onUpdate,
  onReviewSource,
  onSaveReview,
  onGuideHelp,
}: {
  dashboard: Dashboard;
  onEdit?: () => void;
  onRecover?: (kind: "source" | "mapping") => void;
  onUpdate: (d: Dashboard) => void;
  onReviewSource: (id: string) => void;
  onSaveReview?: (warning: Warning, review: WarningReview) => void;
  onGuideHelp?: (lesson: GuideLesson) => void;
}) {
  const [detail, setDetail] = useState<KpiResult | null>(null),
    [warning, setWarning] = useState<Warning | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [periodEvidence, setPeriodEvidence] = useState<{
    result: KpiResult;
    period: EvidencePeriod;
  } | null>(null);
  const [viewChange, setViewChange] = useState<{
    before: KpiResult[];
    id: number;
  } | null>(null);
  const { issue, warnings } = dashboardReview(dashboard);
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
    setViewChange({
      before: dashboard.kpiResults,
      id: (viewChange?.id ?? 0) + 1,
    });
    onUpdate(next);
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
  const sampleLabel =
    dashboard.sources.length === 0
      ? "No sources"
      : dashboard.sources.every((s) => s.isSample)
        ? "Sample data"
        : dashboard.sources.some((s) => s.isSample)
          ? "Mixed sample & local"
          : "Local uploads";
  const cards = (
    <div className="kpi-grid">
      {dashboard.kpiResults.map((k) => {
        const { withinTolerance, difference } = targetPresentation(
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
              <Badge status={withinTolerance ? undefined : k.status}>
                {withinTolerance ? "Within tolerance" : statusNames[k.status]}
              </Badge>
            </div>
            <div className="kpi-value">
              {formatMetric(k.value, k.unit, true)}
            </div>
            <div className="kpi-meta">
              <span>Target {formatMetric(k.target, k.unit, true)}</span>
              <strong className={withinTolerance ? "" : k.status}>
                {difference ??
                  (k.value === undefined
                    ? "No valid result"
                    : "No comparable target")}
              </strong>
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
          <p className="subtitle">{dashboard.context.goal}</p>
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
      <DashboardFilters
        dashboard={dashboard}
        onUpdate={applyView}
        sourceLabel={sampleLabel}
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
      {!noValues && (
        <BusinessSummary
          dashboard={dashboard}
          onReviewKpi={setDetail}
          onReviewWarning={setWarning}
        />
      )}
      <section aria-labelledby="performance-heading">
        <div className="section-heading">
          <h2 id="performance-heading">Key performance</h2>
          <small className="dashboard-updated">
            Updated {new Date(dashboard.updatedAt).toLocaleString()}
          </small>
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
              ) : noRows ? (
                <>
                  {filtered && (
                    <button
                      className="primary"
                      onClick={() => applyView({ ...dashboard, filters: {} })}
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    className={filtered ? "secondary" : "primary"}
                    onClick={() => setFilterOpen(true)}
                  >
                    Adjust dates
                  </button>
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
          <TrendChart
            dashboard={dashboard}
            onUpdate={onUpdate}
            onEditPeriods={() => setFilterOpen(true)}
            onEvidence={(result, period) =>
              setPeriodEvidence({ result, period })
            }
          />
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
              <p>No rule-based warnings in this reporting period.</p>
            )}
          </section>
        )}
      </div>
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
      {warning && (
        <WarningDetails
          warning={warning}
          onClose={() => setWarning(null)}
          onReviewSource={onReviewSource}
          review={getWarningReview(dashboard, warning)}
          onSaveReview={
            onSaveReview && ((review) => onSaveReview(warning, review))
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
    </div>
  );
}
