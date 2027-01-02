"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type Row = {
  ticker: string;
  name: string;
  sector: string;
  price: number;
  z20: number;
  volumeRatio: number;
  adv20: number;
  changePct: number;
  aboveMa200: boolean | null;
  excess5NetPct: number | null;
};
type Stats = {
  signals: number;
  matured: number;
  pendingOrUnavailable: number;
  meanExcess5Pct: number | null;
  worstExcess5Pct: number | null;
  hitRatePct: number | null;
};
type Candle = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  dollarVolume: number;
};
type Data = {
  universe: string;
  asof: string;
  latestSession: string;
  expectedLatestSession?: string;
  freshnessReason?: string | null;
  fetchedAt: string;
  source: string;
  storage?: string | null;
  rosterSource: string;
  rosterObservedAt: string;
  dataStatus: string;
  expectedCount: number;
  collectedCount: number;
  evaluatedCount: number;
  errors: Record<string, string>;
  dates: string[];
  rows: Row[];
  stats: Stats;
  matrix: (Stats & { zBand: string; dollarBand: string })[];
  selected: string | null;
  chart: Candle[];
  warnings: string[];
  historyStart: string;
  benchmark: string;
  costBpsOneWay: number;
};
const pct = (v: number | null | undefined) =>
  v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
const usd = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    notation: "compact",
  }).format(v);
const zLabels = ["< 0", "0 ~ 1", "1 ~ 2", "2 ~ 3", "≥ 3"];
const dollarLabels = ["< $20M", "$20M~50M", "$50M~100M", "≥ $100M"];
const NASDAQ_SOURCE = "alpaca_sip_adjusted_current_ndx_v1";

function Candles({ bars }: { bars: Candle[] }) {
  if (!bars.length)
    return (
      <p className="text-sm text-muted-foreground p-6">
        Price history is unavailable for the selected stock.
      </p>
    );
  const lo = Math.min(...bars.map((b) => b.low)),
    hi = Math.max(...bars.map((b) => b.high));
  const span = hi - lo || 1;
  const y = (v: number) => 175 - ((v - lo) / span) * 155;
  const step = 590 / bars.length;
  return (
    <svg
      role="img"
      aria-label="Adjusted OHLC candlestick chart for the selected stock, last 60 sessions"
      viewBox="0 0 670 210"
      className="w-full"
    >
      {[lo, (lo + hi) / 2, hi].map((v, i) => (
        <g key={i}>
          <line x1="10" x2="610" y1={y(v)} y2={y(v)} stroke="#c8d2d9" />
          <text x="615" y={y(v) + 4} fill="#61717c" fontSize="10">
            ${v.toFixed(2)}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = 15 + i * step;
        const color = b.close >= b.open ? "#20a66a" : "#e66b68";
        return (
          <g key={b.date}>
            <title>
              {b.date} · O {b.open.toFixed(2)} H {b.high.toFixed(2)} L{" "}
              {b.low.toFixed(2)} C {b.close.toFixed(2)}
            </title>
            <line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} stroke={color} />
            <rect
              x={x - step * 0.3}
              y={Math.min(y(b.open), y(b.close))}
              width={step * 0.6}
              height={Math.max(1, Math.abs(y(b.close) - y(b.open)))}
              fill={color}
            />
          </g>
        );
      })}
      <text x="10" y="201" fill="#94a3b8" fontSize="10">
        {bars[0].date}
      </text>
      <text x="520" y="201" fill="#94a3b8" fontSize="10">
        {bars[bars.length - 1].date}
      </text>
    </svg>
  );
}

