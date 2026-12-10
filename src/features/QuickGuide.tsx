import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useWorkspace } from "../app/Workspace";
import {
  buildDashboard,
  confirmFields,
  newDraft,
  withSampleData,
} from "../app/workflow";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { filterLabel, filterOptions } from "../domain/filters";
import { recommendKpis } from "../domain/kpiDefinitions";
import type {
  Dashboard,
  GuideLesson,
  GuidePractice,
  GuideProgress,
  SampleScenario,
} from "../domain/models";
import { getMonthRanges, reportingMonthLabel } from "../domain/sampleScenarios";
import { GuideDashboard, GuideSource } from "./GuidePreview";

const lessons = [
  ["Scenario", "Choose a business"],
  ["KPIs", "Build your KPI view"],
  ["Source", "Connect the revenue column"],
  ["Filters", "Change the reporting view"],
  ["Evidence", "Trace a result"],
  ["Check", "Check your understanding"],
  ["Finish", "Take your dashboard further"],
] as const;

const sampleScenarios = [
  {
    id: "restaurant",
    label: "Restaurant",
    description:
      "Track a restaurant’s sales, food costs, and repeat customers.",
  },
  {
    id: "consulting",
    label: "Consulting",
    description: "Track project revenue, delivery, and team capacity.",
  },
] satisfies { id: SampleScenario; label: string; description: string }[];

const answers = [
  ["evidence", "Open its evidence"],
  ["target", "Change the target"],
  ["chart", "Switch the chart style"],
] as const;

const initialPractice: GuidePractice = {
  scenario: null,
  metrics: [],
  revenueField: "",
  reportingMonth: "",
  project: "",
  inspected: "",
  answer: "",
};

const initialProgress: GuideProgress = {
  step: 0,
  open: false,
  practice: initialPractice,
};

export function QuickGuide({
  onOpenPractice,
}: {
  onOpenPractice: (dashboard: Dashboard, finishGuide: () => void) => void;
}) {
  const { state, patch } = useWorkspace();
  const progress = state.guideProgress ?? initialProgress;
  const opener = useRef<HTMLButtonElement>(null);
  const started = progress.practice.scenario !== null;
  const update = (next: Partial<GuideProgress>) =>
    patch({ guideProgress: { ...progress, ...next } });
  const finish = () => {
    patch({ guideSeen: true, guideProgress: null });
    requestAnimationFrame(() => opener.current?.focus());
  };

  return (
    <div className="quick-guide-slot">
      {state.guideSeen ? (
        <button
          ref={opener}
          className="text-button quick-guide-reopen"
          onClick={() => update({ open: true })}
        >
          {started ? "Resume guide" : "Quick guide"}
        </button>
      ) : (
        <section className="quick-guide" aria-label="Quick guide">
          <div className="quick-guide-copy">
            <h2>Explore with the guide</h2>
            <p>
              {started
                ? `Paused at step ${progress.step + 1} of ${lessons.length}. Pick up where you left off.`
                : "Practice with a sample business and see your choices update the dashboard."}
            </p>
          </div>
          <div className="actions quick-guide-actions">
            <button
              ref={opener}
              className="secondary"
              onClick={() => update({ open: true })}
            >
              {started ? "Resume guide" : "Start guide"} <Icon name="arrow" />
            </button>
            <button className="text-button" onClick={finish}>
              Skip guide
            </button>
          </div>
        </section>
      )}
      {progress.open && (
        <GuideSession
          {...progress}
          onPractice={(practice) => update({ practice })}
          onStep={(step) => update({ step })}
          onPause={() => update({ open: false })}
          onFinish={finish}
          onOpenPractice={onOpenPractice}
        />
      )}
    </div>
  );
}

export function GuideHelp({
  lesson,
  scenario,
  onClose,
}: {
  lesson: GuideLesson;
  scenario: SampleScenario;
  onClose: () => void;
}) {
  const [practice, setPractice] = useState<GuidePractice>(() => ({
    ...initialPractice,
    scenario,
    metrics: [recommendKpis(scenario)[1].id],
    revenueField: "revenue",
  }));

  return (
    <GuideSession
      step={lesson === "filters" ? 3 : 4}
      practice={practice}
      onPractice={setPractice}
      onPause={onClose}
      onFinish={onClose}
    />
  );
}

