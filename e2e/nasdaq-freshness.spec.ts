import { expect, test } from "@playwright/test";

const base = {
  universe: "NASDAQ-100",
  asof: "2026-12-31",
  latestSession: "2026-12-31",
  expectedLatestSession: "2026-12-31",
  freshnessReason: null,
  fetchedAt: "2026-12-31T22:00:00Z",
  source: "alpaca_sip_adjusted_current_ndx_v1",
  storage: "postgresql",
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


async function connectWithResponse(page: import("@playwright/test").Page, data: unknown) {
  await page.route("**/api/scanner/nasdaq100**", route => route.fulfill({ json: data }));
  await page.goto("/");
  await page.getByLabel("NASDAQ access token").fill("test-only-token");
  await page.getByRole("button", { name: "Connect" }).click();
}

test("blocks the legacy Yahoo response", async ({ page }) => {
  const legacy = {
    ...base,
    source: "yahoo_daily_current_ndx_v1",
    storage: undefined,
    rows: [{ ticker: "YHOO", name: "Yahoo legacy row", z20: 4.2 }],
  };
  await connectWithResponse(page, legacy);
  await expect(page.getByTestId("nasdaq-response-error")).toContainText(
    "Only Alpaca PostgreSQL snapshots are accepted. Yahoo data is blocked."
  );
  await expect(page.getByText("YHOO")).toHaveCount(0);
  await expect(page.getByText("Source: yahoo_daily_current_ndx_v1")).toHaveCount(0);
});

test("rejects an Alpaca response without PostgreSQL storage metadata", async ({ page }) => {
  const unverified = { ...base, storage: undefined };
  await connectWithResponse(page, unverified);
  await expect(page.getByTestId("nasdaq-response-error")).toContainText(
    "Only Alpaca PostgreSQL snapshots are accepted."
  );
  await expect(page.getByText("Latest completed session: 2026-12-31")).toHaveCount(0);
});
