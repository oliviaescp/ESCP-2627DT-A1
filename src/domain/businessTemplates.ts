import type {
  SampleScenario,
  Scenario,
  TemplateScenario,
  UserContext,
} from "./models";

/**
 * Business templates offered on the first creation step.
 * Each template pre-fills the context and recommends KPIs; only the
 * restaurant and consulting templates ship with fictional sample data.
 */
export type BusinessTemplate = {
  id: TemplateScenario;
  label: string;
  description: string;
  industry: string;
  sector: string;
  position: string;
  companyOrProject: string;
  goal: string;
  assumptionTitle?: string;
  expectedOutcome?: string;
  kpiIds: string[];
};

export const BUSINESS_TEMPLATES: BusinessTemplate[] = [
  {
    id: "restaurant",
    label: "Restaurant",
    description: "Sales, food costs, and repeat customers",
    industry: "Hospitality",
    sector: "Independent restaurant",
    position: "Manager",
    companyOrProject: "Northstar Kitchen",
    goal: "Assess readiness to open a second location",
    assumptionTitle: "Menu relaunch",
    expectedOutcome:
      "Grow monthly revenue by 10% without increasing the food cost ratio.",
    kpiIds: [
      "revenue",
      "food-cost",
      "repeat-customers",
      "team-satisfaction",
      "revenue-growth",
      "delivery-share",
    ],
  },
  {
    id: "consulting",
    label: "Consulting",
    description: "Projects, delivery, and team capacity",
    industry: "Professional services",
    sector: "Consulting",
    position: "Manager",
    companyOrProject: "Northstar Consulting",
    goal: "Improve delivery while maintaining team capacity",
    assumptionTitle: "Delivery improvement",
    expectedOutcome: "Reach 80% project completion and 75% utilization.",
    kpiIds: [
      "consulting-revenue",
      "project-completion",
      "team-utilization",
      "client-satisfaction",
      "overdue-tasks",
    ],
  },
  {
    id: "retail",
    label: "Retail store",
    description: "Store sales, margins, and visitor conversion",
    industry: "Retail",
    sector: "Physical store",
    position: "Manager",
    companyOrProject: "",
    goal: "Decide whether to extend opening hours",
    assumptionTitle: "Extended opening hours",
    expectedOutcome:
      "Grow monthly revenue by 8% while keeping gross margin at 40% or more.",
    kpiIds: [
      "revenue",
      "gross-margin",
      "store-conversion",
      "repeat-customers",
      "revenue-growth",
      "stockout-rate",
    ],
  },
  {
    id: "ecommerce",
    label: "E-commerce",
    description: "Online orders, returns, and marketing costs",
    industry: "Retail",
    sector: "E-commerce / online store",
    position: "Manager",
    companyOrProject: "",
    goal: "Check whether the new marketing campaign is paying off",
    assumptionTitle: "Marketing campaign",
    expectedOutcome:
      "Reach 3% online conversion while keeping marketing costs under 15% of revenue.",
    kpiIds: [
      "revenue",
      "online-conversion",
      "marketing-cost-ratio",
      "return-rate",
      "revenue-growth",
      "cart-abandonment",
      "repeat-customers",
    ],
  },
  {
    id: "manufacturing",
    label: "Manufacturing",
    description: "Output, quality, and on-time delivery",
    industry: "Manufacturing",
    sector: "Production",
    position: "Manager",
    companyOrProject: "",
    goal: "Decide whether to add a second production shift",
    assumptionTitle: "Second shift",
    expectedOutcome:
      "Increase production volume while keeping the scrap rate under 2% and on-time delivery at 95%.",
    kpiIds: [
      "production-volume",
      "scrap-rate",
      "on-time-delivery",
      "machine-utilization",
      "revenue",
      "gross-margin",
    ],
  },
  {
    id: "saas",
    label: "Software / SaaS",
    description: "Recurring revenue, churn, and trial conversion",
    industry: "Technology",
    sector: "Software / SaaS",
    position: "Manager",
    companyOrProject: "",
    goal: "Validate the new pricing plan",
    assumptionTitle: "Pricing change",
    expectedOutcome:
      "Grow recurring revenue by 10% without monthly churn rising above 3%.",
    kpiIds: [
      "mrr",
      "churn-rate",
      "new-customers",
      "trial-conversion",
      "revenue-growth",
      "client-satisfaction",
    ],
  },
  {
    id: "real-estate",
    label: "Real estate",
    description: "Occupancy, rent collection, and maintenance",
    industry: "Real estate",
    sector: "Rental property",
    position: "Manager",
    companyOrProject: "",
    goal: "Decide whether to acquire another rental property",
    assumptionTitle: "Portfolio expansion",
    expectedOutcome:
      "Keep occupancy at 95% or more and maintenance costs under 10% of rental income.",
    kpiIds: [
      "rental-income",
      "occupancy-rate",
      "rent-collection",
      "maintenance-cost-ratio",
      "tenant-satisfaction",
    ],
  },
  {
    id: "other",
    label: "Other business",
    description: "Any other type of business, with general KPIs",
    industry: "",
    sector: "",
    position: "",
    companyOrProject: "",
    goal: "",
    kpiIds: [
      "revenue",
      "revenue-growth",
      "gross-margin",
      "repeat-customers",
      "client-satisfaction",
      "team-satisfaction",
    ],
  },
];

export const SAMPLE_SCENARIOS: readonly SampleScenario[] = [
  "restaurant",
  "consulting",
];

export const isSampleScenario = (
  scenario: Scenario,
): scenario is SampleScenario =>
  (SAMPLE_SCENARIOS as readonly string[]).includes(scenario);

export const getTemplate = (scenario: Scenario): BusinessTemplate | undefined =>
  BUSINESS_TEMPLATES.find((template) => template.id === scenario);

/** Short human label, e.g. "Retail store" or the typed business type for "Other". */
export function scenarioLabel(
  context: Pick<UserContext, "scenario" | "businessType">,
): string {
  if (context.scenario === "custom") return "Custom";
  if (context.scenario === "other")
    return context.businessType?.trim() || "Other business";
  return getTemplate(context.scenario)?.label ?? context.scenario;
}
