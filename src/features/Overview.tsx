import { Badge } from "../components/Badge";
import { scenarioLabel } from "../domain/businessTemplates";
import { useRef, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { confirmFields, newDraft, withSampleData } from "../app/workflow";
import { calculateKpi, formatMetric } from "../domain/calculations";
import { dashboardReview, formatPeriod } from "../domain/dashboardReview";
import { getWarningReview } from "../domain/warningReviews";
import type { Dashboard, SampleScenario } from "../domain/models";

function SamplePreview() {
  const draft = withSampleData(newDraft());
  const result = calculateKpi(
    draft.definitions[0],
    draft.sources,
    confirmFields(draft.mappings),
    draft.sources[0].period ?? draft.dateRange,
  );
  const maximum = Math.max(1, ...result.series.map((point) => point.value));
  const month = new Intl.DateTimeFormat("en", {
    month: "short",
    timeZone: "UTC",
  });
  const latest = result.series.at(-1);

  return (
    <section className="sample-preview" aria-label="Restaurant sample preview">
      <div className="sample-preview-heading">
        <Icon name="trend" size={22} />
        <Badge>Sample data</Badge>
      </div>
      <h2>{draft.context.companyOrProject}</h2>
      <p>
        {result.name}
        {latest &&
          ` · ${month.format(new Date(latest.date))} ${latest.date.slice(0, 4)}`}
      </p>
      <p className="sample-value">
        {formatMetric(latest?.value, result.unit, true)}
      </p>
      <ul className="sample-chart" aria-label="Monthly revenue by month">
        {result.series.map(({ date, value }) => {
          const label = month.format(new Date(date));
          return (
            <li
              key={date}
              aria-label={`${label} ${formatMetric(value, result.unit)}`}
            >
              <div className="sample-bar-track" aria-hidden="true">
                <div
                  className="sample-bar"
                  style={{
                    height: `${(value / maximum) * 100}%`,
                  }}
                />
              </div>
              <span aria-hidden="true">{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Overview({
  dashboards,
  activeId,
  guide,
  hasDraft,
  onCreate,
  onSample,
  onOpen,
  onDelete,
}: {
  dashboards: Dashboard[];
  activeId: string | null;
  guide: ReactNode;
  hasDraft: boolean;
  onCreate: () => void;
  onSample: (scenario: SampleScenario) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "name">("recent");
  const search = useRef<HTMLInputElement>(null);
  const sampleActions = (
    <div className="actions sample-actions">
      <button className="secondary" onClick={() => onSample("restaurant")}>
        Restaurant sample <Icon name="arrow" size={16} />
      </button>
      <button className="secondary" onClick={() => onSample("consulting")}>
        Consulting sample <Icon name="arrow" size={16} />
      </button>
    </div>
  );
  if (!dashboards.length) {
    return (
      <>
        <section className="welcome">
          <div className="welcome-copy">
            <h1>Welcome to dAIshi.</h1>
            <p>
              Choose the KPIs behind your next decision and trace each result to
              its source.
            </p>
            <button className="primary" onClick={onCreate}>
              {hasDraft ? "Resume dashboard setup" : "Create custom dashboard"}
              <Icon name="arrow" />
            </button>
            <div className="hero-samples">
              <p>Try a sample dashboard</p>
              {sampleActions}
            </div>
          </div>
          <SamplePreview />
        </section>
        {guide}
      </>
    );
  }

  const match = query.trim().toLocaleLowerCase();
  const visible = dashboards
    .filter((dashboard) =>
      [
        dashboard.name,
        dashboard.context.goal,
        scenarioLabel(dashboard.context),
      ].some((value) => value.toLocaleLowerCase().includes(match)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : Number(b.id === activeId) - Number(a.id === activeId) ||
          b.updatedAt.localeCompare(a.updatedAt),
    );
  const showSearch = dashboards.length > 2 || !!match;
  return (
    <section aria-labelledby="saved-title">
      <div className="page-heading dashboard-heading">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1 id="saved-title">Your dashboards</h1>
          <p className="subtitle">
            {dashboards.length}{" "}
            {dashboards.length === 1 ? "dashboard" : "dashboards"} saved in this
            browser
          </p>
        </div>
        <button className="primary" onClick={onCreate}>
          <Icon name="plus" />{" "}
          {hasDraft ? "Resume saved setup" : "Create custom dashboard"}
        </button>
      </div>
      {guide}
      {showSearch && (
        <div className="panel saved-controls">
          <label className="field">
            Find a dashboard
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="field">
            Sort dashboards
            <select
              value={sort}
              onChange={(event) =>
                setSort(event.target.value === "name" ? "name" : "recent")
              }
            >
              <option value="recent">Recent first</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
          <p className="sr-only" role="status">
            {visible.length} {visible.length === 1 ? "dashboard" : "dashboards"}{" "}
            found.
          </p>
        </div>
      )}
      {!visible.length && (
        <div className="panel">
          <h2>No matching dashboards</h2>
          <p>Search by dashboard name, business type, or decision.</p>
          <button
            className="secondary"
            onClick={() => {
              setQuery("");
              search.current?.focus();
            }}
          >
            Clear search
          </button>
        </div>
      )}
      <div className="saved-grid">
        {visible.map((dashboard) => {
          const { issue, warnings } = dashboardReview(dashboard);
          const openAlerts =
            Number(Boolean(issue)) +
            warnings.filter(
              (warning) => !getWarningReview(dashboard, warning)?.reviewedAt,
            ).length;
          return (
            <article className="panel saved-card" key={dashboard.id}>
              <p className="eyebrow">{scenarioLabel(dashboard.context)}</p>
              <h2 id={`saved-${dashboard.id}`}>{dashboard.name}</h2>
              <p>{dashboard.context.goal}</p>
              <small>
                {dashboard.sources.length
                  ? dashboard.sources.every((s) => s.isSample)
                    ? "Sample data"
                    : "Local workspace"
                  : "No sources"}{" "}
                · {openAlerts} {openAlerts === 1 ? "open alert" : "open alerts"}
                <br />
                {formatPeriod(dashboard.dateRange)}
                <br />
                Updated {new Date(dashboard.updatedAt).toLocaleString()}
              </small>
              <div className="actions">
                <button
                  className="secondary"
                  aria-describedby={`saved-${dashboard.id}`}
                  onClick={() => onOpen(dashboard.id)}
                >
                  Open dashboard <Icon name="arrow" />
                </button>
                <button
                  className="icon-button quiet-danger"
                  aria-label={`Delete ${dashboard.name}`}
                  onClick={() => onDelete(dashboard.id)}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <details className="saved-samples">
        <summary>Try a sample dashboard</summary>
        {sampleActions}
      </details>
    </section>
  );
}
