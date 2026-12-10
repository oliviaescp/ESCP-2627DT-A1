import { useMemo, useState } from "react";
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
import type { Dashboard, DateRange, KpiResult } from "../domain/models";
import { calculateKpi, formatMetric } from "../domain/calculations";
import { formatPeriod } from "../domain/dashboardReview";
import { getMonthRanges, reportingMonthLabel } from "../domain/sampleScenarios";
import { Icon } from "../components/Icon";
import { PeriodComparison, type EvidencePeriod } from "./PeriodComparison";
import { monthlyGrowth, monthlyTrendRows } from "../domain/trendHistory";

export default function TrendChart({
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
  const [tableView, setTableView] = useState(false);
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
    const isGrowth = selected.formulaKey === "growth";
    const result = calculateKpi(
      isGrowth
        ? {
            ...selected,
            formulaKey: "sum",
            unit: "currency",
            target: undefined,
          }
        : selected,
      dashboard.sources,
      dashboard.mappings,
      range,
      undefined,
      dashboard.filters,
    );
    const food = defs.find((d) => d.id === "food-cost");
    const cost =
      selected.id === "revenue" && food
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
    const series = isGrowth ? monthlyGrowth(result.series) : result.series;
    return {
      selected,
      result,
      range,
      isGrowth,
      data: monthlyTrendRows(
        series,
        cost?.series,
        isGrowth ? result.series : undefined,
      ),
      hasCost: !!cost?.series.length,
    };
  }, [dashboard, metricId]);
  if (!info) return null;
  const { data, selected, result, range, hasCost, isGrowth } = info;
  const monthlyTarget =
    selected.period === "month" ? selected.target : undefined;
  const scopedResult = dashboard.kpiResults.find(
    (kpi) => kpi.kpiId === selected.id,
  );
  const measured = data.filter(({ value }) => value !== undefined);
  const first = measured[0];
  const last = measured.at(-1);
  const movement =
    last?.value !== undefined && first?.value !== undefined
      ? last.value - first.value
      : undefined;
  const takeaway =
    last?.value === undefined
      ? "No monthly values available."
      : measured.length === 1
        ? `${selected.name} was ${formatMetric(last.value, selected.unit, true)} in ${reportingMonthLabel.format(new Date(last.date))}.`
        : `${selected.name} ${!movement ? "held steady at" : movement > 0 ? "rose to" : "fell to"} ${formatMetric(last.value, selected.unit, true)} by ${reportingMonthLabel.format(new Date(last.date))}.`;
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
        tickFormatter={(value: string) => {
          const month = value.slice(0, 7);
          if (!comparing) return month;
          const { reporting, comparison } = monthRoles(value);
          if (reporting && comparison) return `${month} R/C`;
          if (reporting) return `${month} R`;
          if (comparison) return `${month} C`;
          return month;
        }}
        tickLine={false}
        axisLine={false}
        minTickGap={16}
      />
      <YAxis
        width={54}
        tick={{ fontSize: 10, fill: "var(--muted)" }}
        tickFormatter={(v) => formatMetric(Number(v), selected.unit, true)}
        tickLine={false}
        axisLine={false}
        domain={
          dashboard.chartType === "bar"
            ? [
                (min: number) => Math.min(0, min),
                (max: number) => Math.max(0, max),
              ]
            : undefined
        }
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
      {monthlyTarget !== undefined && (
        <ReferenceLine
          y={monthlyTarget}
          ifOverflow="extendDomain"
          stroke="var(--green)"
          strokeDasharray="1 3"
          label={{
            value: "Target",
            fill: "var(--green)",
            position: "insideTopRight",
            fontSize: 11,
          }}
        />
      )}
    </>
  );
  return (
    <section className="panel stack trend-panel">
      <div className="section-heading trend-heading">
        <div>
          <h2>{hasCost ? "Revenue & cost trend" : `${selected.name} trend`}</h2>
          <strong className="trend-takeaway">{takeaway}</strong>
          <p>Monthly values · {formatPeriod(range)}</p>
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
        {!tableView && (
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
        )}
        <div
          className="trend-view-switch"
          role="group"
          aria-label="Trend display"
        >
          <button
            type="button"
            className="secondary"
            aria-pressed={!tableView}
            onClick={() => setTableView(false)}
          >
            Chart
          </button>
          <button
            type="button"
            className="secondary"
            aria-pressed={tableView}
            onClick={() => setTableView(true)}
          >
            Table
          </button>
        </div>
      </div>
      {comparing && scopedResult && (
        <PeriodComparison
          dashboard={dashboard}
          result={scopedResult}
          onEditPeriods={onEditPeriods}
          onEvidence={(period) => onEvidence(scopedResult, period)}
        />
      )}
      {!tableView && (
        <p className="legend trend-legend">
          {selected.name}
          {hasCost &&
            (dashboard.chartType === "line"
              ? " · Food cost (dashed amber)"
              : " · Food cost (amber)")}
          {monthlyTarget !== undefined && " · Dotted line: target"}
        </p>
      )}
      {!tableView && comparing && data.length > 0 && (
        <p className="comparison-legend">
          <span>
            <i className="reporting-marker" /> R · Reporting months
          </span>
          <span>
            <i className="comparison-marker" /> C · Comparison months
          </span>
        </p>
      )}
      {tableView && data.length > 0 ? (
        <div
          className="table-wrap trend-table"
          tabIndex={0}
          role="region"
          aria-label="Scrollable monthly trend values"
        >
          <table>
            <caption className="sr-only">
              {selected.name} monthly values
            </caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">{selected.name}</th>
                {hasCost && <th scope="col">Food cost</th>}
                {monthlyTarget !== undefined && <th scope="col">Target</th>}
                {comparing && <th scope="col">Period</th>}
              </tr>
            </thead>
            <tbody>
              {data.map((row) => {
                const { reporting, comparison } = monthRoles(row.date);
                return (
                  <tr key={row.date}>
                    <th scope="row">{row.date.slice(0, 7)}</th>
                    <td>{formatMetric(row.value, selected.unit)}</td>
                    {hasCost && <td>{formatMetric(row.cost, "currency")}</td>}
                    {monthlyTarget !== undefined && (
                      <td>{formatMetric(monthlyTarget, selected.unit)}</td>
                    )}
                    {comparing && (
                      <td>
                        {reporting && comparison
                          ? "Both"
                          : reporting
                            ? "Reporting"
                            : comparison
                              ? "Comparison"
                              : "—"}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : data.some(
          (row) => row.value !== undefined || row.cost !== undefined,
        ) ? (
        <div
          className="trend-plot"
          aria-label={`${selected.name} monthly trend. Supporting values follow.`}
          role="img"
        >
          <ResponsiveContainer width="100%" height="100%">
            {dashboard.chartType === "bar" ? (
              <BarChart
                data={data}
                accessibilityLayer={false}
                margin={{ top: 20, right: 12, bottom: 0, left: 0 }}
              >
                {common}
                <Bar
                  isAnimationActive={false}
                  dataKey="value"
                  name={selected.name}
                  fill="var(--accent)"
                >
                  {comparing &&
                    data.map(({ date }) => {
                      const { comparison } = monthRoles(date);
                      return (
                        <Cell
                          key={date}
                          fill={comparisonInk(date)}
                          fillOpacity={comparison ? 0.3 : 1}
                          stroke={comparison ? "var(--ink)" : undefined}
                          strokeDasharray={comparison ? "3 2" : undefined}
                        />
                      );
                    })}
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
              <LineChart
                data={data}
                accessibilityLayer={false}
                margin={{ top: 20, right: 12, bottom: 0, left: 0 }}
              >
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
                              comparison ? "var(--ink)" : "var(--surface)"
                            }
                            strokeWidth={comparison ? 2 : 1}
                            fillOpacity={comparison && !reporting ? 0.15 : 1}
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
          {isGrowth && result.series.length
            ? "Revenue growth needs revenue in two consecutive months."
            : "No data is available for this trend. Check the source mappings or remove filters to see more records."}
        </p>
      )}
      <p>
        {isGrowth
          ? "The chart compares each month with the preceding month. The KPI card uses your selected date ranges."
          : comparing
            ? "Highlighted months overlap the selected periods. The comparison uses the exact date ranges above."
            : "Chart shows the available source history. Targets apply to their configured period length."}
      </p>
      {result.qualityNotes.length > 0 && (
        <details>
          <summary>Trend data notes</summary>
          <div className="stack">
            {result.qualityNotes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
