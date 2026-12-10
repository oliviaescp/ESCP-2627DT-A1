import { useEffect, useRef, useState } from "react";
import type {
  Dashboard,
  DataSource,
  Warning,
  WarningReview,
} from "../domain/models";
import { getWarningReview, type AlertAction } from "../domain/warningReviews";
import { dashboardAlerts, formatPeriod } from "../domain/dashboardReview";
import { AlertActions } from "../components/AlertActions";
import {
  playInterfaceSound,
  prepareInterfaceSound,
} from "../infrastructure/interfaceSound";
import {
  openImport,
  type OpenWorkbook,
  type ParsedFile,
} from "../infrastructure/parsers";
import { Sheet } from "../components/Sheet";
import { Icon } from "../components/Icon";
import { Badge } from "../components/Badge";
import { WarningDetails } from "./DashboardView";
import { WorkspaceBackup } from "./WorkspaceBackup";
import { sourceFreshness } from "../domain/sourceDates";

const freshnessLabel = {
  current: "Current",
  outdated: "Outdated",
  unknown: "No confirmed coverage",
};

export function SourceDetails({
  source,
  onClose,
  freshnessDays = 45,
}: {
  source: DataSource;
  onClose: () => void;
  freshnessDays?: number;
}) {
  const freshness = sourceFreshness(
    source.period?.end,
    new Date().toISOString().slice(0, 10),
    freshnessDays,
  );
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
        <dl className="source-facts">
          <div>
            <dt>Source</dt>
            <dd>
              {source.isSample ? "Sample data" : "Uploaded file"} ·{" "}
              {source.type.toUpperCase()}
            </dd>
          </div>
          <div>
            <dt>Coverage</dt>
            <dd>
              {source.period
                ? formatPeriod(source.period)
                : "Confirm a date mapping to find the period."}
            </dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>
              {source.rowCount} rows · {source.fieldNames.length} fields
            </dd>
          </div>
          <div>
            <dt>Imported</dt>
            <dd>{new Date(source.uploadedAt).toLocaleString()}</dd>
          </div>
          {source.selectedSheet && (
            <div>
              <dt>Worksheet</dt>
              <dd>{source.selectedSheet}</dd>
            </div>
          )}
          <div>
            <dt>Freshness</dt>
            <dd>
              {freshnessLabel[freshness]}
              {freshness !== "unknown" && ` · ${freshnessDays}-day threshold`}
            </dd>
          </div>
        </dl>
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
                <dl className="source-facts">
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
  onCreate,
  onDelete,
  onReplace,
  freshnessDays,
  interfaceSounds,
}: {
  sources: DataSource[];
  onCreate: () => void;
  onDelete: (id: string) => void;
  onReplace: (id: string, file: ParsedFile) => void;
  freshnessDays: number;
  interfaceSounds: boolean;
}) {
  const [selected, setSelected] = useState<DataSource | null>(null),
    [deleting, setDeleting] = useState<DataSource | null>(null),
    [error, setError] = useState<{ sourceId: string; message: string } | null>(
      null,
    ),
    [busy, setBusy] = useState<string | null>(null);
  const [replacement, setReplacement] = useState<{
    sourceId: string;
    name: string;
    workbook: OpenWorkbook;
    sheet: string;
  } | null>(null);
  async function replace(source: DataSource, file: File) {
    if (interfaceSounds) prepareInterfaceSound();
    setBusy(source.id);
    setError(null);
    try {
      const opened = await openImport(file);
      if ("readSheet" in opened) {
        if (opened.sheets.length === 1)
          onReplace(source.id, opened.readSheet());
        else
          setReplacement({
            sourceId: source.id,
            name: file.name,
            workbook: opened,
            sheet:
              source.selectedSheet &&
              opened.sheets.includes(source.selectedSheet)
                ? source.selectedSheet
                : opened.sheets[0],
          });
      } else {
        onReplace(source.id, opened);
      }
    } catch (e) {
      setError({
        sourceId: source.id,
        message:
          e instanceof Error
            ? e.message
            : "Replacement failed. The original source is unchanged. Try a smaller valid CSV or XLSX file.",
      });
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
      {!sources.length ? (
        <section className="panel">
          <h2>No sources yet</h2>
          <p>
            Start a dashboard to upload a CSV or XLSX file or load sample data.
          </p>
          <button className="primary" onClick={onCreate}>
            Set up a dashboard <Icon name="arrow" />
          </button>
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
            {s.period && <p>{formatPeriod(s.period)}</p>}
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
                disabled={busy !== null}
                onClick={() => setDeleting(s)}
                aria-label={`Delete ${s.name}`}
              >
                <Icon name="trash" /> Delete
              </button>
            </div>
            <label className="field">
              Replace with CSV or XLSX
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
            {busy === s.id && (
              <p role="status">Reading and validating the replacement…</p>
            )}
            {error?.sourceId === s.id && !replacement && (
              <p role="alert" className="error">
                {error.message}
              </p>
            )}
            <small>
              Maximum 2 MB and 5,000 rows. Review mappings after replacing.
            </small>
          </article>
        ))
      )}
      {selected && (
        <SourceDetails
          source={sources.find((s) => s.id === selected.id) ?? selected}
          freshnessDays={freshnessDays}
          onClose={() => setSelected(null)}
        />
      )}{" "}
      {replacement && (
        <Sheet
          title="Choose a replacement worksheet"
          onClose={() => {
            setReplacement(null);
            setError(null);
          }}
          footer={
            <div className="actions">
              <button
                className="secondary"
                onClick={() => {
                  setReplacement(null);
                  setError(null);
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  try {
                    onReplace(
                      replacement.sourceId,
                      replacement.workbook.readSheet(replacement.sheet),
                    );
                    setReplacement(null);
                    setError(null);
                  } catch (problem) {
                    setError({
                      sourceId: replacement.sourceId,
                      message:
                        problem instanceof Error
                          ? problem.message
                          : "The worksheet could not be read.",
                    });
                  }
                }}
              >
                Replace with selected sheet
              </button>
            </div>
          }
        >
          <div className="stack">
            <p>
              Choose which rows to import from{" "}
              <strong>{replacement.name}</strong>.
            </p>
            <label className="field">
              Replacement worksheet
              <select
                value={replacement.sheet}
                onChange={(event) => {
                  setReplacement({ ...replacement, sheet: event.target.value });
                  setError(null);
                }}
              >
                {replacement.workbook.sheets.map((sheet) => (
                  <option key={sheet}>{sheet}</option>
                ))}
              </select>
            </label>
            {error && (
              <p className="error" role="alert">
                {error.message}
              </p>
            )}
          </div>
        </Sheet>
      )}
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
  onManageAlert,
}: {
  dashboards: Dashboard[];
  onRecover: (dashboard: Dashboard, kind: "source" | "mapping") => void;
  onReviewSource: (id: string) => void;
  onSaveReview: (
    dashboard: Dashboard,
    warning: Warning,
    review: WarningReview,
  ) => void;
  onManageAlert: (
    dashboard: Dashboard,
    warning: Warning,
    action: AlertAction,
  ) => void;
}) {
  const [selected, setSelected] = useState<{
    dashboardId: string;
    warningId: string;
  } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const rank = { high: 0, medium: 1, low: 2 };
  const alerts = dashboards
    .flatMap((dashboard) =>
      dashboardAlerts(dashboard).map((alert) => ({ dashboard, ...alert })),
    )
    .sort((a, b) => rank[a.warning.priority] - rank[b.warning.priority]);
  const current = alerts.filter(({ status }) => status !== "resolved");
  const resolved = alerts.filter(({ status }) => status === "resolved");
  const openCount = current.filter(({ status }) => status === "open").length;
  const reviewedCount = current.length - openCount;
  const active = alerts.find(
    ({ dashboard, warning }) =>
      dashboard.id === selected?.dashboardId &&
      warning.id === selected.warningId,
  );
  const selectionRemoved = Boolean(selected && !active);
  useEffect(() => {
    if (selectionRemoved) setSelected(null);
  }, [selectionRemoved]);

  function renderAlert({
    dashboard,
    warning,
    status,
    setup,
  }: (typeof alerts)[number]) {
    const badge =
      status === "resolved"
        ? "Resolved"
        : setup
          ? "Setup needed"
          : `${warning.priority} priority${status === "reviewed" ? " · Reviewed" : ""}`;
    return (
      <article
        className="panel alert-card"
        key={`${dashboard.id}-${warning.id}`}
      >
        <header>
          <Badge
            status={
              status === "resolved"
                ? "on-track"
                : setup
                  ? undefined
                  : warning.priority === "high"
                    ? "critical"
                    : "watch"
            }
          >
            {badge}
          </Badge>
          <h2>{warning.title}</h2>
          <p className="alert-scope">
            {dashboard.name}
            {!setup && ` · ${formatPeriod(dashboard.dateRange)}`}
          </p>
        </header>
        <p>{warning.explanation}</p>
        <div className="actions alert-card-actions">
          <button
            className="secondary"
            onClick={() => {
              if (setup) onRecover(dashboard, setup);
              else
                setSelected({
                  dashboardId: dashboard.id,
                  warningId: warning.id,
                });
            }}
          >
            {setup === "source"
              ? "Add data source"
              : setup === "mapping"
                ? "Review mappings"
                : "Review warning"}{" "}
            <Icon name="arrow" />
          </button>
          <AlertActions
            resolved={status === "resolved"}
            onAction={(action) => {
              onManageAlert(dashboard, warning, action);
              if (action !== "delete")
                requestAnimationFrame(() =>
                  title.current?.focus({ preventScroll: true }),
                );
            }}
          />
        </div>
      </article>
    );
  }

  return (
    <div className="stack alerts-page">
      <header className="page-heading">
        <h1 ref={title} tabIndex={-1}>
          Alerts
        </h1>
        <p className="subtitle">
          Review changes and follow-ups across your dashboards.
        </p>
        <p className="alert-tally">
          {openCount} open {openCount === 1 ? "alert" : "alerts"}
          {reviewedCount > 0 && ` · ${reviewedCount} reviewed`}
          {resolved.length > 0 && ` · ${resolved.length} resolved`}
        </p>
      </header>
      {current.length ? (
        <div className="alert-list">{current.map(renderAlert)}</div>
      ) : (
        <section className="panel alert-empty">
          <h2>No alerts in this queue</h2>
          <p>
            {resolved.length
              ? "Open Resolved alerts to see past decisions or reopen an alert."
              : "New alerts will appear here as your dashboards flag changes."}
          </p>
        </section>
      )}
      {resolved.length > 0 && (
        <details className="alert-archive">
          <summary>
            Resolved alerts <span>{resolved.length}</span>
          </summary>
          <div className="alert-list">{resolved.map(renderAlert)}</div>
        </details>
      )}
      {active && (
        <WarningDetails
          warning={active.warning}
          review={getWarningReview(active.dashboard, active.warning)}
          onSaveReview={(review) =>
            onSaveReview(active.dashboard, active.warning, review)
          }
          onManageAlert={(action) =>
            onManageAlert(active.dashboard, active.warning, action)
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
  freshnessDays,
  onFreshnessChange,
}: {
  theme: "light" | "dark" | "system";
  onTheme: (value: "light" | "dark" | "system") => void;
  interfaceSounds: boolean;
  onInterfaceSounds: (enabled: boolean) => void;
  onClear: () => void;
  storageMessage?: string;
  freshnessDays: number;
  onFreshnessChange: (days: number) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [threshold, setThreshold] = useState(String(freshnessDays));
  const [thresholdError, setThresholdError] = useState(false);
  const [thresholdStatus, setThresholdStatus] = useState("");
  useEffect(() => setThreshold(String(freshnessDays)), [freshnessDays]);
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
      <form
        className="panel stack"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const days = Number(threshold);
          if (!Number.isInteger(days) || days < 1 || days > 3650) {
            setThresholdError(true);
            return;
          }
          onFreshnessChange(days);
          setThresholdStatus(
            `Source alerts updated using a ${days}-day threshold.`,
          );
        }}
      >
        <h2>Data freshness</h2>
        <p>Alert when a source’s latest record is older than this threshold.</p>
        <div className="freshness-control">
          <label className="field">
            Outdated-source threshold (days)
            <input
              type="number"
              min="1"
              max="3650"
              required
              value={threshold}
              aria-invalid={thresholdError || undefined}
              aria-describedby={thresholdError ? "freshness-error" : undefined}
              onChange={(event) => {
                setThreshold(event.target.value);
                setThresholdError(false);
                setThresholdStatus("");
              }}
            />
          </label>
          <button
            className="secondary"
            type="submit"
            disabled={threshold === String(freshnessDays)}
          >
            Apply threshold
          </button>
        </div>
        {thresholdError && (
          <p className="error" role="alert" id="freshness-error">
            Enter a whole number from 1 to 3,650 days.
          </p>
        )}
        <p role="status" className={thresholdStatus ? "notice" : "sr-only"}>
          {thresholdStatus}
        </p>
      </form>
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
        {storageMessage?.startsWith("Saved") && (
          <p role="status" className="notice">
            {storageMessage}
          </p>
        )}
        <WorkspaceBackup />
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
