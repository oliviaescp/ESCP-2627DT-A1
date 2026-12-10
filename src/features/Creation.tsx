import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { calculateAll, validRange } from "../domain/calculations";
import { useNavigate, useParams } from "react-router-dom";
import { useWorkspace } from "../app/Workspace";
import {
  newDraft,
  buildDashboard,
  confirmFields,
  uid,
  withSampleData,
  withMappedSourceDates,
} from "../app/workflow";
import type { Draft, KpiDefinition, Scenario } from "../domain/models";
import { INPUT_ALIASES, recommendKpis } from "../domain/kpiDefinitions";
import {
  BUSINESS_TEMPLATES,
  getTemplate,
  isSampleScenario,
} from "../domain/businessTemplates";
import { getDefaultRanges } from "../domain/sampleScenarios";
import { reconcileMappings } from "../domain/mappingRules";
import {
  createDataSource,
  MAX_FILES,
  openImport,
  type OpenWorkbook,
} from "../infrastructure/parsers";
import { downloadFile } from "../infrastructure/download";
import { formatPeriod, samePeriod } from "../domain/dashboardReview";
import { Sheet } from "../components/Sheet";
import { DashboardProcessing } from "../components/DashboardProcessing";
import { useDashboardTask } from "../app/useDashboardTask";
import { Badge } from "../components/Badge";
import { Icon } from "../components/Icon";
import {
  playInterfaceSound,
  prepareInterfaceSound,
} from "../infrastructure/interfaceSound";
const steps = ["context", "kpis", "upload", "mapping", "generating"];
const stepLabels = ["Decision", "KPIs", "Data", "Review"];
const scenarios: [Scenario, string, string][] = [
  ["custom", "Custom", "Start with an empty dashboard"],
  ...BUSINESS_TEMPLATES.map(
    (t) => [t.id, t.label, t.description] as [Scenario, string, string],
  ),
];
const titles = [
  "Start with a decision",
  "What matters to you?",
  "Bring your information",
  "Make the connections",
  "Building your dashboard",
];
type WorksheetChoice = {
  name: string;
  workbook: OpenWorkbook;
  selected: string;
};

