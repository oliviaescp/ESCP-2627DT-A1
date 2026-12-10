import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";

const runtimeErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(runtimeErrors.get(page) ?? []).toEqual([]);
});

async function start(
  page: Page,
  scenario: "restaurant" | "consulting" = "restaurant",
) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create custom dashboard" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("button", {
      name: scenario === "restaurant" ? /^Restaurant\b/ : /^Consulting\b/,
    })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "What matters to you?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bring your information" }),
  ).toBeVisible();
}
async function generate(
  page: Page,
  scenario: "restaurant" | "consulting" = "restaurant",
) {
  await start(page, scenario);
  await page
    .getByRole("button", { name: `Load ${scenario} sample data` })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm all selected fields" })
    .click();
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name:
        scenario === "restaurant"
          ? "Northstar Kitchen"
          : "Northstar Consulting",
    }),
  ).toBeVisible();
  await expect(page.locator(".kpi-card")).toHaveCount(4);
}
async function checkOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("restaurant sample: evidence, warnings, manual mapping, refresh, edit, reopen and delete", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  await page
    .getByRole("button", { name: "Load restaurant sample data" })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Confirm fields and generate",
      exact: true,
    }),
  ).toBeVisible();
  const revenueField = page.getByLabel(
    "Source field for Monthly revenue / revenue",
  );
  await revenueField.selectOption("sample-restaurant::food_cost");
  await revenueField.selectOption("sample-restaurant::revenue");
  await page
    .getByRole("button", { name: "Confirm all selected fields" })
    .click();
  const confirmedMappings = page
    .locator(".mapping-row small")
    .filter({ hasText: /\bconfirmed$/ });
  const confirmed = await confirmedMappings.count();
  expect(confirmed).toBeGreaterThan(0);
  await expect(
    page.getByRole("button", { name: "Confirm all selected fields" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(confirmedMappings).toHaveCount(confirmed);
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Kitchen", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".kpi-card").first()).toContainText("€132.6K");
  const summary = page.getByRole("region", { name: "AI summary" });
  await expect(summary).toContainText("Monthly revenue was €132.6K, up €4.2K");
  await expect(summary).toContainText("Food cost is on watch");
  await summary.getByRole("button", { name: "Review Food cost" }).click();
  await expect(page.getByRole("dialog", { name: "Food cost" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "View evidence for Monthly revenue" })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "restaurant_fictional_2026.csv",
  );
  await expect(page.getByRole("dialog")).toContainText("2026-11-01");
  await expect(page.getByRole("dialog")).toContainText("revenue: 132,600");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "View evidence for Monthly revenue" }),
  ).toBeFocused();
  await page.locator(".warning-row").first().click();
  await expect(page.getByRole("dialog")).toContainText("Rule:");
  await page
    .getByRole("button", { name: "Review source", exact: false })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("Original fields");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Northstar Kitchen", exact: true }),
  ).toBeVisible();
  await page.locator(".dashboard-mobile-actions summary").click();
  await page
    .getByRole("button", { name: "Edit dashboard", exact: true })
    .click();
  await page
    .getByLabel("Company or project", { exact: true })
    .fill("Anna’s Kitchen");
  for (let i = 0; i < 3; i++)
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(confirmedMappings).toHaveCount(confirmed);
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Anna’s Kitchen", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Open dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Anna’s Kitchen", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete Anna’s Kitchen", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "See where your business stands." }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("consulting journey and source deletion invalidate dependent results", async ({
  page,
}) => {
  await generate(page, "consulting");
  await expect(page.locator(".kpi-card")).toContainText([
    "Project revenue",
    "Project completion",
    "Team utilization",
    "Client satisfaction",
  ]);
  await page.getByRole("link", { name: "Sources", exact: true }).click();
  await page
    .getByRole("button", { name: "Inspect source", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "consulting_fictional_2026.csv",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Delete consulting_fictional_2026.csv" })
    .click();
  await page
    .getByRole("button", { name: "Delete source", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No sources yet" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Set up a dashboard" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Open dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Add a data source" }),
  ).toBeVisible();
  await page.locator(".pending-kpis summary").click();
  await expect(page.locator(".kpi-card").first()).toContainText("Unavailable");
  await page.getByRole("link", { name: /Alerts/ }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("4 KPIs need a source");
  await page.getByRole("button", { name: "Add data source" }).click();
  await expect(
    page.getByRole("heading", { name: "Bring your information" }),
  ).toBeVisible();
});

test("sample shortcut, combined filters, empty results, and reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const launch = page.getByRole("main", { name: "dAIshi launch" });
  await expect(
    launch.getByRole("heading", { name: "dAIshi", exact: true }),
  ).toBeVisible();
  await expect(launch.locator(".launch-mark")).toHaveCSS(
    "animation-name",
    "launch-mark-in",
  );
  await expect(
    page.getByRole("heading", { name: "See where your business stands." }),
  ).toBeVisible();
  await expect(launch).toHaveCount(0);
  await page.getByRole("button", { name: "Start guide", exact: true }).click();
  const guide = page.getByRole("dialog");
  const progress = guide.getByRole("list", { name: "Guide steps" });
  const nextGuideStep = guide.getByRole("button", {
    name: "Continue",
    exact: true,
  });
  const preview = guide.getByRole("region", { name: "Practice dashboard" });
  await expect(
    guide.getByRole("heading", { name: "Choose a business" }),
  ).toBeVisible();
  await guide.getByRole("radio", { name: /Consulting/ }).check();
  await expect(preview).toContainText("€109K");
  await nextGuideStep.click();
  await guide.getByRole("checkbox", { name: "Project completion" }).check();
  await expect(preview).toContainText("66.7%");
  await nextGuideStep.click();
  await guide.getByLabel("Revenue column").selectOption("completed_projects");
  await nextGuideStep.click();
  await expect(guide.getByRole("alert")).toContainText("holds total revenue");
  await guide.getByLabel("Revenue column").selectOption("revenue");
  await nextGuideStep.click();
  const practiceMonth = guide.getByRole("combobox", {
    name: "Reporting month",
    exact: true,
  });
  await expect(practiceMonth).toHaveValue("2026-11-01");
  await practiceMonth.selectOption({ label: "August 2026" });
  await expect(preview).toContainText("€86K");
  const practiceProject = guide.getByRole("combobox", {
    name: "Project",
    exact: true,
  });
  await practiceProject.selectOption("Atlas");
  await expect(preview).toContainText("€37K");
  await page.reload();
  await expect(practiceMonth).toHaveValue("2026-08-01");
  await expect(practiceProject).toHaveValue("Atlas");
  await guide.getByRole("button", { name: "Pause guide", exact: true }).click();
  await page.getByRole("button", { name: "Resume guide", exact: true }).click();
  await expect(practiceProject).toHaveValue("Atlas");
  await nextGuideStep.click();
  await guide
    .getByRole("button", { name: "View project revenue evidence" })
    .click();
  await expect(
    guide.getByRole("region", { name: "KPI evidence" }),
  ).toContainText("consulting_fictional_2026.csv");
  await expect(progress).toBeInViewport({ ratio: 1 });
  await nextGuideStep.click();
  await guide.getByRole("radio", { name: "Change the target" }).check();
  await nextGuideStep.click();
  await expect(guide.getByRole("alert")).toContainText(
    "calculation and source",
  );
  await guide.getByRole("radio", { name: "Open its evidence" }).check();
  await nextGuideStep.click();
  await expect(
    guide.getByRole("button", { name: "Open practice dashboard" }),
  ).toBeInViewport({ ratio: 1 });
  await guide.getByRole("button", { name: "Done", exact: true }).click();
  await expect(guide).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Create custom dashboard" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  const revenue = page
    .locator(".kpi-card")
    .filter({ hasText: "Project revenue" });
  await expect(revenue).toContainText("€109K");
  const summary = page.getByRole("region", { name: "AI summary" });
  await expect(summary).toContainText("Project revenue was €109K");

  const filters = page.getByRole("button", {
    name: "Dates and filters",
    exact: true,
  });
  const apply = page.getByRole("button", {
    name: "Apply to dashboard",
    exact: true,
  });
  await filters.click();
  const reportingMonth = page.getByRole("combobox", {
    name: "Reporting month",
    exact: true,
  });
  await reportingMonth.selectOption({ label: "August 2026" });
  await apply.click();
  await expect(revenue).toContainText("€86K");
  await filters.click();
  await reportingMonth.selectOption({ label: "November 2026" });
  await page.getByRole("checkbox", { name: "Atlas", exact: true }).check();
  await page.getByRole("checkbox", { name: "Willow", exact: true }).check();
  await apply.click();
  await expect(revenue).toContainText("€75.5K");
  await expect(summary).toContainText("Project revenue was €75.5K");
  await expect(filters).toBeFocused();

  await filters.click();
  await page.getByLabel("Filter by field").selectOption("project_status");
  await page.getByRole("checkbox", { name: "Completed", exact: true }).check();
  await apply.click();
  await expect(revenue).toContainText("€49K");
  await expect(
    page.getByRole("button", { name: "Remove Project status: Completed" }),
  ).toBeVisible();
  await expect(
    page.getByText("Saved on this browser.", { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(revenue).toContainText("€49K");

  await page.getByRole("button", { name: "Remove Project: Atlas" }).click();
  await expect(
    page.getByRole("heading", { name: "No records for this view" }),
  ).toBeVisible();
  await page.locator(".pending-kpis summary").click();
  await expect(revenue).toContainText("Unavailable");
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(revenue).toContainText("€109K");
  await expect(
    page.getByRole("button", { name: "Reset view", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.getByText("Welcome back", { exact: true })).toBeVisible();
  const reopenGuide = page.getByRole("button", {
    name: "Quick guide",
    exact: true,
  });
  await reopenGuide.click();
  await expect(
    guide.getByRole("heading", { name: "Choose a business" }),
  ).toBeVisible();
  await guide
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(reopenGuide).toBeFocused();
  await page.reload();
  await expect(page.getByRole("main", { name: "dAIshi launch" })).toHaveCount(
    0,
  );
  await expect(reopenGuide).toBeVisible();
});

test("dashboard progress can be canceled without saving or losing filter selections", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const sample = page.getByRole("button", {
    name: "Consulting sample",
    exact: true,
  });
  await expect(sample).toBeVisible();
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);

  const generation = page.getByRole("dialog", {
    name: "Generating sample dashboard",
  });
  const generationStatus = generation.getByRole("status");
  await sample.click();
  await expect(generationStatus).toContainText("Preparing dashboard");
  await page.clock.runFor(350);
  await expect(generationStatus).toContainText("Analyzing data");
  await generation.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.clock.runFor(1300);
  await expect(generation).toHaveCount(0);
  await expect(sample).toBeFocused();
  await expect(page).not.toHaveURL(/dashboards\//);

  await sample.click();
  await page.clock.runFor(800);
  await expect(generationStatus).toContainText("Opening dashboard");
  await page.clock.runFor(500);
  await expect(
    page.getByRole("heading", { name: "Northstar Consulting", level: 1 }),
  ).toBeVisible();

  const revenue = page
    .locator(".kpi-card")
    .filter({ hasText: "Project revenue" });
  const filters = page.getByRole("button", {
    name: "Dates and filters",
    exact: true,
  });
  await filters.click();
  const atlas = page.getByRole("checkbox", { name: "Atlas", exact: true });
  const apply = page.getByRole("button", {
    name: "Apply to dashboard",
    exact: true,
  });
  const analysis = page.getByRole("dialog", { name: "Analyzing dashboard" });
  await atlas.check();
  await apply.click();
  await page.clock.runFor(250);
  await expect(analysis.getByRole("status")).toContainText(
    "Recalculating KPIs",
  );
  await expect(revenue).toContainText("€109K");
  await page.keyboard.press("Escape");
  await page.clock.runFor(1000);
  await expect(analysis).toHaveCount(0);
  await expect(atlas).toBeChecked();
  await expect(apply).toBeFocused();

  await apply.click();
  await page.clock.runFor(1000);
  await expect(analysis).toHaveCount(0);
  await expect(revenue).toContainText("€49K");
  await page.clock.runFor(50);
  await expect(filters).toBeFocused();
});

test("building a custom dashboard can return to confirmed mapping", async ({
  page,
}) => {
  await start(page);
  await page
    .getByRole("button", { name: "Load restaurant sample data" })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const confirm = page.getByRole("button", {
    name: "Confirm all selected fields",
  });
  await confirm.click();

  const generate = page.getByRole("button", {
    name: "Generate dashboard",
    exact: true,
  });
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await generate.click();
  const building = page.getByRole("dialog", {
    name: "Building your dashboard",
  });
  await expect(building.getByRole("status")).toContainText(
    "Preparing dashboard",
  );
  await building.getByRole("button", { name: "Back to mapping" }).click();
  await page.clock.runFor(1300);
  await expect(building).toHaveCount(0);
  await expect(generate).toBeEnabled();

  await page.clock.resume();
  await generate.click();
  await expect(
    page.getByRole("heading", { name: "Northstar Kitchen", level: 1 }),
  ).toBeVisible();
});

test("local CSV and XLSX uploads calculate real values and reject invalid files", async ({
  page,
}) => {
  await start(page);
  const input = page.getByLabel("Choose CSV or XLSX files");
  await input.setInputFiles({
    name: "broken.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from("not a workbook"),
  });
  await expect(page.getByRole("alert")).toContainText("not a readable XLSX");
  await input.setInputFiles({
    name: "old.xls",
    mimeType: "application/vnd.ms-excel",
    buffer: Buffer.from("fake"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "Unsupported file format",
  );
  await input.setInputFiles({
    name: "empty.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(""),
  });
  await expect(page.getByRole("alert")).toContainText("empty");
  await input.setInputFiles({
    name: "too-big.csv",
    mimeType: "text/csv",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 65),
  });
  await expect(page.getByRole("alert")).toContainText("larger than 2 MB");
  await input.setInputFiles(path.resolve("tests/fixtures/restaurant.xlsx"));
  await expect(page.getByRole("dialog")).toContainText("2 rows · 6 fields");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm all selected fields" })
    .click();
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Kitchen", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".kpi-card").first()).toContainText("€1.2K");
  await expect(page.getByRole("region", { name: "AI summary" })).toContainText(
    "Local uploads",
  );
  // A separate CSV journey verifies the second parser and zero-denominator state.
  await page
    .getByRole("button", { name: "Create dashboard", exact: true })
    .click();
  await page.getByRole("button", { name: /^Restaurant\b/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Choose CSV or XLSX files").setInputFiles({
    name: "zero.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "date,revenue,food_cost,customers,repeat_customers,employee_satisfaction\n2026-10-01,0,0,0,0,8",
    ),
  });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm all selected fields" })
    .click();
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Kitchen", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".kpi-card").filter({ hasText: "Food cost" }),
  ).toContainText("Unavailable");
});

test("phone widths, both themes, modal keyboard and automated accessibility", async ({
  page,
}) => {
  await generate(page);
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await checkOverflow(page);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(
      page.getByRole("link", { name: "Settings", exact: true }),
    ).toBeInViewport();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ["light", "dark"]) {
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Theme", exact: true })
      .selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const settings = await new AxeBuilder({ page }).analyze();
    expect(settings.violations).toEqual([]);
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await page.getByRole("button", { name: "Open dashboard" }).click();
    // Allow the chart's initial line drawing to complete before visual review.
    await page.waitForTimeout(1600);
    await page.screenshot({
      path: `test-results/dashboard-${theme}.png`,
      fullPage: true,
    });
    const dashboard = await new AxeBuilder({ page }).analyze();
    expect(dashboard.violations).toEqual([]);
    await page
      .getByRole("button", { name: "View evidence for Monthly revenue" })
      .click();
    await page.screenshot({
      path: `test-results/dashboard-evidence-${theme}.png`,
    });
    for (const key of [
      "Shift+Tab",
      ...Array(15).fill("Tab"),
      ...Array(15).fill("Shift+Tab"),
    ]) {
      await page.keyboard.press(key);
      expect(
        await page.evaluate(() => !!document.activeElement?.closest("dialog")),
      ).toBe(true);
    }
    await checkOverflow(page);
    const evidence = await new AxeBuilder({ page }).analyze();
    expect(evidence.violations).toEqual([]);
    await page.keyboard.press("Escape");
  }
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("damaged saved state has explicit recovery and workspace deletion", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("daishi.workspace.v1", "{broken"),
  );
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("could not be read");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Clear local workspace", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete all local data", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Create custom dashboard" }),
  ).toBeVisible();
});

test("create a blank dashboard and calculate a custom KPI from an uploaded column", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Create custom dashboard", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /^Custom\b/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel("Company or project")).toHaveValue("");
  await page.getByLabel("Company or project").fill("Fulfilment");
  await page
    .getByLabel("Decision or goal")
    .fill("Review orders handled per day");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await expect(
    page.getByRole("status").filter({ hasText: "0 selected" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add custom KPI", exact: true })
    .click();
  await page
    .getByLabel("Custom KPI name", { exact: true })
    .fill("Orders handled");
  await page
    .getByLabel("Definition", { exact: true })
    .fill("Average orders dispatched per day.");
  await page
    .getByRole("combobox", { name: "Calculation", exact: true })
    .selectOption("mean");
  await page
    .getByRole("button", { name: "Add definition", exact: true })
    .click();
  await next.click();
  await page.getByLabel("Choose CSV or XLSX files").setInputFiles({
    name: "fulfilment.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "date,orders,department\n2026-09-02,10,Online\n2026-10-02,30,Online\n2026-10-03,42,Stores",
    ),
  });
  await expect(page.getByText("fulfilment.csv", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("fulfilment.csv");
  await next.click();
  await page
    .getByRole("combobox", {
      name: "Source field for Orders handled / value",
      exact: true,
    })
    .selectOption({ label: "fulfilment.csv → orders" });
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Fulfilment", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".kpi-card").filter({ hasText: "Orders handled" }),
  ).toContainText("36");
  await page
    .getByRole("button", { name: "View evidence for Orders handled" })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Arithmetic mean of value",
  );
});

test("warning follow-up and export use the selected view and the contextual guide preserves filters", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Dates and filters", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Dates and filters" });
  await editor.getByRole("checkbox", { name: "Atlas", exact: true }).check();
  await editor
    .getByRole("button", { name: "Practice dates and filters" })
    .click();
  const filterHelp = page.getByRole("dialog", {
    name: "Change the reporting view",
  });
  await filterHelp
    .getByRole("combobox", { name: "Reporting month" })
    .selectOption({ label: "August 2026" });
  await filterHelp.getByRole("button", { name: "Finish exercise" }).click();
  await expect(
    editor.getByRole("checkbox", { name: "Atlas", exact: true }),
  ).toBeChecked();
  await editor.getByRole("button", { name: "Apply to dashboard" }).click();

  const revenueWarning = page.getByRole("button", {
    name: /Project revenue needs attention/,
  });
  await revenueWarning.click();
  const warning = page.getByRole("dialog", {
    name: "Project revenue needs attention",
    exact: true,
  });
  await warning.getByRole("checkbox", { name: "Mark as reviewed" }).check();
  await warning
    .getByRole("textbox", { name: "What will you check next?" })
    .fill("Reconcile Atlas invoices with the delivery log.");
  await warning.getByRole("button", { name: "Save follow-up" }).click();
  await expect(
    page.getByText("Follow-up saved.", { exact: true }),
  ).toBeVisible();
  await expect(revenueWarning).toContainText("Reviewed");
  await page.reload();
  await expect(revenueWarning).toContainText("Reviewed");

  await page.locator(".dashboard-mobile-actions summary").click();
  await page
    .getByRole("button", { name: "Export review", exact: true })
    .click();
  const report = page.getByRole("dialog", { name: "Export review" });
  await expect(report).toContainText("Project: Atlas");
  await expect(report).toContainText(
    "Reconcile Atlas invoices with the delivery log.",
  );
  await expect(report).toContainText("consulting_fictional_2026.csv");
  await expect(report).toContainText("€49,000");
  await report.getByRole("button", { name: "Close", exact: true }).click();

  await page
    .getByRole("button", { name: "View evidence for Project revenue" })
    .click();
  const evidence = page.getByRole("dialog", {
    name: "Project revenue",
    exact: true,
  });
  await evidence
    .getByRole("button", { name: "Practice reading evidence" })
    .click();
  const evidenceHelp = page.getByRole("dialog", { name: "Trace a result" });
  await evidenceHelp
    .getByRole("button", { name: "View project revenue evidence" })
    .click();
  await evidenceHelp.getByRole("button", { name: "Finish exercise" }).click();
  await expect(evidence).toBeVisible();
  await evidence.getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("link", { name: /Alerts/ }).click();
  const alert = page
    .getByRole("article")
    .filter({ hasText: "Project revenue needs attention" });
  await expect(alert).toContainText("Reviewed");
  await alert.getByRole("button", { name: "Review warning" }).click();
  await expect(
    warning.getByRole("textbox", { name: "What will you check next?" }),
  ).toHaveValue("Reconcile Atlas invoices with the delivery log.");
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`exact period comparison and export at ${viewport.width}px`, async ({
    page,
  }) => {
    const mobile = viewport.width < 768;
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await page
      .getByRole("button", { name: "Consulting sample", exact: true })
      .click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    const more = page.locator(".dashboard-mobile-actions summary");
    const exportReview = page.getByRole("button", {
      name: "Export review",
      exact: true,
    });
    if (mobile) {
      await expect(more).toBeVisible();
      await expect(exportReview).toHaveCount(0);
      await more.focus();
      await page.keyboard.press("Enter");
      await expect(exportReview).toBeVisible();
      await exportReview.focus();
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
      await expect(exportReview).toHaveCount(0);
      expect(
        (await page.locator(".kpi-card .kpi-value").first().boundingBox())!.y,
      ).toBeLessThan(viewport.height);
    } else {
      await expect(more).toBeHidden();
      await expect(exportReview).toBeVisible();
    }

    await page
      .getByRole("button", { name: "Compare periods", exact: true })
      .click();
    const comparison = page.getByRole("region", {
      name: "Project revenue period comparison",
    });
    await comparison.getByRole("button", { name: "Edit periods" }).click();
    const editor = page.getByRole("dialog", { name: "Dates and filters" });
    await expect(
      editor
        .getByRole("combobox", { name: "Comparison month" })
        .locator('option[value="2026-11-01"]:disabled'),
    ).toHaveCount(1);
    await editor
      .getByRole("combobox", { name: "Comparison month" })
      .selectOption({ label: "August 2026" });
    await editor
      .getByRole("button", { name: "Custom reporting and comparison dates" })
      .click();
    await editor.getByLabel("Comparison end").fill("2026-11-02");
    const apply = editor.getByRole("button", { name: "Apply to dashboard" });
    await apply.click();
    await expect(editor.getByText(/periods overlap/)).toBeVisible();
    await expect(editor.getByLabel("Comparison end")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await editor.getByLabel("Comparison end").fill("2026-08-31");
    await apply.click();
    await expect(
      page.getByRole("status").filter({ hasText: /KPIs? updated/ }),
    ).toBeAttached();
    await expect(page.locator(".kpi-update-flash").first()).toHaveCSS(
      "animation-name",
      "kpi-update",
    );
    await expect(comparison).toContainText("€109K");
    await expect(comparison).toContainText("€86K");
    await expect(comparison).toContainText("+€23,000.00 (+26.7%)");
    await expect(page.locator(".recharts-reference-dot")).toHaveCount(2);
    await page
      .getByRole("combobox", { name: "Chart style" })
      .selectOption("bar");
    await expect(
      page.locator('.recharts-bar-rectangle path[fill="var(--accent)"]'),
    ).toHaveCount(1);
    await expect(
      page.locator('.recharts-bar-rectangle path[fill="var(--ink)"]'),
    ).toHaveCount(1);
    for (const [label, month] of [
      ["Reporting evidence", "Nov"],
      ["Comparison evidence", "Aug"],
    ]) {
      const link = comparison.getByRole("button", { name: label });
      await link.click();
      const evidence = page.getByRole("dialog", {
        name: `Project revenue · ${label}`,
      });
      await expect(evidence).toContainText(month);
      await expect(evidence).toContainText("consulting_fictional_2026.csv");
      await expect(evidence).toContainText("→ date");
      await expect(
        evidence.getByRole("button", { name: "Review source", exact: true }),
      ).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(link).toBeFocused();
    }
    await comparison.getByRole("button", { name: "Edit periods" }).click();
    await editor.getByRole("checkbox", { name: "Atlas", exact: true }).check();
    await apply.click();
    await expect(comparison).toContainText("Project: Atlas");
    await expect(comparison).toContainText("€49K");
    await expect(comparison).toContainText("€37K");
    await checkOverflow(page);
    if (mobile) await more.click();
    await exportReview.click();
    const review = page.getByRole("dialog", { name: "Export review" });
    await expect(review).toContainText("2026-08-01 – 2026-08-31");
    await expect(
      review.getByRole("row", { name: /Project revenue/ }),
    ).toContainText("+€12,000");
    await review.getByRole("button", { name: "Close", exact: true }).click();
    await expect(exportReview).toBeFocused();
  });
}

test("sounds are opt-in and only play for preview and successful actions", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const createOscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      document.documentElement.dataset.tones = String(
        Number(document.documentElement.dataset.tones || 0) + 1,
      );
      return createOscillator.call(this);
    };
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("main", { name: "dAIshi launch" })).toHaveCount(
    0,
  );
  const root = page.locator("html");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const sounds = page.getByRole("checkbox", { name: "Interface sounds" });
  await expect(sounds).not.toBeChecked();
  await page.getByRole("button", { name: "Preview sound" }).click();
  await expect(root).toHaveAttribute("data-tones", "2");
  await expect(sounds).not.toBeChecked();
  await sounds.check();
  await page.reload();
  await expect(sounds).toBeChecked();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  await expect(root).not.toHaveAttribute("data-tones", /.+/);
  await page.locator(".warning-row").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Mark as reviewed" }).check();
  await dialog.getByRole("button", { name: "Save follow-up" }).click();
  await expect(
    page.getByText("Follow-up saved.", { exact: true }),
  ).toBeVisible();
  await expect(root).toHaveAttribute("data-tones", "2");
  await start(page);
  const input = page.getByLabel("Choose CSV or XLSX files");
  await input.setInputFiles({
    name: "broken.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(root).not.toHaveAttribute("data-tones", /.+/);
  await input.setInputFiles({
    name: "revenue.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,revenue\n2026-11-01,100"),
  });
  await expect(
    page.getByText("1 source added.", { exact: true }),
  ).toBeVisible();
  await expect(root).toHaveAttribute("data-tones", "2");
});

