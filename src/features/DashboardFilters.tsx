import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import {
  activeFilters,
  filterLabel,
  filterOptions,
  filterValues,
} from "../domain/filters";
import { parseDate, validRange } from "../domain/calculations";
import { getMonthRanges, reportingMonthLabel } from "../domain/sampleScenarios";
import type {
  Dashboard,
  DashboardFilters as Selections,
  DateRange,
} from "../domain/models";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function showPeriod(range: DateRange) {
  return validRange(range)
    ? dateLabel.formatRange(new Date(range.start), new Date(range.end))
    : "Unavailable";
}

type PeriodChoice = ReturnType<typeof getMonthRanges> & { label: string };

function availablePeriods({ sources, mappings }: Dashboard) {
  const sourceMonths = new Set<string>();
  for (const source of sources) {
    const dateFields = [
      ...new Set(
        mappings
          .filter(
            (m) =>
              m.inputName === "date" &&
              m.status === "confirmed" &&
              m.sourceId === source.id,
          )
          .map((m) => m.sourceField),
      ),
    ];
    const dates = dateFields.length
      ? source.rows.flatMap((row) =>
          dateFields.map((field) => parseDate(row[field])),
        )
      : [source.period?.start, source.period?.end];
    for (const date of dates) {
      if (date) sourceMonths.add(`${date.slice(0, 7)}-01`);
    }
  }
  const ordered = [...sourceMonths].sort().reverse();
  const months = ordered.map((month) => ({
    label: reportingMonthLabel.format(new Date(month)),
    ...getMonthRanges(month),
  }));
  const presets: PeriodChoice[] = [];
  const [latest] = ordered;
  if (latest) {
    presets.push({ ...months[0], label: "Latest source month" });
    const quarter = getMonthRanges(latest, 3);
    if (ordered.at(-1)! <= quarter.dateRange.start) {
      presets.push({ ...quarter, label: "Last 3 source months" });
    }
  }
  return { presets, months };
}

const samePeriod = (a: DateRange, b: DateRange) =>
  a.start === b.start && a.end === b.end;
const overlaps = (a: DateRange, b: DateRange) =>
  a.start <= b.end && b.start <= a.end;

function toggleValue(selections: Selections, field: string, value: string) {
  const existing = filterValues(selections[field]);
  const next = { ...selections };
  const values = existing.includes(value)
    ? existing.filter((item) => item !== value)
    : [...existing, value];
  if (values.length) next[field] = values;
  else delete next[field];
  return next;
}

function Chips({
  filters,
  onRemove,
}: {
  filters: Selections;
  onRemove: (field: string, value: string) => void;
}) {
  return activeFilters(filters).flatMap(({ field, values }) =>
    values.map((value) => (
      <button
        className="filter-chip"
        key={JSON.stringify([field, value])}
        onClick={() => onRemove(field, value)}
        aria-label={`Remove ${filterLabel(field)}: ${value}`}
      >
        <span>
          {filterLabel(field)}: {value}
        </span>
        <Icon name="close" size={14} />
      </button>
    )),
  );
}

type View = Pick<Dashboard, "dateRange" | "comparisonPeriod" | "filters">;