export default function Creation() {
  const { state, patch } = useWorkspace();
  const navigate = useNavigate();
  const { step = "context" } = useParams();
  const index = Math.max(0, steps.indexOf(step));
  const draft = state.draft;
  const {
    phase: generationPhase,
    start: startGeneration,
    cancel: cancelGeneration,
  } = useDashboardTask("generate");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState(false);
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [goalError, setGoalError] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [worksheets, setWorksheets] = useState<WorksheetChoice[]>([]);
  const [disposition, setDisposition] = useState<"discard" | "sample" | null>(
    null,
  );
  useEffect(() => {
    if (!draft) {
      patch({ draft: newDraft("custom"), draftStep: 0 });
      navigate("/onboarding/context", { replace: true });
    }
  }, []);
  useEffect(() => {
    setError("");
    setSearch("");
  }, [step]);
  useEffect(() => {
    if (index !== 4 || !draft) return;
    if (
      !draft.sources.length ||
      draft.mappings.some((m) => m.status === "suggested")
    ) {
      setError(
        "Confirm or mark every mapping unresolved before generation. Return to mapping; your draft is safe.",
      );
      return;
    }
    startGeneration(
      () => {
        const existing = state.dashboards.find(
          (d) => d.id === state.editingDashboardId,
        );
        return buildDashboard(draft, undefined, existing, state.freshnessDays);
      },
      (d) => {
        patch((latest) => ({
          dashboards: [...latest.dashboards.filter((x) => x.id !== d.id), d],
          activeDashboardId: d.id,
          draft: latest.pausedSetup?.draft ?? null,
          draftStep: latest.pausedSetup?.draftStep ?? 0,
          editingDashboardId: latest.pausedSetup?.editingDashboardId ?? null,
          pausedSetup: null,
        }));
        navigate(`/dashboards/${d.id}`, { replace: true });
      },
    );
    return cancelGeneration;
    // Take a snapshot of the confirmed draft when the user enters generation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, startGeneration, cancelGeneration]);
  if (!draft) return null;
  const update = (part: Partial<Draft>) =>
    patch({ draft: { ...draft, ...part } });
  const close = () =>
    navigate(
      state.editingDashboardId
        ? `/dashboards/${state.editingDashboardId}`
        : "/",
    );
  const go = (n: number) => {
    patch({ draftStep: n });
    navigate(`/onboarding/${steps[n]}`);
  };
  const returnToMapping = () => {
    cancelGeneration();
    go(3);
  };
  const setScenario = (scenario: Scenario) => {
    if (scenario === draft.context.scenario) return;
    const previous = newDraft(draft.context.scenario);
    const fresh = newDraft(scenario);
    const context = { ...draft.context, scenario };
    for (const field of [
      "industry",
      "sector",
      "position",
      "companyOrProject",
      "goal",
    ] as const) {
      if (draft.context[field] === previous.context[field])
        context[field] = fresh.context[field];
    }
    const definitions =
      JSON.stringify(draft.definitions) === JSON.stringify(previous.definitions)
        ? fresh.definitions
        : draft.definitions;
    update({
      context,
      definitions,
      mappings: mergeMappings(draft.sources, definitions),
      assumptions:
        !draft.assumptions.length ||
        (draft.assumptions.length === 1 &&
          draft.assumptions[0]?.expectedOutcome ===
            previous.assumptions[0]?.expectedOutcome)
          ? fresh.assumptions
          : draft.assumptions,
    });
    setGoalError(false);
  };
  function mergeMappings(
    sources: Draft["sources"],
    definitions: Draft["definitions"],
  ) {
    return reconcileMappings(sources, definitions, draft?.mappings ?? []);
  }
  const reviewMappings = (mappings: Draft["mappings"]) => {
    const mapped = withMappedSourceDates({ ...draft, mappings });
    const original = getDefaultRanges(draft.sources);
    return !state.editingDashboardId &&
      samePeriod(draft.dateRange, original.dateRange) &&
      samePeriod(draft.comparisonPeriod, original.comparisonPeriod)
      ? { ...mapped, ...getDefaultRanges(mapped.sources) }
      : mapped;
  };
  const updateMapping = (
    id: string,
    changes: Partial<Draft["mappings"][number]>,
  ) =>
    update(
      reviewMappings(
        draft.mappings.map((mapping) =>
          mapping.id === id ? { ...mapping, ...changes } : mapping,
        ),
      ),
    );
  const changeKpi = (id: string, part: Partial<KpiDefinition>) =>
    update({
      definitions: draft.definitions.map((d) =>
        d.id === id ? { ...d, ...part } : d,
      ),
    });
  const loadSample = () => {
    update(withSampleData(draft));
    setError("");
    setWorksheets([]);
    setDisposition(null);
  };
  const saveSources = (sources: Draft["sources"]) => {
    const added = sources.length - draft.sources.length;
    const defaults = getDefaultRanges(draft.sources);
    const useSourceDates =
      !state.editingDashboardId &&
      (!draft.sources.length ||
        (samePeriod(defaults.dateRange, draft.dateRange) &&
          samePeriod(defaults.comparisonPeriod, draft.comparisonPeriod)));
    update({
      sources,
      mappings: mergeMappings(sources, draft.definitions),
      ...(useSourceDates ? getDefaultRanges(sources) : {}),
    });
    setUploadNotice(`${added} ${added === 1 ? "source" : "sources"} added.`);
  };
  const upload = async (files: FileList | null) => {
    if (!files) return;
    if (state.interfaceSounds) prepareInterfaceSound();
    setBusy(true);
    setError("");
    setUploadNotice("");
    const sources = [...draft.sources];
    const pending = [...worksheets];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      if (sources.length + pending.length >= MAX_FILES) {
        errors.push(
          "Maximum five files per dashboard. Remove a source before adding another.",
        );
        break;
      }
      if (
        sources.some((s) => s.name === file.name) ||
        pending.some((s) => s.name === file.name)
      ) {
        errors.push(
          `${file.name} is already loaded. Remove it before replacing it.`,
        );
        continue;
      }
      try {
        const opened = await openImport(file);
        if ("readSheet" in opened) {
          if (opened.sheets.length > 1)
            pending.push({
              name: file.name,
              workbook: opened,
              selected: opened.sheets[0],
            });
          else sources.push(createDataSource(opened.readSheet()));
        } else {
          sources.push(createDataSource(opened));
        }
      } catch (e) {
        errors.push(
          e instanceof Error
            ? e.message
            : "File could not be read. Try another CSV or XLSX.",
        );
      }
    }
    setWorksheets(pending);
    if (sources.length > draft.sources.length) {
      saveSources(sources);
      if (state.interfaceSounds && errors.length === 0)
        void playInterfaceSound();
    }
    setError(errors.join(" "));
    setBusy(false);
  };
  const addWorksheet = ({ name, workbook, selected }: WorksheetChoice) => {
    setError("");
    try {
      saveSources([
        ...draft.sources,
        createDataSource(workbook.readSheet(selected)),
      ]);
      setWorksheets((current) =>
        current.filter((choice) => choice.name !== name),
      );
      if (state.interfaceSounds) void playInterfaceSound();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "The worksheet could not be read.",
      );
    }
  };
  const next = (approve = false) => {
    setError("");
    if (index === 0 && !draft.context.goal.trim()) {
      setGoalError(true);
      document.getElementById("dashboard-goal")?.focus();
      return;
    }
    if (index === 1) {
      if (!draft.definitions.length) {
        setError("Select at least one KPI.");
        return;
      }
      if (
        draft.definitions.some(
          (d) =>
            !Number.isFinite(d.warningThreshold) ||
            !Number.isFinite(d.criticalThreshold) ||
            d.warningThreshold < 0 ||
            d.criticalThreshold <= d.warningThreshold ||
            (d.target !== undefined && !Number.isFinite(d.target)),
        )
      ) {
        setError(
          "Targets must be numbers. Critical shortfall must exceed Watch shortfall (both at least zero).",
        );
        return;
      }
      update({ mappings: mergeMappings(draft.sources, draft.definitions) });
    }
    if (index === 2) {
      if (worksheets.length) {
        setError("Add or remove each pending workbook before continuing.");
        return;
      }
      if (!draft.sources.length) {
        setError("Choose at least one CSV or XLSX file.");
        return;
      }
    }
    if (index === 3) {
      const mappings = approve ? confirmFields(draft.mappings) : draft.mappings;
      if (mappings.some((m) => m.status === "suggested")) {
        setError(
          "Confirm each suggested mapping or choose “Leave unresolved”.",
        );
        return;
      }
      if (!mappings.some((m) => m.status === "confirmed")) {
        setError(
          "Confirm at least one valid mapping. Other KPIs may remain unavailable.",
        );
        return;
      }
      const reviewed = reviewMappings(mappings);
      if (![reviewed.dateRange, reviewed.comparisonPeriod].every(validRange)) {
        setError("Choose valid reporting and comparison periods.");
        return;
      }
      if (
        reviewed.dateRange.start <= reviewed.comparisonPeriod.end &&
        reviewed.comparisonPeriod.start <= reviewed.dateRange.end
      ) {
        setError("Reporting and comparison periods must not overlap.");
        return;
      }
      update(reviewed);
    }
    go(index + 1);
  };
  const selectedKpis = new Set(draft.definitions.map((kpi) => kpi.id));
  const query = search.trim().toLowerCase();
  const options = [
    ...draft.definitions,
    ...recommendKpis(draft.context.scenario).filter(
      (kpi) => !selectedKpis.has(kpi.id),
    ),
  ].filter((kpi) =>
    `${kpi.name} ${kpi.category}`.toLowerCase().includes(query),
  );
  const suggested = draft.mappings.filter((m) => m.status === "suggested");
  const expectedColumns = [
    ...new Set(
      ["date", ...draft.definitions.flatMap((d) => d.requiredInputs)].map(
        (input) => INPUT_ALIASES[input]?.[0] ?? input,
      ),
    ),
  ];
  const advancedDates = index === 3 && !!error && /periods/.test(error);
  const sourcePeriods = draft.sources.flatMap(({ period }) =>
    period ? [period] : [],
  );
  const outsideSourceDates =
    validRange(draft.dateRange) &&
    sourcePeriods.length > 0 &&
    sourcePeriods.length === draft.sources.length &&
    !sourcePeriods.some(
      (period) =>
        period.start <= draft.dateRange.end &&
        draft.dateRange.start <= period.end,
    );
  return (
    <>
      <Sheet
        title={titles[index]}
        eyebrow={
          state.editingDashboardId ? "Edit dashboard" : "Create dashboard"
        }
        onClose={() => {
          if (index === 4) returnToMapping();
          else if (!busy) close();
        }}
        className={index === 4 ? "dashboard-processing-sheet" : undefined}
        footer={
          <div className="actions">
            {index < 4 && (
              <button
                className="text-button setup-close"
                disabled={busy}
                onClick={() => setDisposition("discard")}
              >
                Discard {state.editingDashboardId ? "changes" : "draft"}
              </button>
            )}
            {index > 0 && index < 4 && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => go(index - 1)}
              >
                Back
              </button>
            )}
            {index < 4 && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => next(suggested.length > 0)}
              >
                {index === 3
                  ? suggested.length
                    ? "Confirm fields and generate"
                    : "Generate dashboard"
                  : "Continue"}
                <Icon name="arrow" />
              </button>
            )}
            {index === 4 && (
              <button className="secondary" onClick={returnToMapping}>
                Back to mapping
              </button>
            )}
          </div>
        }
      >
        {index < 4 && (
          <ol className="stepper" aria-label="Creation progress">
            {stepLabels.map((label, i) => (
              <li
                key={label}
                aria-current={i === index ? "step" : undefined}
                className={i <= index ? "active" : ""}
              >
                {label}
              </li>
            ))}
          </ol>
        )}
        {error && index !== 2 && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {index === 0 && (
          <div className="stack">
            <p className="subtitle">
              Start with a blank dashboard or choose a template for recommended
              KPIs.
            </p>
            <div className="choice-grid">
              {scenarios.map(([s, label, description]) => (
                <button
                  key={s}
                  className={`choice ${draft.context.scenario === s ? "selected" : ""}`}
                  aria-pressed={draft.context.scenario === s}
                  onClick={() => setScenario(s)}
                >
                  <strong>{label}</strong>
                  <small>{description}</small>
                </button>
              ))}
            </div>
            {draft.context.scenario === "other" && (
              <label className="field">
                <span id="business-type-label">Type of business</span>
                <input
                  aria-labelledby="business-type-label"
                  aria-describedby="business-type-hint"
                  maxLength={150}
                  value={draft.context.businessType ?? ""}
                  onChange={(e) =>
                    update({
                      context: {
                        ...draft.context,
                        businessType: e.target.value,
                      },
                    })
                  }
                />
                <small id="business-type-hint">
                  Optional. For example, “Bakery”, “Hair salon”, or “Logistics”.
                  You start with general KPIs and can add or remove any of them
                  in the next step.
                </small>
              </label>
            )}
            <label className="field">
              <span id="company-label">Company or project</span>
              <input
                aria-labelledby="company-label"
                aria-describedby="company-hint"
                maxLength={150}
                value={draft.context.companyOrProject}
                onChange={(e) =>
                  update({
                    context: {
                      ...draft.context,
                      companyOrProject: e.target.value,
                    },
                  })
                }
              />
              <small id="company-hint">
                Optional. This becomes the dashboard name.
              </small>
            </label>
            <label className="field" htmlFor="dashboard-goal">
              <span id="goal-label">Decision or goal</span>
              <textarea
                id="dashboard-goal"
                maxLength={1000}
                required
                value={draft.context.goal}
                aria-labelledby="goal-label"
                aria-invalid={goalError}
                aria-describedby={goalError ? "goal-error" : "goal-hint"}
                onChange={(e) => {
                  update({
                    context: { ...draft.context, goal: e.target.value },
                  });
                  if (e.target.value.trim()) setGoalError(false);
                }}
              />
              {goalError ? (
                <small id="goal-error" className="field-error" role="alert">
                  Enter a decision or goal to continue.
                </small>
              ) : (
                <small id="goal-hint">
                  Required. For example, “Reduce returns this quarter.”
                </small>
              )}
            </label>
            <details className="setup-advanced">
              <summary>Advanced context</summary>
              <div className="stack">
                {(
                  [
                    ["industry", "Industry"],
                    ["sector", "Sector / business area"],
                    ["position", "Your position"],
                  ] as const
                ).map(([key, label]) => (
                  <label className="field" key={key}>
                    {label}
                    <input
                      maxLength={150}
                      value={draft.context[key]}
                      onChange={(e) =>
                        update({
                          context: { ...draft.context, [key]: e.target.value },
                        })
                      }
                    />
                  </label>
                ))}
                <label className="field">
                  Original assumption
                  <textarea
                    maxLength={1000}
                    value={draft.assumptions[0]?.expectedOutcome ?? ""}
                    onChange={(e) =>
                      update({
                        assumptions: [
                          {
                            id: draft.assumptions[0]?.id ?? uid(),
                            title: "Decision assumption",
                            description: draft.context.goal,
                            expectedOutcome: e.target.value,
                            createdAt:
                              draft.assumptions[0]?.createdAt ??
                              new Date().toISOString(),
                          },
                          ...draft.assumptions.slice(1),
                        ],
                      })
                    }
                  />
                </label>
              </div>
            </details>
          </div>
        )}
        {index === 1 && (
          <div className="stack">
            <div className="setup-summary">
              <p role="status">
                <strong>{draft.definitions.length} selected</strong> · Choose at
                least one KPI. You can change targets later.
              </p>
            </div>
            <label className="field">
              Find a KPI
              <input
                value={search}
                ref={searchInput}
                onChange={(e) => setSearch(e.target.value)}
                type="search"
                placeholder="e.g. revenue"
              />
            </label>
            {!options.length && (
              <div className="notice">
                <p>No KPIs match “{search.trim()}”.</p>
                <button
                  className="text-button"
                  onClick={() => {
                    setSearch("");
                    searchInput.current?.focus();
                  }}
                >
                  Clear search
                </button>
              </div>
            )}
            {options.map((k) => {
              const selected = draft.definitions.find((d) => d.id === k.id);
              return (
                <div className="stack kpi-option" key={k.id}>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={!!selected}
                      onChange={(e) =>
                        update({
                          definitions: e.target.checked
                            ? [...draft.definitions, k]
                            : draft.definitions.filter((x) => x.id !== k.id),
                        })
                      }
                    />
                    <strong>{k.name}</strong>
                  </label>
                  <p className="subtitle">{k.description}</p>
                  {selected && (
                    <details className="setup-advanced">
                      <summary>Targets and alerts for {k.name}</summary>
                      <div className="stack">
                        <small>
                          Targets apply to the whole reporting period. Enter
                          percentages as 0–100.
                        </small>
                        <label className="field">
                          Target for {k.name}
                          <input
                            type="number"
                            step="any"
                            value={selected.target ?? ""}
                            onChange={(e) =>
                              changeKpi(k.id, {
                                target:
                                  e.target.value === ""
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </label>
                        <div className="two-fields">
                          <label className="field">
                            Watch shortfall %
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={selected.warningThreshold}
                              onChange={(e) =>
                                changeKpi(k.id, {
                                  warningThreshold: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                          <label className="field">
                            Critical shortfall %
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={selected.criticalThreshold}
                              onChange={(e) =>
                                changeKpi(k.id, {
                                  criticalThreshold: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                        </div>
                        <small>
                          Shortfall is measured against the target. Any adverse
                          difference from a zero target is critical.
                        </small>
                        <div className="actions">
                          <button
                            className="secondary"
                            disabled={draft.definitions[0]?.id === k.id}
                            onClick={() => {
                              const defs = [...draft.definitions];
                              const i = defs.findIndex((d) => d.id === k.id);
                              [defs[i - 1], defs[i]] = [defs[i], defs[i - 1]];
                              update({ definitions: defs });
                            }}
                          >
                            Move {k.name} up
                          </button>
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
            <button className="secondary" onClick={() => setCustom(!custom)}>
              {custom ? "Cancel custom KPI" : "Add custom KPI"}
            </button>
            {custom && (
              <CustomKpi
                onAdd={(k) => {
                  update({ definitions: [...draft.definitions, k] });
                  setCustom(false);
                }}
              />
            )}
          </div>
        )}
        {index === 2 && (
          <div className="stack">
            <p>
              Choose CSV or XLSX files. Next you’ll match the columns to each
              KPI.
            </p>
            {isSampleScenario(draft.context.scenario) && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  draft.sources.some((source) => !source.isSample)
                    ? setDisposition("sample")
                    : loadSample()
                }
              >
                {draft.sources.length ? "Replace with" : "Load"}{" "}
                {draft.context.scenario} sample data
              </button>
            )}
            {!isSampleScenario(draft.context.scenario) &&
              draft.context.scenario !== "custom" && (
                <p className="notice">
                  The {getTemplate(draft.context.scenario)?.label} template has
                  no sample data yet. Upload your own file.
                </p>
              )}
            {expectedColumns.length > 1 && (
              <details className="setup-advanced">
                <summary>CSV template and column names</summary>
                <p className="subtitle">
                  Use this header row to prepare a file for the selected KPIs.
                  Add one data row per record and use YYYY-MM-DD or YYYY-MM in
                  the date column.
                </p>
                <p className="mapping-summary">{expectedColumns.join(", ")}</p>
                <button
                  className="secondary"
                  onClick={() =>
                    downloadFile(
                      "daishi-kpi-template.csv",
                      Papa.unparse([expectedColumns]),
                      "text/csv;charset=utf-8",
                    )
                  }
                >
                  <Icon name="download" /> Download CSV template
                </button>
              </details>
            )}
            <p className="notice">
              Up to 5 files per dashboard · 2 MB and 5,000 rows per file
            </p>
            <label className="field">
              Choose CSV or XLSX files
              <input
                type="file"
                accept=".csv,.xlsx"
                multiple
                disabled={busy}
                onChange={(e) => {
                  void upload(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <div
              role="status"
              aria-atomic="true"
              className={busy ? "upload-progress" : undefined}
            >
              {busy ? (
                <>
                  <Icon name="file" size={18} /> Reading and validating files…
                </>
              ) : (
                uploadNotice
              )}
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {worksheets.map((choice) => (
              <section key={choice.name} className="panel stack">
                <h3>{choice.name}</h3>
                <label className="field">
                  Worksheet to import
                  <select
                    value={choice.selected}
                    onChange={(event) => {
                      const selected = event.target.value;
                      setWorksheets((current) =>
                        current.map((item) =>
                          item.name === choice.name
                            ? { ...item, selected }
                            : item,
                        ),
                      );
                      setError("");
                    }}
                  >
                    {choice.workbook.sheets.map((sheet) => (
                      <option key={sheet}>{sheet}</option>
                    ))}
                  </select>
                </label>
                <div className="actions">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => addWorksheet(choice)}
                  >
                    Add worksheet
                  </button>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => {
                      setWorksheets((current) =>
                        current.filter((item) => item.name !== choice.name),
                      );
                      setError("");
                    }}
                  >
                    Remove workbook
                  </button>
                </div>
              </section>
            ))}
            {draft.sources.map((s) => (
              <div key={s.id} className="panel stack">
                <strong>{s.name}</strong>
                <Badge status={s.isSample ? "sample" : "unavailable"}>
                  {s.isSample ? "Sample data" : "Uploaded file"}
                </Badge>
                <p>
                  {s.rowCount} rows · {s.fieldNames.length} fields
                  {s.selectedSheet ? ` · Sheet: ${s.selectedSheet}` : ""}
                </p>
                <p className="subtitle">{s.fieldNames.join(", ")}</p>
                {s.warnings.map((w, i) => (
                  <p className="notice" key={i}>
                    {w}
                  </p>
                ))}
                {(s.sheets?.length ?? 0) > 1 && (
                  <p className="notice">
                    Saved worksheet: {s.selectedSheet}. To import a different
                    worksheet, remove this data source and add the workbook
                    again.
                  </p>
                )}
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      const csv = Papa.unparse(
                        {
                          fields: s.fieldNames,
                          data: s.rows.map((r) =>
                            s.fieldNames.map((f) => r[f] ?? ""),
                          ),
                        },
                        { escapeFormulae: true },
                      );
                      downloadFile(
                        s.name.replace(/\.(?:csv|xlsx)$/i, "") + ".csv",
                        csv,
                        "text/csv;charset=utf-8",
                      );
                    }}
                  >
                    Download parsed CSV
                  </button>
                  <button
                    className="danger"
                    onClick={() => {
                      const sources = draft.sources.filter(
                        (x) => x.id !== s.id,
                      );
                      update({
                        sources,
                        mappings: mergeMappings(sources, draft.definitions),
                      });
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {index === 3 && (
          <div className="stack">
            <p>
              Suggestions are based on field-name aliases. Check the original
              fields and confirm every connection; low confidence is never
              accepted automatically.
            </p>
            <div className="setup-summary" aria-label="Mapping status">
              <p>
                <strong>
                  {
                    draft.mappings.filter((m) => m.status === "confirmed")
                      .length
                  }{" "}
                  confirmed
                </strong>{" "}
                · {suggested.length} to confirm ·{" "}
                {draft.mappings.filter((m) => m.status === "unresolved").length}{" "}
                unresolved
              </p>
              {suggested.length > 0 && (
                <p>
                  “Confirm fields and generate” approves the selected source
                  fields shown below.
                </p>
              )}
            </div>
            {outsideSourceDates && (
              <div className="notice">
                <p>No source records fall in the current reporting period.</p>
                <button
                  className="secondary"
                  onClick={() => update(getDefaultRanges(draft.sources))}
                >
                  Use latest source month
                </button>
              </div>
            )}
            <details
              className="setup-advanced"
              open={advancedDates || undefined}
            >
              <summary>
                Reporting and comparison dates
                {validRange(draft.dateRange) && (
                  <small className="setup-period-label">
                    {formatPeriod(draft.dateRange)}
                  </small>
                )}
              </summary>
              {sourcePeriods.length > 0 && !outsideSourceDates && (
                <button
                  className="text-button"
                  onClick={() => update(getDefaultRanges(draft.sources))}
                >
                  Use latest source month
                </button>
              )}
              <DateFields draft={draft} update={update} />
            </details>
            <section className="notice" aria-label="KPI data coverage">
              <h3>KPI data coverage</h3>
              {calculateAll(draft).map((result) => (
                <p key={result.kpiId}>
                  <strong>{result.name}</strong>:{" "}
                  {result.status === "unavailable"
                    ? result.qualityNotes[0]
                    : "Ready to calculate from the confirmed fields and selected period."}
                </p>
              ))}
            </section>
            {draft.definitions.map((k) => (
              <section className="panel stack" key={k.id}>
                <h3>{k.name}</h3>
                {k.custom && !k.requiredInputs.length ? (
                  <p className="notice">
                    Add a calculated KPI to track this measure.
                  </p>
                ) : (
                  draft.mappings
                    .filter((m) => m.kpiId === k.id)
                    .map((m) => (
                      <div key={m.id} className="mapping-row stack">
                        <strong>{m.inputName.replaceAll("_", " ")}</strong>
                        <label className="field">
                          Source field for {k.name} / {m.inputName}
                          <select
                            value={
                              m.sourceId && m.sourceField
                                ? `${m.sourceId}::${m.sourceField}`
                                : ""
                            }
                            onChange={(e) => {
                              const selectedField = e.target.value;
                              const divider = selectedField.indexOf("::");
                              const sourceId =
                                divider < 0
                                  ? ""
                                  : selectedField.slice(0, divider);
                              const sourceField =
                                divider < 0
                                  ? ""
                                  : selectedField.slice(divider + 2);
                              updateMapping(m.id, {
                                sourceId,
                                sourceField,
                                status: sourceField
                                  ? "suggested"
                                  : "unresolved",
                                confidence: 0,
                              });
                            }}
                          >
                            <option value="">No mapping</option>
                            {draft.sources.flatMap((s) =>
                              s.fieldNames.map((f) => (
                                <option
                                  key={`${s.id}:${f}`}
                                  value={`${s.id}::${f}`}
                                >
                                  {s.name} → {f}
                                </option>
                              )),
                            )}
                          </select>
                        </label>
                        <small>
                          {m.confidence > 0
                            ? `${Math.round(m.confidence * 100)}% alias confidence · `
                            : ""}
                          {m.status}
                        </small>
                        {m.sourceField && (
                          <div className="actions">
                            {m.status !== "confirmed" && (
                              <button
                                className="secondary"
                                onClick={() =>
                                  updateMapping(m.id, { status: "confirmed" })
                                }
                              >
                                Confirm mapping
                              </button>
                            )}
                            {m.status !== "unresolved" && (
                              <button
                                className="text-button"
                                onClick={() =>
                                  updateMapping(m.id, { status: "unresolved" })
                                }
                              >
                                Leave unresolved
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                )}
              </section>
            ))}
            {suggested.length > 0 && (
              <button
                className="secondary"
                onClick={() =>
                  update(reviewMappings(confirmFields(draft.mappings)))
                }
              >
                Confirm all selected fields
              </button>
            )}
            <p className="notice">
              By confirming, you approve the selected fields above. Unmapped
              inputs remain unavailable. Review dates and missing values before
              using results.
            </p>
          </div>
        )}
        {index === 4 && !error && (
          <DashboardProcessing kind="generate" phase={generationPhase ?? 0} />
        )}
      </Sheet>
      {disposition && (
        <Sheet
          title={
            disposition === "sample"
              ? "Replace sources in this draft?"
              : state.editingDashboardId
                ? "Discard these changes?"
                : "Discard this draft?"
          }
          onClose={() => setDisposition(null)}
          footer={
            <div className="actions">
              <button
                className="secondary"
                onClick={() => setDisposition(null)}
              >
                Keep working
              </button>
              <button
                className="danger"
                onClick={() => {
                  if (disposition === "sample") {
                    loadSample();
                    return;
                  }
                  patch({
                    draft: state.pausedSetup?.draft ?? null,
                    draftStep: state.pausedSetup?.draftStep ?? 0,
                    editingDashboardId:
                      state.pausedSetup?.editingDashboardId ?? null,
                    pausedSetup: null,
                  });
                  close();
                }}
              >
                {disposition === "sample"
                  ? "Use sample data"
                  : state.editingDashboardId
                    ? "Discard changes"
                    : "Discard draft"}
              </button>
            </div>
          }
        >
          <p>
            {disposition === "sample"
              ? "This replaces the files and mappings in the open setup. The saved dashboard stays available until you generate the new view."
              : state.editingDashboardId
                ? "The dashboard will reopen with its last saved setup."
                : "This removes the unfinished setup from this browser."}
          </p>
        </Sheet>
      )}
    </>
  );
}
function DateFields({
  draft,
  update,
}: {
  draft: Draft;
  update: (p: Partial<Draft>) => void;
}) {
  return (
    <div className="panel stack">
      {(["dateRange", "comparisonPeriod"] as const).map((key) => (
        <fieldset key={key}>
          <legend>
            {key === "dateRange" ? "Reporting period" : "Comparison period"}
          </legend>
          <div className="two-fields">
            {(["start", "end"] as const).map((bound) => (
              <label className="field" key={bound}>
                {bound === "start" ? "From" : "To"}
                <input
                  type="date"
                  value={draft[key][bound]}
                  onChange={(e) =>
                    update({
                      [key]: { ...draft[key], [bound]: e.target.value },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
function CustomKpi({ onAdd }: { onAdd: (k: KpiDefinition) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState<KpiDefinition["unit"]>("number");
  const [period, setPeriod] = useState<KpiDefinition["period"]>("month");
  const [formulaKey, setFormulaKey] = useState("sum");
  return (
    <div className="panel stack">
      <h3>Custom KPI definition</h3>
      <p>
        Choose how to calculate this KPI. You’ll select its numeric column when
        you review the source.
      </p>
      <label className="field">
        Custom KPI name
        <input
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="field">
        Definition
        <textarea
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label className="field">
        Calculation
        <select
          value={formulaKey}
          onChange={(e) => setFormulaKey(e.target.value)}
        >
          <option value="sum">Sum</option>
          <option value="mean">Average</option>
        </select>
      </label>
      <label className="field">
        Unit
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as KpiDefinition["unit"])}
        >
          {["number", "currency", "percentage", "hours"].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Reporting cadence
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as KpiDefinition["period"])}
        >
          {["day", "week", "month"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button
        className="primary"
        disabled={!name.trim() || !description.trim()}
        onClick={() =>
          onAdd({
            id: uid(),
            name: name.trim(),
            description,
            unit,
            period,
            custom: true,
            category: "operational",
            formulaKey,
            requiredInputs: ["value"],
            direction: "higher-is-better",
            warningThreshold: 5,
            criticalThreshold: 10,
          })
        }
      >
        Add definition
      </button>
    </div>
  );
}