test("first-use actions and inline search recovery stay within the phone viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const preview = page.getByRole("region", {
    name: "Restaurant sample preview",
  });
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect(preview).toContainText("€132.6K");
  await expect(
    preview
      .getByRole("list", { name: "Monthly revenue by month" })
      .getByRole("listitem"),
  ).toHaveCount(7);
  for (const name of [
    "Create custom dashboard",
    "Restaurant sample",
    "Consulting sample",
  ]) {
    const action = page.getByRole("button", { name, exact: true });
    await expect(action).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole("link", { name: "Sources", exact: true }).click();
  await page.getByRole("button", { name: "Set up a dashboard" }).click();
  await page.getByRole("button", { name: /^Restaurant\b/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Find a KPI" });
  await search.fill("unknown metric");
  await expect(page.getByText("No KPIs match “unknown metric”.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await checkOverflow(page);
});

test("storage quota errors remain visible and do not prevent in-memory work", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "daishi.workspace.v1")
        throw new DOMException("Test quota", "QuotaExceededError");
      return set.call(this, key, value);
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Create custom dashboard" }).click();
  await page.getByRole("button", { name: /^Restaurant\b/ }).click();
  await page
    .getByLabel("Company or project", { exact: true })
    .fill("In-memory kitchen");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Load restaurant sample data" })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm all selected fields" })
    .click();
  await page
    .getByRole("button", { name: "Generate dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "In-memory kitchen", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".notice").filter({ hasText: "Changes are only in memory" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("daishi.workspace.v1")),
  ).toBeNull();
});