function FilterEditor({
  dashboard,
  presets,
  months,
  options,
  onApply,
  onClose,
  onGuideHelp,
}: {
  dashboard: Dashboard;
  presets: PeriodChoice[];
  months: PeriodChoice[];
  options: ReturnType<typeof filterOptions>;
  onApply: (view: View) => void;
  onClose: () => void;
  onGuideHelp?: () => void;
}) {
  const [view, setView] = useState<View>({
    dateRange: dashboard.dateRange,
    comparisonPeriod: dashboard.comparisonPeriod,
    filters: dashboard.filters,
  });
  const [field, setField] = useState(options[0]?.field ?? "");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [custom, setCustom] = useState(false);
  const current = options.find((option) => option.field === field);
  const values =
    current?.values.filter((value) =>
      value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    ) ?? [];
  const matchedPreset = presets.find(
    (preset) =>
      samePeriod(view.dateRange, preset.dateRange) &&
      samePeriod(view.comparisonPeriod, preset.comparisonPeriod),
  );
  const matchedMonth = months.find((month) =>
    samePeriod(view.dateRange, month.dateRange),
  );
  const comparisonMonth = months.find((month) =>
    samePeriod(view.comparisonPeriod, month.dateRange),
  );
  const updatePeriods = (
    periods: Pick<View, "dateRange" | "comparisonPeriod">,
  ) => {
    setView({
      ...view,
      dateRange: periods.dateRange,
      comparisonPeriod: periods.comparisonPeriod,
    });
    setError("");
  };
  const changeChoice = (key: string, value: string) =>
    setView({ ...view, filters: toggleValue(view.filters, key, value) });

  function apply() {
    if (![view.dateRange, view.comparisonPeriod].every(validRange)) {
      setCustom(true);
      setError("Enter a start and end date in order for both periods.");
      return;
    }
    if (overlaps(view.dateRange, view.comparisonPeriod)) {
      setCustom(true);
      setError(
        "The reporting and comparison periods overlap. Change one period and try again.",
      );
      return;
    }
    onApply(view);
  }

  return (
    <Sheet
      title="Dates and filters"
      onClose={onClose}
      footer={
        <div className="actions">
          {onGuideHelp && (
            <button className="text-button" onClick={onGuideHelp}>
              Practice dates and filters
            </button>
          )}
          <button className="primary" onClick={apply}>
            Apply to dashboard <Icon name="arrow" />
          </button>
        </div>
      }
    >
      <div className="stack filter-editor">
        <section aria-labelledby="period-filter-title" className="stack">
          <h3 id="period-filter-title">Date range</h3>
          {presets.length > 0 && (
            <div className="actions">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  className="secondary filter-option"
                  aria-pressed={matchedPreset === preset}
                  onClick={() => updatePeriods(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          {months.length > 0 && (
            <div className="two-fields">
              <label className="field">
                Reporting month
                <select
                  value={matchedMonth?.dateRange.start ?? ""}
                  onChange={(event) => {
                    const month = months.find(
                      (choice) => choice.dateRange.start === event.target.value,
                    );
                    if (month) {
                      const automatic =
                        matchedMonth &&
                        samePeriod(
                          view.comparisonPeriod,
                          matchedMonth.comparisonPeriod,
                        );
                      updatePeriods({
                        dateRange: month.dateRange,
                        comparisonPeriod:
                          !automatic &&
                          validRange(view.comparisonPeriod) &&
                          !overlaps(month.dateRange, view.comparisonPeriod)
                            ? view.comparisonPeriod
                            : month.comparisonPeriod,
                      });
                    }
                  }}
                >
                  <option value="" disabled>
                    Choose a month
                  </option>
                  {months.map((month) => (
                    <option
                      key={month.dateRange.start}
                      value={month.dateRange.start}
                    >
                      {month.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Comparison month
                <select
                  value={comparisonMonth?.dateRange.start ?? ""}
                  onChange={(event) => {
                    const month = months.find(
                      (choice) => choice.dateRange.start === event.target.value,
                    );
                    if (month)
                      updatePeriods({
                        dateRange: view.dateRange,
                        comparisonPeriod: month.dateRange,
                      });
                  }}
                >
                  <option value="" disabled>
                    Choose a comparison month
                  </option>
                  {months.map((month) => (
                    <option
                      key={month.dateRange.start}
                      value={month.dateRange.start}
                      disabled={overlaps(view.dateRange, month.dateRange)}
                    >
                      {month.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="filter-period-summary">
            <p>
              Reporting <strong>{showPeriod(view.dateRange)}</strong>
            </p>
            <p>
              Comparison <strong>{showPeriod(view.comparisonPeriod)}</strong>
            </p>
          </div>
          <p className="subtitle">
            Targets stay as set. Review them if you change the length of the
            reporting period.
          </p>
          <button
            className="text-button disclosure-button"
            aria-expanded={custom}
            aria-controls="custom-periods"
            onClick={() => setCustom(!custom)}
          >
            Custom reporting and comparison dates{" "}
            <Icon name="chevron" size={15} />
          </button>
          <div id="custom-periods" hidden={!custom}>
            {(["dateRange", "comparisonPeriod"] as const).map((key) => (
              <fieldset className="date-filter-fields" key={key}>
                <legend>
                  {key === "dateRange"
                    ? "Reporting period"
                    : "Comparison period"}
                </legend>
                <div className="two-fields">
                  {(["start", "end"] as const).map((bound) => (
                    <label className="field" key={bound}>
                      {key === "dateRange" ? "Reporting" : "Comparison"} {bound}
                      <input
                        type="date"
                        required
                        value={view[key][bound]}
                        aria-invalid={!!error}
                        aria-describedby={
                          error ? "period-filter-error" : undefined
                        }
                        onInput={(event) =>
                          updatePeriods({
                            ...view,
                            [key]: {
                              ...view[key],
                              [bound]: event.currentTarget.value,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {error && (
            <p className="error" role="alert" id="period-filter-error">
              {error}
            </p>
          )}
        </section>
        <section
          className="stack filter-dimensions"
          aria-labelledby="source-filter-title"
        >
          <h3 id="source-filter-title">Source fields</h3>
          {current ? (
            <>
              <label className="field">
                Filter by field
                <select
                  value={field}
                  onChange={(event) => {
                    setField(event.target.value);
                    setSearch("");
                  }}
                >
                  {options.map((option) => (
                    <option key={option.field} value={option.field}>
                      {filterLabel(option.field)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="subtitle">
                Choose any values to include. Results must match each selected
                field.
              </p>
              {current.sourceCount <
                dashboard.sources.filter(
                  (source) => source.status !== "invalid",
                ).length && (
                <p className="notice">
                  This field is available in {current.sourceCount}{" "}
                  {current.sourceCount === 1 ? "source" : "sources"}. KPIs from
                  sources without this field become unavailable while the filter
                  is active.
                </p>
              )}
              {current.values.length > 8 && (
                <label className="field">
                  Search {filterLabel(field)} values{" "}
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
              )}
              <fieldset className="filter-values">
                <legend>{filterLabel(field)} values</legend>
                {values.length ? (
                  values.slice(0, 80).map((value) => (
                    <label className="checkbox" key={value}>
                      <input
                        type="checkbox"
                        checked={filterValues(view.filters[field]).includes(
                          value,
                        )}
                        onChange={() => changeChoice(field, value)}
                      />{" "}
                      <span>{value}</span>
                    </label>
                  ))
                ) : (
                  <p role="status">
                    No values match your search. Try another word.
                  </p>
                )}
              </fieldset>
              {values.length > 80 && (
                <p role="status">
                  Showing 80 of {values.length} values. Refine your search to
                  see another value.
                </p>
              )}
            </>
          ) : (
            <p className="subtitle">
              This data has no category fields. Upload a file with fields such
              as Location, Channel, or Status to filter by them.
            </p>
          )}
          {activeFilters(view.filters).length > 0 && (
            <div className="actions" aria-label="Selected filter values">
              <Chips filters={view.filters} onRemove={changeChoice} />
            </div>
          )}
        </section>
      </div>
    </Sheet>
  );
}

export function DashboardFilters({
  dashboard,
  sourceLabel,
  onUpdate,
  open,
  onOpenChange,
  changedKpis,
  onGuideHelp,
}: {
  dashboard: Dashboard;
  sourceLabel: string;
  onUpdate: (dashboard: Dashboard) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  changedKpis?: number;
  onGuideHelp?: () => void;
}) {
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closed) return;
    const focus = requestAnimationFrame(() =>
      opener.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(focus);
  }, [open]);
  const options = useMemo(
    () => filterOptions(dashboard.sources, dashboard.mappings),
    [dashboard.sources, dashboard.mappings],
  );
  const { presets, months } = useMemo(
    () => availablePeriods(dashboard),
    [dashboard.sources, dashboard.mappings],
  );
  const selected = activeFilters(dashboard.filters);
  const resetDates =
    presets[0] &&
    (!samePeriod(dashboard.dateRange, presets[0].dateRange) ||
      !samePeriod(dashboard.comparisonPeriod, presets[0].comparisonPeriod));
  const dateChipLabel =
    [...presets, ...months].find(
      (preset) =>
        samePeriod(dashboard.dateRange, preset.dateRange) &&
        samePeriod(dashboard.comparisonPeriod, preset.comparisonPeriod),
    )?.label ??
    `${showPeriod(dashboard.dateRange)} vs ${showPeriod(dashboard.comparisonPeriod)}`;
  const results = dashboard.kpiResults.filter(
    (result) => result.value !== undefined,
  ).length;
  const changeView = (view: Partial<View>) => {
    onUpdate({ ...dashboard, ...view });
    if (!open) opener.current?.focus();
  };
  const defaultDates = presets[0]
    ? {
        dateRange: presets[0].dateRange,
        comparisonPeriod: presets[0].comparisonPeriod,
      }
    : {};

  return (
    <section
      className="panel context-card"
      aria-label="Dashboard view settings"
    >
      <div className="view-bar">
        <div className="view-date">
          <span>Reporting period</span>
          <strong>{showPeriod(dashboard.dateRange)}</strong>
        </div>
        <div className="view-date view-date-secondary">
          <span>Compared with</span>
          <strong>{showPeriod(dashboard.comparisonPeriod)}</strong>
        </div>
        <div className="view-date view-date-secondary">
          <span>Data source</span>
          <strong>{sourceLabel}</strong>
        </div>
        <button
          className="secondary"
          ref={opener}
          onClick={() => onOpenChange(true)}
        >
          <Icon name="filter" /> Dates and filters
        </button>
      </div>
      <div
        className={
          results === dashboard.kpiResults.length &&
          !selected.length &&
          !resetDates &&
          !changedKpis
            ? "view-summary view-summary--all-available"
            : "view-summary"
        }
      >
        <p className="view-count">
          {results} of {dashboard.kpiResults.length} KPIs available
          {selected.length
            ? ` · ${selected.length} ${selected.length === 1 ? "field" : "fields"} filtered`
            : ""}
          {!!changedKpis && ` · ${changedKpis} updated`}
        </p>
        {(selected.length > 0 || resetDates) && (
          <div className="actions" aria-label="Active filters">
            {resetDates && (
              <button
                className="filter-chip"
                aria-label={`Reset reporting and comparison dates: ${dateChipLabel}`}
                onClick={() => changeView(defaultDates)}
              >
                <span>{dateChipLabel}</span> <Icon name="close" size={14} />
              </button>
            )}
            <Chips
              filters={dashboard.filters}
              onRemove={(field, value) =>
                changeView({
                  filters: toggleValue(dashboard.filters, field, value),
                })
              }
            />
            <button
              className="text-button"
              onClick={() => changeView({ ...defaultDates, filters: {} })}
            >
              Reset view
            </button>
          </div>
        )}
      </div>
      {open && (
        <FilterEditor
          dashboard={dashboard}
          presets={presets}
          months={months}
          options={options}
          onApply={changeView}
          onClose={() => onOpenChange(false)}
          onGuideHelp={onGuideHelp}
        />
      )}
    </section>
  );
}
