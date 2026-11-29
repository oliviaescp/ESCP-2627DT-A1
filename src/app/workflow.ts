import type { DataSource, Dashboard, Draft, Scenario } from "../domain/models";
import { recommendKpis } from "../domain/kpiDefinitions";
import { calculateAll } from "../domain/calculations";
import { generateWarnings } from "../domain/warningRules";
import { suggestMappings } from "../domain/mappingRules";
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
  return {
    context: {
      industry:
        scenario === "restaurant" ? "Hospitality" : "Professional services",
      sector:
        scenario === "restaurant" ? "Independent restaurant" : "Consulting",
      position: "Manager",
      companyOrProject:
        scenario === "restaurant"
          ? "Northstar Kitchen"
          : "Northstar Consulting",
      goal:
        scenario === "restaurant"
          ? "Assess readiness to open a second location"
          : "Improve delivery while maintaining team capacity",
      scenario,
    },
    assumptions: [
      {
        id: uid(),
        title:
          scenario === "restaurant" ? "Menu relaunch" : "Delivery improvement",
        description: "Original decision rationale",
        expectedOutcome:
          scenario === "restaurant"
            ? "Grow monthly revenue by 10% without increasing the food cost ratio."
            : "Reach 80% project completion and 75% utilization.",
        createdAt: new Date().toISOString(),
      },
    ],
    definitions: recommendKpis(scenario).slice(0, 4),
    sources: [],
    mappings: [],
    dateRange: { start: "2026-06-01", end: "2026-06-30" },
    comparisonPeriod: { start: "2026-05-01", end: "2026-05-31" },
    filters: {},
  };
}
export function withSampleData(draft: Draft): Draft {
  if (draft.context.scenario === "custom") return draft;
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
      new Date().toISOString(),
      freshnessDays,
    ),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    warningReviews: existing?.warningReviews,
    chartType: existing?.chartType ?? "line",
  };
}
export function removeSource(d: Draft, id: string): Draft {
  return {
    ...d,
    sources: d.sources.filter((s) => s.id !== id),
    mappings: d.mappings.filter((m) => m.sourceId !== id),
  };
}
export function allSources(
  dashboards: Dashboard[],
  draft: Draft | null,
): DataSource[] {
  return [
    ...new Map(
      [...dashboards.flatMap((d) => d.sources), ...(draft?.sources ?? [])].map(
        (s) => [s.id, s],
      ),
    ).values(),
  ];
}