test("manual dates set the first reporting month and replaced columns are suggested again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  const file = (name: string, csv: string) => ({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page
    .getByLabel("Choose CSV or XLSX files")
    .setInputFiles(
      file("ledger.csv", "ledger_day,sales\n2026-07,4000\n2026-08,5000"),
    );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("combobox", {
      name: "Source field for Monthly revenue / date",
      exact: true,
    })
    .selectOption({ label: "ledger.csv → ledger_day" });
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  const revenue = page
    .locator(".kpi-card")
    .filter({ hasText: "Monthly revenue" });
  await expect(revenue).toContainText("€5K");
  await expect(page.getByRole("region", { name: "AI summary" })).toContainText(
    "Aug 2026",
  );

  await page.getByRole("link", { name: "Sources", exact: true }).click();
  await page
    .getByLabel("Replace with CSV or XLSX")
    .setInputFiles(
      file(
        "revised.csv",
        "reporting_period,turnover\n2026-07,6000\n2026-08,7000",
      ),
    );
  await expect(
    page.getByText("Source replaced.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Alerts/ }).click();
  await page
    .getByRole("button", { name: "Review mappings", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", {
      name: "Source field for Monthly revenue / revenue",
      exact: true,
    }),
  ).toHaveValue(/::turnover$/);
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  await expect(revenue).toContainText("€7K");
});

