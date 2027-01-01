import { expect, test } from "@playwright/test";

const base = {
  universe: "NASDAQ-100",
  asof: "2026-12-31",
  latestSession: "2026-12-31",
  expectedLatestSession: "2026-12-31",
  freshnessReason: null,
  fetchedAt: "2026-12-31T22:00:00Z",
  source: "alpaca_sip_adjusted_current_ndx_v1",
  rosterSource: "https://example.com/roster",
  rosterObservedAt: "2026-12-31",
  dataStatus: "available",
  expectedCount: 101,
  collectedCount: 101,
  evaluatedCount: 101,
  errors: {},
  dates: [],
  rows: [],
  stats: { signals: 0, matured: 0, pendingOrUnavailable: 0, meanExcess5Pct: null, worstExcess5Pct: null, hitRatePct: null },
  matrix: [],
  selected: null,
  chart: [],
  warnings: [],
  historyStart: "2026-01-01",
  benchmark: "Test benchmark",
  costBpsOneWay: 10,
};

for (const scenario of [
  { name: "missing latest session", data: { ...base, asof: "2026-12-30", latestSession: "2026-12-30", dataStatus: "stale", freshnessReason: "missing_latest_session" }, alert: "The latest session 2026-12-31 is missing. Snapshot date: 2026-12-30." },
  { name: "current session", data: base, alert: null },
  { name: "holiday retains last completed session", data: { ...base, fetchedAt: "2027-01-01T18:00:00Z" }, alert: null },
  { name: "partial coverage", data: { ...base, dataStatus: "partial", collectedCount: 100, evaluatedCount: 100, errors: { TEST: "missing" } }, alert: "Only part of the universe could be evaluated." },
  { name: "no evaluable stocks", data: { ...base, dataStatus: "partial", evaluatedCount: 0 }, alert: "No stocks have calculable signals" },
]) {
  test(scenario.name, async ({ page }) => {
    await page.route("**/api/scanner/nasdaq100**", route => route.fulfill({ json: scenario.data }));
    await page.goto("/");
    await page.getByLabel("NASDAQ access token").fill("test-only-token");
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText("Latest completed session: 2026-12-31")).toBeVisible();
    await expect(page.getByText("Snapshot session: " + scenario.data.latestSession)).toBeVisible();
    if (scenario.alert) await expect(page.getByTestId("nasdaq-data-warning")).toContainText(scenario.alert);
    else await expect(page.getByTestId("nasdaq-data-warning")).toHaveCount(0);
  });
}