export default function NasdaqScanner() {
  const [minutes, setMinutes] = useState<15 | 60 | 1440>(1440);
  const [token, setToken] = useState("");
  const [inputToken, setInputToken] = useState("");
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [date, setDate] = useState(""),
    [z, setZ] = useState(0.6),
    [adv, setAdv] = useState(20),
    [cost, setCost] = useState(10),
    [ma, setMa] = useState(false),
    [selected, setSelected] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token || minutes !== 1440) { setLoading(false); setData(null); return; }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      apiClient
        .get<Data>("/scanner/nasdaq100", {
          params: {
            asof: date || undefined,
            z_min: z,
            adv_min: adv * 1e6,
            cost_bps: cost,
            above_ma: ma,
            ticker: selected || undefined,
          },
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        })
        .then((r) => {
          if (controller.signal.aborted) return;
          const response = r.data;
          if (
            response?.universe !== "NASDAQ-100" ||
            response?.source !== NASDAQ_SOURCE ||
            response?.storage !== "postgresql"
          ) {
            setData(null);
            setError(
              "Data-source validation failed. Only Alpaca PostgreSQL snapshots are accepted. Yahoo data is blocked."
            );
            return;
          }
          setData(response);
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(
              e.response?.status === 401
                ? "The NASDAQ scanner access token is invalid."
                : e.response?.data?.detail === "NASDAQ Alpaca source is not enabled"
                ? "NASDAQ Alpaca access is disabled in the backend configuration."
                : e.response?.status === 503
                ? "NASDAQ Alpaca data is unavailable. Check the PostgreSQL snapshot and collector status."
                : "The request failed. Check the date and filters, then try again.",
            );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [date, z, adv, cost, ma, selected, retry, token, minutes]);
  const shown = !loading && !error ? data : null;
  const bars = (shown?.chart || []).map((b) => ({
    ...b,
    date: b.date.slice(5),
    volumeM: b.volume / 1e6,
    dollarM: b.dollarVolume / 1e6,
  }));
  return (
    <div className="qs-page min-h-screen">
      <header className="qs-header px-4 md:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="qs-header-title flex min-w-0 items-center gap-5">
          <Link href="/scanner" aria-label="QuantScreen dashboard" className="shrink-0">
            <Image src="/QuantScreen-logo.svg" alt="QuantScreen" width={498} height={186} className="qs-logo" priority />
          </Link>
          <div className="qs-title-divider hidden sm:block" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">Today’s Strongest Stocks</h1>
            <p className="mt-1 text-sm text-slate-400">NASDAQ-100 · Volume-based discovery</p>
          </div>
        </div>
        <nav aria-label="Main navigation" className="qs-main-nav flex flex-wrap items-center gap-2 text-sm">
          <Link href="/scanner" aria-current="page" className="qs-nav-active">Dashboard</Link>
          <Link href="/research" className="qs-nav-link">Research</Link>
          <Link href="/themes" className="qs-nav-link">Themes &amp; Analysis</Link>
        </nav>
      </header>
      <main className="p-4 md:p-7 space-y-5">
        {!token ? (
          <form className="card-dark p-5 space-y-3" onSubmit={(e) => {
            e.preventDefault(); if (inputToken.trim()) { setToken(inputToken.trim()); setInputToken(""); }
          }}>
            <h2 className="font-semibold">NASDAQ access</h2>
            <p className="text-sm text-slate-400">Enter the NASDAQ access token configured on the server. It stays in this page’s memory only.</p>
            <input type="password" autoComplete="off" aria-label="NASDAQ access token" value={inputToken}
              onChange={(e) => setInputToken(e.target.value)} className="rounded border border-slate-600 bg-slate-900 p-2" required />
            <button className="qs-primary-action rounded px-4 py-2" type="submit">Connect</button>
          </form>
        ) : <button className="text-sm underline" onClick={() => {
          setToken(""); setData(null); setSelected(""); setError("");
        }}>Lock research view</button>}
        <p role="note" className="qs-research-note text-xs leading-relaxed">
          Research use only. This screen uses the current NASDAQ-100 roster and is not point-in-time. Returns are retrospective statistics. Average dollar volume is close × volume, not institutional or foreign investor flow.
        </p>
        <nav aria-label="Scan interval" className="qs-interval-nav flex w-fit max-w-full items-center gap-1 rounded-2xl p-1.5">
          {([15, 60, 1440] as const).map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)}
              className={`qs-interval-button ${minutes === m ? "qs-interval-active" : ""}`}>
              {m === 1440 ? "Daily" : m === 60 ? "1 hour" : "15 min"}
            </button>
          ))}
        </nav>
        {minutes !== 1440 ? (
          <section className="card-dark p-5" role="status">
            <h2 className="font-semibold">Intraday data unavailable</h2>
            <p className="mt-2 text-sm text-slate-400">
              Alpaca NASDAQ-100 15-minute and 1-hour collection is not connected yet. Daily data remains available after the access token is verified.
            </p>
          </section>
        ) : <>
        <section className="qs-kpi-grid" aria-label="Key scan metrics">
          {[
            ["Matching stocks", shown ? String(shown.rows.length) : "—"],
            ["Avg. Z-score", shown?.rows.length ? (shown.rows.reduce((sum, row) => sum + row.z20, 0) / shown.rows.length).toFixed(2) : "—"],
            ["Avg. dollar volume", shown?.rows.length ? usd(shown.rows.reduce((sum, row) => sum + row.adv20, 0) / shown.rows.length) : "—"],
            ["5-day excess return", pct(shown?.stats.meanExcess5Pct)],
          ].map(([label, value], index) => (
            <article className="qs-kpi" key={label}>
              <span aria-hidden="true">{["▥", "↗", "◉", "↗"][index]}</span>
              <div><p>{label}</p><strong className={index < 2 ? "dot-matrix" : ""}>{value}</strong></div>
            </article>
          ))}
        </section>
        <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)_minmax(300px,0.9fr)]">
          <aside className="space-y-5">
            <section className="card-dark p-5 space-y-6">
              <h2 className="font-semibold">Scan filters</h2>
              <label className="block text-sm">
                Volume Z-score{" "}
                <strong className="float-right text-teal-200">
                  {z.toFixed(1)} or more
                </strong>
                <input
                  aria-label="Minimum volume Z-score"
                  type="range"
                  min="-5"
                  max="5"
                  step=".1"
                  value={z}
                  onChange={(e) => setZ(Number(e.target.value))}
                  className="w-full mt-4 accent-teal-300"
                />
                <span className="block mt-2 text-xs text-slate-400">
                  Compared with the prior 20 sessions, excluding the current session.
                </span>
              </label>
              <label className="block text-sm">
                Avg. dollar volume (USD){" "}
                <strong className="float-right text-teal-200">
                  ${adv}M or more
                </strong>
                <input
                  aria-label="Minimum average dollar volume in millions"
                  type="range"
                  min="0"
                  max="500"
                  step="10"
                  value={adv}
                  onChange={(e) => setAdv(Number(e.target.value))}
                  className="w-full mt-4 accent-teal-300"
                />
                <span className="block mt-2 text-xs text-slate-400">
                  A liquidity measure, not investor net buying.
                </span>
              </label>
              <label className="block text-sm">
                As of
                <select
                  aria-label="As of"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelected("");
                  }}
                  className="mt-2 w-full rounded border border-slate-600 bg-[#17212c] p-2"
                >
                  <option value="">Latest completed session</option>
                  {data?.dates.map((d) => (
                    <option value={d} key={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={ma}
                  onChange={(e) => setMa(e.target.checked)}
                  className="accent-teal-300"
                />
                Price above 200-day moving average
              </label>
              <label className="block text-sm">
                One-way trading cost
                <select
                  aria-label="One-way trading cost"
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  className="ml-3 rounded border border-slate-600 bg-[#17212c] p-1"
                >
                  {[0, 10, 20, 50].map((v) => (
                    <option value={v} key={v}>
                      {v}bp
                    </option>
                  ))}
                </select>
                <span className="block text-xs text-slate-400 mt-2">
                  Strategy round trip {cost * 2} bps · benchmark 0 bps
                </span>
              </label>
              <button type="button" className="qs-primary-action w-full rounded-xl px-4 py-3 font-semibold"
                onClick={() => setRetry((x) => x + 1)} disabled={!token || loading}>
                {loading ? "Scanning…" : "Scan Stocks"}
              </button>
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">Data coverage</h2>
              <dl className="mt-3 text-xs space-y-3 text-slate-400">
                <div>Price date: {shown?.asof || "—"}</div>
                <div>
                  Collected:{" "}
                  {shown
                    ? `${shown.collectedCount} / ${shown.expectedCount} stocks`
                    : "—"}
                </div>
                <div>Evaluated: {shown?.evaluatedCount ?? "—"}</div>
                <div>Source: {shown?.source || "—"}</div>
                <div>Collected at: {shown?.fetchedAt || "—"}</div>
                <div>Latest completed session: {shown?.expectedLatestSession || "—"}</div>
                <div>Snapshot session: {shown?.latestSession || "—"}</div>
                <div>Roster checked: {shown?.rosterObservedAt || "—"}</div>
              </dl>
              {shown && (
                <a
                  className="text-xs mt-3 inline-block text-teal-200 underline"
                  href={shown.rosterSource}
                  target="_blank"
                  rel="noreferrer"
                >
                  Supporting roster source
                </a>
              )}
            </section>
          </aside>
          <section className="min-w-0 space-y-5">
            {error && (
              <div data-testid="nasdaq-response-error" role="alert" className="card-dark p-5 text-amber-200">
                {error}
                <button
                  onClick={() => setRetry((x) => x + 1)}
                  className="block underline mt-3"
                >
                  Refresh scan
                </button>
              </div>
            )}
            {loading && (
              <div role="status" className="card-dark p-5">
                Loading scan data…
              </div>
            )}
            {shown && shown.dataStatus !== "available" && (
              <div
                data-testid="nasdaq-data-warning"
                role="alert"
                className="border border-amber-400/50 rounded p-4 text-sm text-amber-200"
              >
                {shown.dataStatus === "stale"
                  ? shown.freshnessReason === "missing_latest_session"
                    ? `The latest session ${shown.expectedLatestSession} is missing. Snapshot date: ${shown.latestSession}.`
                    : "The snapshot is stale or has an invalid timestamp. Check collection status."
                  : shown.evaluatedCount === 0
                    ? "No stocks have calculable signals for this session. Check the data history and volume variance."
                    : "Only part of the universe could be evaluated. Results do not represent the full NASDAQ-100."}{" "}
                Missing {Object.keys(shown.errors).length}.
              </div>
            )}
            <section className="card-dark p-5 qs-market-card">
              <h2 className="font-semibold">Market trend · 5-day performance</h2>
              <p className="text-xs text-slate-400 mt-2">
                Matching stock-days in the last 252 sessions ·{" "}
                {shown?.historyStart || "—"}~{shown?.asof || "—"} · retrospective evaluation through {shown?.latestSession || "—"}
              </p>
              <div className="grid grid-cols-3 gap-2 mt-6">
                {[
                  ["Mean market excess return", pct(shown?.stats.meanExcess5Pct)],
                  [
                    "Excess-return outcomes / signals",
                    shown
                      ? `${shown.stats.matured} / ${shown.stats.signals}`
                      : "—",
                  ],
                  ["Worst market excess return", pct(shown?.stats.worstExcess5Pct)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-xs text-slate-400">{label}</p>
                    <p className="mt-3 text-xl md:text-2xl font-semibold dot-matrix">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-5">
                {shown?.benchmark || "Benchmark data is not yet available."}{" "}
                · Pending and missing outcomes are not treated as zero.
              </p>
            </section>
            <section className="card-dark p-5 qs-signal-card">
              <h2 className="font-semibold">
                Signal strength · counts and 5-day excess return by range
              </h2>
              <p className="text-xs text-slate-400 mt-2">
                Non-overlapping ranges · all Z-score and dollar-volume bands · price and trend filters applied consistently
              </p>
              <div className="overflow-x-auto mt-4">
                <table className="w-full text-center text-xs">
                  <thead>
                    <tr>
                      <th className="p-2">Z-score ↓ / Dollar volume →</th>
                      {dollarLabels.map((s) => (
                        <th key={s} className="p-2 whitespace-nowrap">
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {zLabels.map((label, i) => (
                      <tr key={label}>
                        <th className="p-2">{label}</th>
                        {dollarLabels.map((_, j) => {
                          const cell = shown?.matrix[i * 4 + j],
                            v = cell?.meanExcess5Pct;
                          return (
                            <td key={j} className="p-1">
                              <div
                                className={`rounded p-3 min-w-[70px] ${v == null ? "bg-slate-700/30" : v >= 0 ? "bg-teal-400/20 text-teal-100" : "bg-orange-400/20 text-orange-100"}`}
                              >
                                {cell ? `${cell.signals} signals` : "—"}
                                <br />
                                {pct(v)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="card-dark overflow-hidden">
              <h2 className="font-semibold p-5">
                Scan results{" "}
                <span className="text-sm text-slate-400">
                  {shown?.rows.length ?? "—"} stocks
                </span>
              </h2>
              <div className="max-h-[450px] overflow-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400">
                    <tr>
                      {[
                        "Stock",
                        "Z20",
                        "Volume multiple",
                        "Avg. dollar volume",
                        "5-day net excess",
                      ].map((s) => (
                        <th className="px-3 py-2 whitespace-nowrap" key={s}>
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown?.rows.map((r) => (
                      <tr
                        key={r.ticker}
                        className={
                          shown.selected === r.ticker
                            ? "bg-teal-300/10"
                            : "border-t border-slate-700/40"
                        }
                      >
                        <td className="p-3">
                          <button
                            className="text-teal-200 text-left"
                            onClick={() => setSelected(r.ticker)}
                          >
                            {r.ticker}
                            <span className="text-[10px] text-slate-400 block">
                              {r.name}
                            </span>
                          </button>
                        </td>
                        <td className="p-3 dot-matrix">{r.z20.toFixed(2)}</td>
                        <td className="p-3">{r.volumeRatio.toFixed(2)}×</td>
                        <td className="p-3">{usd(r.adv20)}</td>
                        <td className="p-3">{pct(r.excess5NetPct)}</td>
                      </tr>
                    ))}
                    {shown && !shown.rows.length && (
                      <tr>
                        <td
                          className="p-8 text-center text-slate-400"
                          colSpan={5}
                        >
                          No stocks match the filters in the available data.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
          <aside className="min-w-0 space-y-5">
            <section className="card-dark p-5">
              <div className="flex justify-between gap-3">
                <h2 className="font-semibold">
                  {shown?.selected || "Select a stock"} · Candlestick chart
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Daily · adjusted OHLC · last 60 sessions
              </p>
              <p className="text-xs text-slate-400 mt-2">
                Dollar volume as a share of market cap is unavailable because historical market-cap data is not available.
              </p>
              <Candles bars={shown?.chart || []} />
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">Volume</h2>
              <p className="text-xs text-slate-400 mb-4">Million shares</p>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bars}>
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      minTickGap={40}
                    />
                    <YAxis tick={{ fontSize: 10 }} width={40} />
                    <Tooltip />
                    <Bar
                      dataKey="volumeM"
                      name="Volume (million shares)"
                      fill="#43b77a"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">Dollar volume trend</h2>
              <p className="text-xs text-slate-400 mb-4">
                Close × volume estimate · USD millions · not investor flow
              </p>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bars}>
                    <CartesianGrid stroke="#253141" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      minTickGap={40}
                    />
                    <YAxis tick={{ fontSize: 10 }} width={45} />
                    <Tooltip />
                    <Line
                      type="linear"
                      dataKey="dollarM"
                      name="Dollar volume (USD M)"
                      stroke="#edb36a"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card-dark p-5 text-xs text-slate-400 space-y-3">
              <h2 className="font-semibold text-slate-100">Interpretation and limitations</h2>
              {(
                shown?.warnings || [
                  "Current roster, not point-in-time data. Not a validated strategy or profitability result.",
                ]
              ).map((w) => (
                <p key={w}>{w}</p>
              ))}
            </section>
          </aside>
        </div>
        </>}
      </main>
    </div>
  );
}