function GuideSession({
  step,
  practice,
  onPractice,
  onStep,
  onPause,
  onFinish,
  onOpenPractice,
}: {
  step: number;
  practice: GuidePractice;
  onPractice: (practice: GuidePractice) => void;
  onStep?: (step: number) => void;
  onPause: () => void;
  onFinish: () => void;
  onOpenPractice?: (dashboard: Dashboard, finishGuide: () => void) => void;
}) {
  const { state } = useWorkspace();
  const [error, setError] = useState("");
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const standalone = !onStep;
  const finished = !standalone && step + 1 === lessons.length;
  const scenario = practice.scenario ?? "restaurant";
  useEffect(() => {
    if (error) errorMessage.current?.focus();
  }, [error]);

  const { options, sample, months } = useMemo(() => {
    const [lead, ...options] = recommendKpis(scenario);
    const draft = newDraft(scenario);
    const sample = withSampleData({
      ...draft,
      definitions: [
        lead,
        ...options.filter((metric) => practice.metrics.includes(metric.id)),
      ],
    });
    const months = [
      ...new Set(sample.sources[0].rows.map((row) => String(row.date))),
    ]
      .sort()
      .reverse();
    return { options, sample, months };
  }, [scenario, practice.metrics]);
  const selectedMonth = months.includes(practice.reportingMonth)
    ? practice.reportingMonth
    : sample.dateRange.start;
  const periods = useMemo(() => getMonthRanges(selectedMonth), [selectedMonth]);

  const source = sample.sources[0];
  const revenueMapping = sample.mappings.find(
    (mapping) =>
      mapping.kpiId === sample.definitions[0].id &&
      mapping.inputName === "revenue",
  );
  const confirmedField = revenueMapping?.sourceField;
  const fields = source.fieldNames
    .filter(
      (field) =>
        field !== confirmedField && typeof source.rows[0][field] === "number",
    )
    .slice(0, 2);
  if (confirmedField) fields.push(confirmedField);
  fields.sort();
  const needsMapping = step >= 2 && practice.revenueField !== confirmedField;
  const confirmedMappings = useMemo(
    () =>
      confirmFields(
        sample.mappings.map((mapping) =>
          mapping === revenueMapping && needsMapping
            ? { ...mapping, status: "unresolved" }
            : mapping,
        ),
      ),
    [sample, revenueMapping, needsMapping],
  );

  const dashboard = useMemo(
    () =>
      buildDashboard(
        {
          ...sample,
          ...periods,
          mappings: confirmedMappings,
          filters: practice.project ? { project: [practice.project] } : {},
        },
        undefined,
        undefined,
        state.freshnessDays,
      ),
    [sample, periods, confirmedMappings, practice.project, state.freshnessDays],
  );
  const projects = filterOptions(sample.sources, confirmedMappings).find(
    (field) => field.field === "project",
  )?.values;
  const evidence =
    step === 4
      ? dashboard.kpiResults.find(
          (result) => result.kpiId === practice.inspected,
        )
      : undefined;
  const month = (date: string) => reportingMonthLabel.format(new Date(date));

  function choose(change: Partial<typeof practice>) {
    onPractice({ ...practice, ...change });
    setError("");
  }

  function goTo(next: number) {
    setError("");
    onStep?.(next);
  }

  function next() {
    const issue = [
      !practice.scenario && "Choose a business to start.",
      !practice.metrics.length &&
        "Choose at least one more KPI to track beside revenue.",
      practice.revenueField !== confirmedField &&
        "Choose the source column that holds total revenue. Check the sample rows for a clue.",
      selectedMonth === sample.dateRange.start &&
        !practice.project &&
        (projects
          ? "Change the reporting month or select a project to see the numbers update."
          : "Change the reporting month to see the numbers update."),
      !practice.inspected && "Open a KPI’s evidence in the practice dashboard.",
      practice.answer !== "evidence" &&
        "Think about which action lets you check the calculation and source first.",
    ][step];
    if (issue) {
      setError(issue);
      return;
    }
    if (standalone || step + 1 === lessons.length) onFinish();
    else goTo(step + 1);
  }

  const exercises: ReactNode[] = [
    <fieldset className="guide-options">
      <legend>Practice scenario</legend>
      {sampleScenarios.map(({ id, label, description }) => (
        <label className="guide-option" key={id}>
          <input
            type="radio"
            name="guide-scenario"
            checked={practice.scenario === id}
            onChange={() => choose({ ...initialPractice, scenario: id })}
          />
          <span>
            <strong>{label}</strong>
            <small>{description}</small>
          </span>
        </label>
      ))}
    </fieldset>,
    <fieldset className="guide-options">
      <legend>Track {sample.definitions[0].name.toLowerCase()} plus</legend>
      {options.map(({ id, name }) => (
        <label className="guide-option" key={id}>
          <input
            type="checkbox"
            checked={practice.metrics.includes(id)}
            onChange={(event) =>
              choose({
                metrics: event.target.checked
                  ? [...practice.metrics, id]
                  : practice.metrics.filter((metric) => metric !== id),
                inspected: "",
              })
            }
          />
          <strong>{name}</strong>
        </label>
      ))}
    </fieldset>,
    <label className="field">
      Revenue column
      <select
        value={practice.revenueField}
        aria-invalid={!!error}
        aria-describedby={error ? "quick-guide-error" : undefined}
        onChange={(event) =>
          choose({ revenueField: event.target.value, inspected: "" })
        }
      >
        <option value="">Choose a source column</option>
        {fields.map((field) => (
          <option key={field} value={field}>
            {filterLabel(field)}
          </option>
        ))}
      </select>
    </label>,
    <>
      <label className="field">
        Reporting month
        <select
          value={selectedMonth}
          onChange={(event) =>
            choose({ reportingMonth: event.target.value, inspected: "" })
          }
        >
          {months.map((date) => (
            <option key={date} value={date}>
              {month(date)}
            </option>
          ))}
        </select>
      </label>
      {projects && (
        <label className="field">
          Project
          <select
            value={practice.project}
            onChange={(event) =>
              choose({ project: event.target.value, inspected: "" })
            }
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project} value={project}>
                {project}
              </option>
            ))}
          </select>
        </label>
      )}
    </>,
    evidence && (
      <p className="guide-feedback" role="status">
        <Icon name="check" /> Evidence opened for {evidence.name}.
      </p>
    ),
    <fieldset className="guide-options">
      <legend>A KPI surprises you. What should you do first?</legend>
      {answers.map(([id, label]) => (
        <label className="guide-option" key={id}>
          <input
            type="radio"
            name="guide-answer"
            checked={practice.answer === id}
            onChange={() => choose({ answer: id })}
          />
          <strong>{label}</strong>
        </label>
      ))}
      {practice.answer === "evidence" && (
        <p className="guide-feedback" role="status">
          <Icon name="check" /> Evidence shows which source, rows, and formula
          produced the result.
        </p>
      )}
    </fieldset>,
    <p className="guide-feedback">
      <Icon name="check" /> Your practice dashboard is ready to open with the
      choices you made here.
    </p>,
  ];

  const instructions = [
    "Pick a sample business to explore. The preview switches to your selection.",
    "Choose the indicators that help you answer a business question. Each one appears in your preview.",
    "Use the sample CSV to find the column that should feed total revenue.",
    projects
      ? "Change the month or narrow the data to one project. Watch the KPI values update."
      : "Change the reporting month and watch the KPI values update.",
    "Select an evidence button in the practice dashboard to see the formula and where its inputs came from.",
    "Choose the best next action for a result you want to verify.",
    "You’ve selected KPIs, checked a source mapping, filtered a result, and traced a calculation.",
  ];

  return (
    <Sheet
      className="guide-sheet"
      title={lessons[step][1]}
      eyebrow={
        standalone
          ? "Practice exercise"
          : `Quick guide · ${step + 1} of ${lessons.length}`
      }
      onClose={onPause}
      headerExtra={
        !standalone && (
          <ol className="guide-progress" aria-label="Guide steps">
            {lessons.map(([label], index) => (
              <li
                key={label}
                data-complete={index < step}
                aria-current={index === step ? "step" : undefined}
              >
                <span className="guide-progress-track" aria-hidden="true" />
                <span className="guide-progress-label">{label}</span>
              </li>
            ))}
          </ol>
        )
      }
      footer={
        <div className="guide-controls">
          <button
            className="text-button"
            onClick={finished ? onFinish : onPause}
          >
            {standalone
              ? "Back to dashboard"
              : finished
                ? "Done"
                : "Pause guide"}
          </button>
          <div className="actions">
            {!standalone && step > 0 && (
              <button className="secondary" onClick={() => goTo(step - 1)}>
                Back
              </button>
            )}
            {finished ? (
              <button
                className="primary"
                onClick={() => {
                  onOpenPractice?.(
                    {
                      ...dashboard,
                      name: `${dashboard.name} (practice)`,
                    },
                    onFinish,
                  );
                }}
              >
                Open practice dashboard <Icon name="arrow" />
              </button>
            ) : (
              <button className="primary" onClick={next}>
                {standalone ? "Finish exercise" : "Continue"}{" "}
                <Icon name={standalone ? "check" : "arrow"} />
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="guide-layout" key={step}>
        <div className="guide-exercise">
          <p>{instructions[step]}</p>
          {error && (
            <p
              className="error"
              id="quick-guide-error"
              ref={errorMessage}
              tabIndex={-1}
              role="alert"
            >
              {error}
            </p>
          )}
          {exercises[step]}
        </div>
        {step === 2 ? (
          <GuideSource source={source} fields={fields} />
        ) : (
          <GuideDashboard
            dashboard={dashboard}
            reportingMonth={month(dashboard.dateRange.start)}
            onInspect={
              step === 4
                ? (result) => choose({ inspected: result.kpiId })
                : undefined
            }
            evidence={evidence}
          />
        )}
      </div>
    </Sheet>
  );
}
