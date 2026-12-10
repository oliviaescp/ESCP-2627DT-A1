import type {
  DashboardTaskKind,
  DashboardTaskPhase,
} from "../app/useDashboardTask";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

const steps = {
  generate: [
    {
      title: "Preparing dashboard",
      detail: "Gathering the selected KPIs and sources.",
    },
    {
      title: "Analyzing data",
      detail: "Calculating values for the reporting and comparison periods.",
    },
    {
      title: "Opening dashboard",
      detail: "Putting your results, warnings, and evidence together.",
    },
  ],
  analyze: [
    {
      title: "Preparing the view",
      detail: "Checking the periods and filter selections.",
    },
    {
      title: "Recalculating KPIs",
      detail: "Applying your selections to both periods.",
    },
    {
      title: "Updating dashboard",
      detail: "Putting the recalculated results into the view.",
    },
  ],
} as const;

export function DashboardProcessing({
  kind,
  phase,
}: {
  kind: DashboardTaskKind;
  phase: DashboardTaskPhase;
}) {
  if (phase === "failed") {
    return (
      <p className="error" role="alert">
        {kind === "generate"
          ? "The dashboard could not be generated. Your saved work is still available."
          : "The view could not be updated. Your last saved results are still available."}
      </p>
    );
  }
  const checklist = steps[kind];
  const current = checklist[phase];
  return (
    <section className="dashboard-processing" aria-label="Progress">
      <div className="processing-mark" aria-hidden="true">
        <Icon name="trend" size={30} />
      </div>
      <div className="processing-status" role="status" aria-atomic="true">
        <h3>{current.title}</h3>
        <p>{current.detail}</p>
      </div>
      <ol className="processing-steps" aria-label="Processing steps">
        {checklist.map((step, index) => (
          <li
            key={step.title}
            className={index < phase ? "processing-complete" : undefined}
            aria-current={index === phase ? "step" : undefined}
          >
            <span className="processing-step-mark" aria-hidden="true">
              {index < phase ? <Icon name="check" size={14} /> : index + 1}
            </span>
            <span>{step.title}</span>
            {index < phase && <span className="sr-only"> complete</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DashboardProcessingDialog({
  title,
  kind,
  phase,
  onCancel,
}: {
  title: string;
  kind: DashboardTaskKind;
  phase: DashboardTaskPhase;
  onCancel: () => void;
}) {
  return (
    <Sheet
      title={title}
      className="dashboard-processing-sheet"
      onClose={onCancel}
      footer={
        <button className="secondary" onClick={onCancel}>
          {phase === "failed" ? "Go back" : "Cancel"}
        </button>
      }
    >
      <DashboardProcessing kind={kind} phase={phase} />
    </Sheet>
  );
}
