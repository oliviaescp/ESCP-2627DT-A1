import { useState, type Ref } from "react";
import { uid } from "../app/workflow";
import { Badge } from "../components/Badge";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { formatMetric } from "../domain/calculations";
import { formatPeriod } from "../domain/dashboardReview";
import { describeFilters } from "../domain/filters";
import type {
  Dashboard,
  DecisionEntry,
  DecisionOutcome,
} from "../domain/models";

export const decisionLabels: Record<DecisionOutcome, string> = {
  approve: "Approved",
  override: "Overridden",
  defer: "Deferred",
};

const outcomes = [
  ["approve", "Approve"],
  ["override", "Override"],
  ["defer", "Defer"],
] as const;

export function RecordDecision({
  dashboard,
  initialEvidence,
  onClose,
  onSave,
}: {
  dashboard: Dashboard;
  initialEvidence?: string;
  onClose: () => void;
  onSave: (entry: DecisionEntry) => void;
}) {
  const [outcome, setOutcome] = useState<DecisionOutcome>("approve");
  const [rationale, setRationale] = useState("");
  const [showError, setShowError] = useState(false);
  const [evidenceId, setEvidenceId] = useState(initialEvidence ?? "");
  const available = dashboard.kpiResults.filter(
    ({ value }) => value !== undefined,
  );
  const evidence = available.find(({ id }) => id === evidenceId);
  const error = showError && !rationale.trim();

  function save() {
    if (!rationale.trim()) {
      setShowError(true);
      document.getElementById("decision-rationale")?.focus();
      return;
    }
    onSave({
      id: uid(),
      outcome,
      rationale: rationale.trim(),
      recordedAt: new Date().toISOString(),
      goal: dashboard.context.goal,
      reportingPeriod: dashboard.dateRange,
      comparisonPeriod: dashboard.comparisonPeriod,
      filters: dashboard.filters,
      includesSample: dashboard.sources.some(({ isSample }) => isSample),
      evidence:
        evidence?.value === undefined
          ? undefined
          : {
              name: evidence.name,
              value: evidence.value,
              unit: evidence.unit,
              sources: evidence.sourceReferences,
            },
    });
  }

  return (
    <Sheet
      title="Record decision"
      onClose={onClose}
      footer={
        <div className="actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="decision-form" className="primary">
            Save decision
          </button>
        </div>
      }
    >
      <form
        id="decision-form"
        className="stack"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <p>
          <strong>{dashboard.context.goal || dashboard.name}</strong>
        </p>
        <fieldset>
          <legend>Outcome</legend>
          <div className="decision-outcomes">
            {outcomes.map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="outcome"
                  value={value}
                  checked={outcome === value}
                  onChange={() => setOutcome(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Rationale (required)
          <textarea
            id="decision-rationale"
            rows={3}
            required
            maxLength={400}
            value={rationale}
            onChange={(event) => setRationale(event.target.value)}
            aria-invalid={error || undefined}
            aria-describedby={error ? "decision-error" : "decision-hint"}
          />
        </label>
        {error ? (
          <p id="decision-error" className="error" role="alert">
            Add a rationale to save your decision.
          </p>
        ) : (
          <p id="decision-hint" className="summary-note">
            Briefly explain your choice and what you’ll check next.
          </p>
        )}
        {available.length > 0 && (
          <label className="field">
            Supporting KPI (optional)
            <select
              value={evidenceId}
              onChange={(event) => setEvidenceId(event.target.value)}
            >
              <option value="">No KPI evidence selected</option>
              {available.map((result) => (
                <option key={result.id} value={result.id}>
                  {result.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="summary-note">
          Saving for {formatPeriod(dashboard.dateRange)} ·{" "}
          {describeFilters(dashboard.filters)}
        </p>
      </form>
    </Sheet>
  );
}

export function DecisionLog({
  entries,
  ref,
}: {
  entries: DecisionEntry[];
  ref: Ref<HTMLDetailsElement>;
}) {
  const [latest] = entries;
  return (
    <details className="panel decision-log" ref={ref}>
      <summary>
        <strong>Decision log</strong>
        <span>
          {latest
            ? `Latest: ${decisionLabels[latest.outcome]}`
            : "No decisions recorded"}
        </span>
      </summary>
      {latest && (
        <ol>
          {entries.map((entry) => (
            <li key={entry.id}>
              <div className="decision-entry-heading">
                <Badge>{decisionLabels[entry.outcome]}</Badge>
                {entry.includesSample && <Badge>Sample data used</Badge>}
                <time dateTime={entry.recordedAt}>
                  {new Date(entry.recordedAt).toLocaleString()}
                </time>
              </div>
              {entry.goal && <strong>{entry.goal}</strong>}
              <p>{entry.rationale}</p>
              <p className="summary-note">
                {formatPeriod(entry.reportingPeriod)} vs{" "}
                {formatPeriod(entry.comparisonPeriod)} ·{" "}
                {describeFilters(entry.filters)}
              </p>
              {!!entry.evidence?.sources.length && (
                <details className="decision-evidence">
                  <summary>
                    <Icon name="file" size={16} /> {entry.evidence.name} ·{" "}
                    {formatMetric(entry.evidence.value, entry.evidence.unit)}
                  </summary>
                  <ul>
                    {entry.evidence.sources.map((ref, index) => (
                      <li key={index}>
                        {ref.sourceName} · {ref.field} ·{" "}
                        {formatPeriod(ref.period)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
      {!latest && (
        <p className="summary-note">
          Use Record decision in the summary to save your choice with the
          current view.
        </p>
      )}
    </details>
  );
}
