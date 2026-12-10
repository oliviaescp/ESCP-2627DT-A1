import { Badge } from "../components/Badge";
import { scenarioLabel } from "../domain/businessTemplates";
import { useRef, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { confirmFields, newDraft, withSampleData } from "../app/workflow";
import { calculateKpi, formatMetric } from "../domain/calculations";
import { formatPeriod, openAlertCount } from "../domain/dashboardReview";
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
  const previous = result.series.at(-2);
  const change =
    latest && previous && previous.value > 0
      ? ((latest.value - previous.value) / previous.value) * 100
      : undefined;

  return (
    <section className="sample-preview" aria-label="Restaurant sample preview">
      <div className="sample-preview-heading">
        <h2>{draft.context.companyOrProject}</h2>
        <Badge>Sample data</Badge>
      </div>
      <div className="sample-preview-stat">
        <div>
          <p>
            {result.name}
            {latest && ` · ${month.format(new Date(latest.date))}`}
          </p>
          <data className="sample-value" value={latest?.value ?? ""}>
            {formatMetric(latest?.value, result.unit, true)}
          </data>
        </div>
        {change !== undefined && previous && (
          <p className="sample-change">
            <strong>
              {change > 0 ? "+" : ""}
              {formatMetric(change, "percentage")}
            </strong>{" "}
            vs {month.format(new Date(previous.date))}
          </p>
        )}
      </div>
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
    <div className="sample-actions">
      <button
        className="secondary"
        aria-label="Restaurant sample"
        onClick={() => onSample("restaurant")}
      >
        <span className="sample-action-mark">
          <Icon name="restaurant" />
        </span>
        Restaurant
        <Icon name="chevron" size={14} />
      </button>
      <button
        className="secondary"
        aria-label="Consulting sample"
        onClick={() => onSample("consulting")}
      >
        <span className="sample-action-mark">
          <Icon name="briefcase" />
        </span>
        Consulting
        <Icon name="chevron" size={14} />
      </button>
    </div>
  );
  if (!dashboards.length) {
    return (
      <div className="overview-shell">
        <section
          className="welcome overview-hero"
          aria-labelledby="welcome-title"
        >
          <header className="welcome-copy">
            <h1 id="welcome-title">
              See where your <span>business stands.</span>
            </h1>
            <p>
              Track the numbers that matter and trace them back to the source.
            </p>
          </header>
          <SamplePreview />
          <div className="welcome-action">
            <button className="primary" onClick={onCreate}>
              {hasDraft ? "Resume dashboard setup" : "Create custom dashboard"}
              <Icon name="arrow" />
            </button>
          </div>
        </section>
        <section className="hero-samples" aria-labelledby="welcome-samples">
          <h2 id="welcome-samples">Try a sample dashboard</h2>
          {sampleActions}
        </section>
        {guide}
      </div>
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
    <section className="overview-shell" aria-labelledby="saved-title">
      <header className="workspace-hero overview-hero">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1 id="saved-title">Your dashboards</h1>
          <p className="subtitle">
            {dashboards.length}{" "}
            {dashboards.length === 1 ? "dashboard" : "dashboards"} saved in this
            browser
          </p>
        </div>
        <button className="secondary" onClick={onCreate}>
          <Icon name="plus" />{" "}
          {hasDraft ? "Resume saved setup" : "Create custom dashboard"}
        </button>
      </header>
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
        {visible.map((dashboard, index) => {
          const openAlerts = openAlertCount(dashboard);
          const featured = index === 0 && sort === "recent" && !match;
          const metric = featured
            ? (dashboard.kpiResults.find(
                (result) =>
                  result.unit === "currency" && result.value !== undefined,
              ) ??
              dashboard.kpiResults.find((result) => result.value !== undefined))
            : undefined;
          return (
            <article
              className={
                featured
                  ? "panel saved-card saved-card--featured"
                  : "panel saved-card"
              }
              key={dashboard.id}
            >
              <div className="saved-card-top">
                <p className="eyebrow">{scenarioLabel(dashboard.context)}</p>
                {openAlerts > 0 && (
                  <Badge status="watch">
                    {openAlerts}{" "}
                    {openAlerts === 1 ? "open alert" : "open alerts"}
                  </Badge>
                )}
              </div>
              <h2 id={`saved-${dashboard.id}`}>{dashboard.name}</h2>
              <p>{dashboard.context.goal}</p>
              {metric && (
                <dl className="saved-card-metric">
                  <dt>{metric.name}</dt>
                  <dd>{formatMetric(metric.value, metric.unit, true)}</dd>
                </dl>
              )}
              <div className="saved-card-details">
                <small>
                  {dashboard.sources.length
                    ? dashboard.sources.every((source) => source.isSample)
                      ? "Sample data"
                      : "Local workspace"
                    : "No sources"}{" "}
                  · {formatPeriod(dashboard.dateRange)}
                </small>
                <small>
                  Updated {new Date(dashboard.updatedAt).toLocaleString()}
                </small>
              </div>
              <div className="actions">
                <button
                  className={featured ? "primary" : "secondary"}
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
      {guide}
      <details className="saved-samples">
        <summary>Try a sample dashboard</summary>
        {sampleActions}
      </details>
    </section>
  );
}
