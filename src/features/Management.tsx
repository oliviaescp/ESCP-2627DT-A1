import { useState } from "react";
import type {
  Dashboard,
  DataSource,
  Warning,
  WarningReview,
} from "../domain/models";
import { getWarningReview } from "../domain/warningReviews";
import { dashboardReview } from "../domain/dashboardReview";
import { playInterfaceSound } from "../infrastructure/interfaceSound";
import { Sheet } from "../components/Sheet";
import { Icon } from "../components/Icon";
import { Badge } from "../components/Badge";
import { WarningDetails } from "./DashboardView";

export function SourceDetails({
  source,
  onClose,
}: {
  source: DataSource;
  onClose: () => void;
}) {
  return (
    <Sheet
      title={source.name}
      eyebrow="Source evidence"
      onClose={onClose}
      footer={
        <button className="secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="stack">
        <Badge status={source.status === "valid" ? "on-track" : "watch"}>
          {source.status.replaceAll("-", " ")}
        </Badge>
        <p>
          {source.isSample ? "Sample data" : "Uploaded file"} ·{" "}
          {source.type.toUpperCase()}
        </p>
        <p>
          {source.rowCount} rows · {source.fieldNames.length} fields
        </p>
        <p>
          Source period:{" "}
          {source.period
            ? `${source.period.start} – ${source.period.end}`
            : "Unknown; confirm a date mapping before calculation."}
        </p>
        <p>Imported {new Date(source.uploadedAt).toLocaleString()}</p>
        {source.selectedSheet && <p>Sheet: {source.selectedSheet}</p>}
        <p>Freshness: {source.freshness}</p>
        {source.warnings.length > 0 && (
          <section className="notice">
            <h3>Data quality</h3>
            {source.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </section>
        )}
        <section>
          <h3>Original fields</h3>
          <p>{source.fieldNames.join(", ")}</p>
        </section>
        <section>
          <h3>Row preview</h3>
          <p>
            First {Math.min(20, source.rows.length)} of {source.rowCount} rows.
          </p>
          <div className="stack">
            {source.rows.slice(0, 20).map((row, i) => (
              <details className="notice" key={i}>
                <summary>Data row {i + 1}</summary>
                <dl>
                  {source.fieldNames.map((field) => (
                    <div key={field}>
                      <dt>
                        <strong>{field}</strong>
                      </dt>
                      <dd
                        style={{
                          marginInlineStart: 0,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {row[field] === null ||
                        row[field] === undefined ||
                        row[field] === ""
                          ? "Missing"
                          : String(row[field])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
export function SourcesView({
  sources,
  onDelete,
  onReplace,
}: {
  sources: DataSource[];
  onDelete: (id: string) => void;
  onReplace: (id: string, file: File) => Promise<void>;
}) {
  const [selected, setSelected] = useState<DataSource | null>(null),
    [deleting, setDeleting] = useState<DataSource | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState<string | null>(null);
  async function replace(source: DataSource, file: File) {
    setBusy(source.id);
    setError("");
    try {
      await onReplace(source.id, file);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Replacement failed. The original source is unchanged. Try a smaller valid CSV or XLSX file.",
      );
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="stack">
      <header className="page-heading">
        <p className="eyebrow">Your local workspace</p>
        <h1>Data sources</h1>
        <p className="subtitle">The files behind your decisions.</p>
      </header>
      <div className="notice">
        <p>
          Review mappings after replacing a source. Deleting a source affects
          its linked KPIs.
        </p>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!sources.length ? (
        <section className="panel">
          <h2>No sources yet</h2>
          <p>
            Create a dashboard with the + action to load sample data or upload a
            CSV or XLSX file.
          </p>
        </section>
      ) : (
        sources.map((s) => (
          <article className="panel stack" key={s.id}>
            <div className="source-row">
              <span className="file-icon">
                <Icon name="file" />
              </span>
              <div>
                <strong>{s.name}</strong>
                <p>
                  {s.rowCount} rows · {s.fieldNames.length} fields ·{" "}
                  {s.type.toUpperCase()}
                </p>
                <Badge
                  status={
                    s.isSample
                      ? "sample"
                      : s.status === "valid"
                        ? "on-track"
                        : "watch"
                  }
                >
                  {s.isSample ? "Sample data" : s.status.replaceAll("-", " ")}
                </Badge>
              </div>
            </div>
            {s.period && (
              <p>
                {s.period.start} – {s.period.end}
              </p>
            )}
            {s.warnings.length > 0 && (
              <p className="notice">
                {s.warnings.length} data-quality notes. Review the source before
                calculating.
              </p>
            )}
            <div className="actions">
              <button className="secondary" onClick={() => setSelected(s)}>
                Inspect source
              </button>
              <button
                className="danger"
                onClick={() => setDeleting(s)}
                aria-label={`Delete ${s.name}`}
              >
                <Icon name="trash" /> Delete
              </button>
            </div>
            <label className="field">
              {busy === s.id ? "Replacing source…" : "Replace with CSV or XLSX"}
              <input
                type="file"
                accept=".csv,.xlsx"
                disabled={busy !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void replace(s, file);
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              Maximum 2 MB and 5,000 rows. Review mappings after replacing.
            </small>
          </article>
        ))
      )}
      {selected && (
        <SourceDetails
          source={sources.find((s) => s.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
        />
      )}{" "}
      {deleting && (
        <Sheet
          title="Delete this source?"
          eyebrow="Local data control"
          onClose={() => setDeleting(null)}
          footer={
            <div className="actions">
              <button className="secondary" onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  onDelete(deleting.id);
                  setDeleting(null);
                }}
              >
                Delete source
              </button>
            </div>
          }
        >
          <p>
            Delete <strong>{deleting.name}</strong> and its parsed rows from the
            workspace. Linked KPI results will become unavailable until you
            provide and confirm a replacement. Other sources and dashboards
            remain.
          </p>
        </Sheet>
      )}
    </div>
  );
}
export function AlertsView({
  dashboards,
  onRecover,
  onReviewSource,
  onSaveReview,
}: {
  dashboards: Dashboard[];
  onRecover: (dashboard: Dashboard, kind: "source" | "mapping") => void;
  onReviewSource: (id: string) => void;
  onSaveReview: (
    dashboard: Dashboard,
    warning: Warning,
    review: WarningReview,
  ) => void;
}) {
  const [selected, setSelected] = useState<{
    dashboardId: string;
    warningId: string;
  } | null>(null);
  const rank = { high: 0, medium: 1, low: 2 };
  const reviews = dashboards.map((dashboard) => ({
    dashboard,
    ...dashboardReview(dashboard),
  }));
  const setupAlerts = reviews.filter(({ issue }) => issue !== null);
  const warnings = reviews
    .flatMap(({ dashboard, warnings }) =>
      warnings.map((warning) => ({ dashboard, warning })),
    )
    .sort((a, b) => rank[a.warning.priority] - rank[b.warning.priority]);
  const active = warnings.find(
    ({ dashboard, warning }) =>
      dashboard.id === selected?.dashboardId &&
      warning.id === selected.warningId,
  );
  return (
    <div className="stack">
      <header className="page-heading">
        <p className="eyebrow">Important changes</p>
        <h1>Alerts</h1>
        <p className="subtitle">
          Review changes and track follow-ups across your dashboards.
        </p>
      </header>
      <p>
        {warnings.length + setupAlerts.length} alerts across {dashboards.length}{" "}
        saved dashboards.
      </p>
      {!warnings.length && !setupAlerts.length && (
        <section className="panel">
          <h2>No warnings to review</h2>
          <p>
            Create a dashboard or adjust its reporting period to evaluate your
            selected targets.
          </p>
        </section>
      )}
      {setupAlerts.map(
        ({ dashboard, issue }) =>
          issue && (
            <article className="panel stack" key={dashboard.id}>
              <Badge>Setup needed</Badge>
              <h2>
                {issue.kind === "source"
                  ? "Add a data source"
                  : "Review field mappings"}
              </h2>
              <p>
                {dashboard.name} · {issue.count}{" "}
                {issue.count === 1 ? "KPI needs" : "KPIs need"}{" "}
                {issue.kind === "source" ? "a source" : "confirmed fields"}.
              </p>
              <button
                className="secondary"
                onClick={() => onRecover(dashboard, issue.kind)}
              >
                {issue.kind === "source"
                  ? "Add data source"
                  : "Review mappings"}{" "}
                <Icon name="arrow" />
              </button>
            </article>
          ),
      )}
      {warnings.map(({ dashboard: d, warning: w }) => (
        <article className="panel stack" key={`${d.id}-${w.id}`}>
          <Badge
            status={
              w.priority === "high"
                ? "critical"
                : w.priority === "medium"
                  ? "watch"
                  : "unavailable"
            }
          >
            {w.priority} priority
            {getWarningReview(d, w)?.reviewedAt && " · Reviewed"}
          </Badge>
          <h2>{w.title}</h2>
          <p>{w.explanation}</p>
          <p>
            {d.name} · {d.dateRange.start} – {d.dateRange.end}
          </p>
          <button
            className="secondary"
            onClick={() => setSelected({ dashboardId: d.id, warningId: w.id })}
          >
            Review warning <Icon name="arrow" />
          </button>
        </article>
      ))}
      {active && (
        <WarningDetails
          warning={active.warning}
          review={getWarningReview(active.dashboard, active.warning)}
          onSaveReview={(review) =>
            onSaveReview(active.dashboard, active.warning, review)
          }
          onClose={() => setSelected(null)}
          onReviewSource={onReviewSource}
        />
      )}
    </div>
  );
}
export function SettingsView({
  theme,
  onTheme,
  interfaceSounds,
  onInterfaceSounds,
  onClear,
  storageMessage,
}: {
  theme: "light" | "dark" | "system";
  onTheme: (value: "light" | "dark" | "system") => void;
  interfaceSounds: boolean;
  onInterfaceSounds: (enabled: boolean) => void;
  onClear: () => void;
  storageMessage?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="stack">
      <header className="page-heading">
        <p className="eyebrow">Make it yours</p>
        <h1>Settings</h1>
        <p className="subtitle">A workspace on your device.</p>
      </header>
      <section className="panel stack">
        <h2>Appearance</h2>
        <label className="field">
          Theme
          <select
            value={theme}
            onChange={(e) => onTheme(e.target.value as typeof theme)}
          >
            <option value="system">Follow device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>
      <section className="panel stack">
        <h2>Sound</h2>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={interfaceSounds}
            onChange={(event) => onInterfaceSounds(event.target.checked)}
          />
          Interface sounds
        </label>
        <p>
          Play a short confirmation when a source imports or a follow-up is
          saved.
        </p>
        <button className="secondary" onClick={() => void playInterfaceSound()}>
          Preview sound
        </button>
      </section>
      <section className="panel stack">
        <h2>Workspace storage</h2>
        <p>
          Dashboards, imported rows, and follow-ups are saved in this browser.
        </p>
        {storageMessage && (
          <p role="status" className="notice">
            {storageMessage}
          </p>
        )}
        <button className="danger" onClick={() => setConfirm(true)}>
          <Icon name="trash" /> Clear local workspace
        </button>
      </section>
      {confirm && (
        <Sheet
          title="Clear this workspace?"
          eyebrow="Local data control"
          onClose={() => setConfirm(false)}
          footer={
            <div className="actions">
              <button className="secondary" onClick={() => setConfirm(false)}>
                Keep workspace
              </button>
              <button
                className="danger"
                onClick={() => {
                  onClear();
                  setConfirm(false);
                }}
              >
                Delete all local data
              </button>
            </div>
          }
        >
          <p>
            This deletes dashboards, imported rows, follow-ups, and saved setup
            from this browser.
          </p>
        </Sheet>
      )}
    </div>
  );
}