test("template downloads and worksheet choices feed the existing dashboard workflow", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await page
    .getByText("CSV template and column names", { exact: true })
    .click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV template" }).click();
  expect((await downloaded).suggestedFilename()).toBe(
    "daishi-kpi-template.csv",
  );
  await page
    .getByLabel("Choose CSV or XLSX files")
    .setInputFiles(path.resolve("src/infrastructure/fixtures/two-sheets.xlsx"));
  await page
    .getByRole("combobox", { name: "Worksheet to import" })
    .selectOption("Second");
  await page.getByRole("button", { name: "Add worksheet" }).click();
  await expect(
    page.getByText("Saved worksheet: Second.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  const revenue = page
    .locator(".kpi-card")
    .filter({ hasText: "Monthly revenue" });
  await expect(revenue).toContainText("€20");
  await revenue
    .getByRole("button", { name: "View evidence for Monthly revenue" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Second");

  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Sources", exact: true }).click();
  const replacement = page.getByLabel("Replace with CSV or XLSX");
  const workbook = path.resolve("src/infrastructure/fixtures/two-sheets.xlsx");
  await replacement.setInputFiles(workbook);
  const picker = page.getByRole("dialog", {
    name: "Choose a replacement worksheet",
  });
  const sheet = picker.getByRole("combobox", { name: "Replacement worksheet" });
  await expect(sheet).toHaveValue("Second");
  await sheet.selectOption("First");
  await picker.getByRole("button", { name: "Cancel", exact: true }).click();
  await replacement.setInputFiles(workbook);
  await expect(sheet).toHaveValue("Second");
  await sheet.selectOption("First");
  await picker
    .getByRole("button", { name: "Replace with selected sheet" })
    .click();
  await page.getByRole("link", { name: /Alerts/ }).click();
  await page
    .getByRole("button", { name: "Review mappings", exact: true })
    .click();
  await expect(
    page.getByText("No source records fall in the current reporting period.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use latest source month", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  await expect(revenue).toContainText("€10");
});

test("a downloaded backup restores a dashboard and rejects the wrong file", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Consulting", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download backup", exact: true })
    .click();
  const backupPath = await (await downloaded).path();
  const restore = page.getByLabel("Restore backup", { exact: true });
  await restore.setInputFiles({
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "not a supported dAIshi workspace backup",
  );
  await page
    .getByRole("button", { name: "Clear local workspace", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete all local data", exact: true })
    .click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await restore.setInputFiles({
    name: "daishi-backup.json",
    mimeType: "application/json",
    buffer: await (await import("node:fs/promises")).readFile(backupPath),
  });
  const confirmation = page.getByRole("dialog", {
    name: "Restore this workspace?",
  });
  await expect(confirmation).toContainText("contains 1 dashboard");
  await confirmation
    .getByRole("button", { name: "Replace local workspace" })
    .click();
  await expect(
    page.getByText("Workspace restored and saved on this browser.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Open dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Consulting", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".kpi-card").first()).toContainText("€109K");
});

test("discarding edits preserves the saved dashboard and releases the nested dialog lock", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  await page.locator(".dashboard-mobile-actions summary").click();
  await page
    .getByRole("button", { name: "Edit dashboard", exact: true })
    .click();
  const setup = page.getByRole("dialog", { name: "Start with a decision" });
  await setup
    .getByLabel("Company or project", { exact: true })
    .fill("Abandoned changes");
  await setup
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  const confirmation = page.getByRole("dialog", {
    name: "Discard these changes?",
  });
  await confirmation
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Northstar Consulting", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.body.style.overflow))
    .toBe("");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Create custom dashboard", exact: true }),
  ).toBeVisible();
});

test("revenue growth has a history chart and the freshness threshold applies when submitted", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Find a KPI" })
    .fill("Revenue growth");
  await page.getByRole("checkbox", { name: /^Revenue growth/ }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Load restaurant sample data", exact: true })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm fields and generate", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Trend metric", exact: true })
    .selectOption({ label: "Revenue growth" });
  await expect(
    page.getByRole("img", { name: /Revenue growth monthly trend/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(
    page
      .getByRole("table", { name: "Revenue growth monthly values" })
      .getByRole("cell", { name: "3.3%", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const threshold = page.getByRole("spinbutton", {
    name: "Outdated-source threshold (days)",
    exact: true,
  });
  await threshold.fill("0");
  await page
    .getByRole("button", { name: "Apply threshold", exact: true })
    .click();
  await expect(
    page.getByText("Enter a whole number from 1 to 3,650 days.", {
      exact: true,
    }),
  ).toBeVisible();
  await threshold.fill("20");
  await page
    .getByRole("button", { name: "Apply threshold", exact: true })
    .click();
  await expect(
    page.getByText("Source alerts updated using a 20-day threshold.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Sources", exact: true }).click();
  await page
    .getByRole("button", { name: "Inspect source", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Outdated · 20-day threshold",
  );
});

test("the saved dashboard library finds a view and recovers from an empty search", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Restaurant sample", exact: true })
    .click();
  for (const sample of ["Consulting", "Restaurant"]) {
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await page.locator(".saved-samples summary").click();
    await page
      .getByRole("button", { name: `${sample} sample`, exact: true })
      .click();
  }
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.locator(".saved-card--featured")).toContainText(
    "Monthly revenue",
  );
  const search = page.getByRole("searchbox", {
    name: "Find a dashboard",
    exact: true,
  });
  await search.fill("consulting");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Northstar Consulting");
  await search.fill("missing");
  await expect(
    page.getByRole("heading", { name: "No matching dashboards" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(search).toBeFocused();
  await expect(page.getByRole("article")).toHaveCount(3);
  await page
    .getByRole("combobox", { name: "Sort dashboards" })
    .selectOption("name");
  await expect(page.getByRole("article").first()).toContainText(
    "Northstar Consulting",
  );
});

test("records a scoped decision and keeps it available in the log and review export", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Consulting sample", exact: true })
    .click();
  const summary = page.getByRole("region", { name: "AI summary" });
  await expect(summary).toContainText(
    "Improve delivery while maintaining team capacity",
  );
  await expect(summary).toContainText("4 of 4 KPIs available");
  await page
    .getByRole("button", { name: "Dates and filters", exact: true })
    .click();
  await page.getByRole("checkbox", { name: "Atlas", exact: true }).check();
  await page
    .getByRole("button", { name: "Apply to dashboard", exact: true })
    .click();
  await expect(summary).toContainText("€49K");
  await summary
    .getByRole("button", { name: "Record decision", exact: true })
    .click();
  const record = page.getByRole("dialog", { name: "Record decision" });
  await record.getByRole("radio", { name: "Defer", exact: true }).check();
  await record
    .getByRole("combobox", { name: "Supporting KPI (optional)" })
    .selectOption({ label: "Project revenue" });
  const reason = record.getByRole("textbox", { name: "Rationale (required)" });
  const save = record.getByRole("button", {
    name: "Save decision",
    exact: true,
  });
  await save.click();
  await expect(record.getByRole("alert")).toContainText("Add a rationale");
  await expect(reason).toBeFocused();
  await expect(
    record.getByRole("radio", { name: "Defer", exact: true }),
  ).toBeChecked();
  await reason.fill("Check project costs before committing more capacity.");
  await save.click();
  await expect(
    page.getByText("Decision saved.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  await expect(summary).toContainText("€109K");
  await page.reload();
  const log = page.locator(".decision-log");
  await page
    .getByRole("button", { name: "View decision log · Deferred" })
    .click();
  await expect(log.locator("summary").first()).toBeFocused();
  await expect(log).toContainText("Deferred");
  await expect(log).toContainText(
    "Check project costs before committing more capacity.",
  );
  await expect(log).toContainText("Project: Atlas");
  await log.locator(".decision-evidence summary").click();
  await expect(log).toContainText("consulting_fictional_2026.csv");
  await page.locator(".dashboard-mobile-actions summary").click();
  await page
    .getByRole("button", { name: "Export review", exact: true })
    .click();
  const exportDecision = page.getByRole("region", {
    name: "Recorded decision",
  });
  await expect(exportDecision).toContainText("Deferred");
  await expect(exportDecision).toContainText("Project: Atlas");
  await expect(exportDecision).toContainText("consulting_fictional_2026.csv");
});

test("navigation sets the title and heading focus and recovers from missing pages", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const settings = page.getByRole("link", { name: "Settings", exact: true });
  await settings.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle("Settings · dAIshi");
  await expect(
    page.getByRole("heading", { name: "Settings", level: 1 }),
  ).toBeFocused();
  await expect(settings).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveTitle("Overview · dAIshi");
  await expect(
    page.getByRole("heading", { name: "See where your business stands." }),
  ).toBeFocused();
  await page.goForward();
  await expect(
    page.getByRole("heading", { name: "Settings", level: 1 }),
  ).toBeFocused();
  await page.goto("/#/unrecognized");
  await expect(page).toHaveTitle("Page not found · dAIshi");
  await expect(
    page.getByRole("heading", { name: "Page not found", level: 1 }),
  ).toBeFocused();
  await page.goto("/#/dashboards/unknown-id");
  await expect(
    page.getByRole("heading", { name: "Dashboard unavailable" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Go to Overview" }).click();
  await expect(
    page.getByRole("heading", { name: "See where your business stands." }),
  ).toBeVisible();
});

for (const viewport of [
  { width: 390, height: 664 },
  { width: 1440, height: 900 },
]) {
  test(`resolve, reopen, delete and undo an alert at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page
      .getByRole("button", { name: "Consulting sample", exact: true })
      .click();
    const warning = /Project completion needs attention/;
    const dashboardAlert = page
      .locator(".warning-row")
      .filter({ hasText: warning });
    await dashboardAlert.click();
    const detail = page.getByRole("dialog", { name: warning });
    await detail
      .getByRole("button", { name: "Resolve alert", exact: true })
      .click();
    await expect(
      detail.getByRole("button", { name: "Reopen alert" }),
    ).toBeVisible();
    await detail.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dashboardAlert).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "AI summary" }),
    ).toContainText("Project completion is outside target");

    await page.getByRole("link", { name: /Alerts/ }).click();
    await page.reload();
    await page.locator(".alert-archive summary").click();
    const card = page.getByRole("article").filter({ hasText: warning });
    await expect(card).toContainText("Resolved");
    await card
      .getByRole("button", { name: "Reopen alert", exact: true })
      .click();
    await expect(
      card.getByRole("button", { name: "Resolve alert", exact: true }),
    ).toBeVisible();
    await card
      .getByRole("button", { name: "Delete alert", exact: true })
      .click();
    await expect(card).toHaveCount(0);
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await expect(undo).toBeFocused();
    await undo.press("Enter");
    await expect(card).toBeVisible();
    await card
      .getByRole("button", { name: "Delete alert", exact: true })
      .click();
    await expect(
      page.getByText("Alert deleted.", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(card).toHaveCount(0);
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await page
      .getByRole("button", { name: "Open dashboard", exact: true })
      .click();
    await expect(
      page.locator(".kpi-card").filter({ hasText: "Project completion" }),
    ).toContainText("66.7%");
    await checkOverflow(page);
  });
}
