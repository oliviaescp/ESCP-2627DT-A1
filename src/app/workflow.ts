import type { DataSource, Dashboard, Draft, Scenario } from "../domain/models";
import { recommendKpis } from "../domain/kpiDefinitions";
import { getTemplate, isSampleScenario } from "../domain/businessTemplates";
import { calculateAll } from "../domain/calculations";
import { generateWarnings } from "../domain/warningRules";
import { reconcileMappings, suggestMappings } from "../domain/mappingRules";
import { sourceWithDateRange } from "../domain/sourceDates";
import {
  createSampleSources,
  getDefaultRanges,
} from "../domain/sampleScenarios";
export const uid = () => crypto.randomUUID();
export function newDraft(scenario: Scenario = "restaurant"): Draft {
  if (scenario === "custom") {
    return {
      context: {
        scenario,
        industry: "",
        sector: "",
        position: "",
        companyOrProject: "",
        goal: "",
      },
      assumptions: [],
      definitions: [],
      sources: [],
      mappings: [],
      ...getDefaultRanges([]),
      filters: {},
    };
  }
  const template = getTemplate(scenario)!;
  return {
    context: {
      industry: template.industry,
      sector: template.sector,
      position: template.position,
      companyOrProject: template.companyOrProject,
      goal: template.goal,
      scenario,
    },
    assumptions: template.expectedOutcome
      ? [
          {
            id: uid(),
            title: template.assumptionTitle ?? "Decision assumption",
            description: "Original decision rationale",
            expectedOutcome: template.expectedOutcome,
            createdAt: new Date().toISOString(),
          },
        ]
      : [],
    definitions: recommendKpis(scenario).slice(0, 4),
    sources: [],
    mappings: [],
    dateRange: { start: "2026-06-01", end: "2026-06-30" },
    comparisonPeriod: { start: "2026-05-01", end: "2026-05-31" },
    filters: {},
  };
}
export function withSampleData(draft: Draft): Draft {
  if (!isSampleScenario(draft.context.scenario)) return draft;
  const sources = createSampleSources(draft.context.scenario);
  return {
    ...draft,
    sources,
    mappings: suggestMappings(sources, draft.definitions),
    ...getDefaultRanges(sources),
    filters: {},
  };
}

export function refreshSampleSources(draft: Draft): Draft {
  const sources = draft.sources.map((source) => {
    if (!source.isSample || source.type !== "sample") return source;
    const scenario =
      source.id === "sample-restaurant"
        ? "restaurant"
        : source.id === "sample-consulting"
          ? "consulting"
          : null;
    if (!scenario) return source;
    const [updated] = createSampleSources(scenario);
    return updated.period && (source.period?.end ?? "") < updated.period.end
      ? updated
      : source;
  });
  return sources.some((source, index) => source !== draft.sources[index])
    ? { ...draft, sources }
    : draft;
}

export function confirmFields(mappings: Draft["mappings"]): Draft["mappings"] {
  return mappings.map((mapping) => ({
    ...mapping,
    status:
      mapping.sourceId && mapping.sourceField && mapping.status !== "unresolved"
        ? "confirmed"
        : "unresolved",
  }));
}
export function buildDashboard(
  draft: Draft,
  name?: string,
  existing?: Dashboard,
  freshnessDays = 45,
): Dashboard {
  const now = new Date().toISOString();
  draft = withMappedSourceDates(draft);
  const kpiResults = calculateAll(draft);
  return {
    ...draft,
    id: existing?.id ?? uid(),
    name:
      name?.trim() ||
      draft.context.companyOrProject.trim() ||
      "Untitled dashboard",
    kpiResults,
    warnings: generateWarnings(
      kpiResults,
      draft.sources,
      draft.definitions,
      now,
      freshnessDays,
    ),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    warningReviews: existing?.warningReviews,
    decisions: existing?.decisions,
    chartType: existing?.chartType ?? "line",
  };
}
export function withMappedSourceDates(draft: Draft): Draft {
  const sources = draft.sources.map((source) =>
    sourceWithDateRange(source, draft.mappings),
  );
  return sources.some((source, i) => source !== draft.sources[i])
    ? { ...draft, sources }
    : draft;
}

export function refreshDashboardWarnings(
  dashboard: Dashboard,
  freshnessDays: number,
  now: string = new Date().toISOString(),
): Dashboard {
  return {
    ...dashboard,
    warnings: generateWarnings(
      dashboard.kpiResults,
      dashboard.sources,
      dashboard.definitions,
      now,
      freshnessDays,
    ),
  };
}

export function removeSource(d: Draft, id: string): Draft {
  const sources = d.sources.filter((source) => source.id !== id);
  if (sources.length === d.sources.length) return d;
  return {
    ...d,
    sources,
    mappings: reconcileMappings(sources, d.definitions, d.mappings),
  };
}

export function replaceSource(draft: Draft, source: DataSource): Draft {
  if (!draft.sources.some(({ id }) => id === source.id)) return draft;
  const sources = draft.sources.map((saved) =>
    saved.id === source.id ? source : saved,
  );
  const mappings = draft.mappings.map((mapping) =>
    mapping.sourceId === source.id && mapping.status === "confirmed"
      ? { ...mapping, status: "suggested" as const, confidence: 0 }
      : mapping,
  );
  return {
    ...draft,
    sources,
    mappings: reconcileMappings(sources, draft.definitions, mappings),
  };
}

export function allSources(
  dashboards: Dashboard[],
  draft: Draft | null,
  pausedDraft?: Draft,
): DataSource[] {
  return [
    ...new Map(
      [
        ...dashboards.flatMap((d) => d.sources),
        ...(pausedDraft?.sources ?? []),
        ...(draft?.sources ?? []),
      ].map((s) => [s.id, s]),
    ).values(),
  ];
}
