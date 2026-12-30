"use client";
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

function Candles({ bars }: { bars: Candle[] }) {
  if (!bars.length)
    return (
      <p className="text-sm text-muted-foreground p-6">
        선택된 종목의 가격 이력이 없습니다.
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
      aria-label="선택 종목 최근 60세션 조정 OHLC 캔들 차트"
      viewBox="0 0 670 210"
      className="w-full"
    >
      {[lo, (lo + hi) / 2, hi].map((v, i) => (
        <g key={i}>
          <line x1="10" x2="610" y1={y(v)} y2={y(v)} stroke="#26303c" />
          <text x="615" y={y(v) + 4} fill="#94a3b8" fontSize="10">
            ${v.toFixed(2)}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = 15 + i * step;
        const color = b.close >= b.open ? "#67d6ca" : "#edb36a";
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

export default function Sp500Scanner() {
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
    if (!token) { setLoading(false); setData(null); return; }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      apiClient
        .get<Data>("/scanner/sp500", {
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
        .then((r) => setData(r.data))
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(
              e.response?.status === 401
                ? "접근 토큰을 확인하세요."
                : e.response?.status === 503
                ? "스캐너 실데이터가 아직 연결되지 않았습니다. 수집·공급원 설정을 확인해야 합니다."
                : "조회에 실패했습니다. 날짜·조건을 확인한 뒤 다시 시도하세요.",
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
  }, [date, z, adv, cost, ma, selected, retry, token]);
  const shown = !loading && !error ? data : null;
  const bars = (shown?.chart || []).map((b) => ({
    ...b,
    date: b.date.slice(5),
    volumeM: b.volume / 1e6,
    dollarM: b.dollarVolume / 1e6,
  }));
  return (
    <div className="qs-page min-h-screen">
      <header className="px-5 md:px-8 py-6 border-b border-slate-700/60 flex flex-wrap justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">
            오늘의 강세 종목은?
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            S&P 500 · 거래량 Z-score·유동성 기반 탐색 스캐너
          </p>
        </div>
        <nav className="flex gap-5 items-center text-sm">
          <Link href="/research">정량 연구</Link>
          <Link href="/themes">기존 테마·예측·기술분석</Link>
        </nav>
      </header>
      <main className="p-4 md:p-7 space-y-5">
        {!token ? (
          <form className="card-dark p-5 space-y-3" onSubmit={(e) => {
            e.preventDefault(); if (inputToken.trim()) { setToken(inputToken.trim()); setInputToken(""); }
          }}>
            <h2 className="font-semibold">개인 연구 화면 접속</h2>
            <p className="text-sm text-slate-400">Render에 설정한 연구 접근 토큰을 입력하세요. 토큰은 이 화면의 메모리에만 유지됩니다.</p>
            <input type="password" autoComplete="off" aria-label="연구 접근 토큰" value={inputToken}
              onChange={(e) => setInputToken(e.target.value)} className="rounded border border-slate-600 bg-slate-900 p-2" required />
            <button className="rounded bg-teal-700 px-4 py-2" type="submit">접속</button>
          </form>
        ) : <button className="text-sm underline" onClick={() => {
          setToken(""); setData(null); setSelected(""); setError("");
        }}>연구 화면 잠금</button>}
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-4 text-sm leading-relaxed text-amber-100">
          현재 구성종목 기준 탐색 화면입니다. 과거 시점별 구성 이력이 아니며
          성과는 사후 기술통계입니다. 기관·외국인 수급 대신 종가×거래량으로
          근사한 평균 거래대금을 사용합니다.
        </div>
                <section className="qs-kpi-grid" aria-label="주요 스캔 지표">
          {[
            ["스캔 종목", shown ? String(shown.rows.length) : "—"],
            ["평균 Z-score", shown?.rows.length ? (shown.rows.reduce((sum, row) => sum + row.z20, 0) / shown.rows.length).toFixed(2) : "—"],
            ["평균 거래대금", shown?.rows.length ? usd(shown.rows.reduce((sum, row) => sum + row.adv20, 0) / shown.rows.length) : "—"],
            ["5일 초과수익", pct(shown?.stats.meanExcess5Pct)],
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
              <h2 className="font-semibold">스캔 조건 및 기준일 선택</h2>
              <label className="block text-sm">
                거래량 Z-score{" "}
                <strong className="float-right text-teal-200">
                  {z.toFixed(1)} 이상
                </strong>
                <input
                  aria-label="최소 거래량 Z-score"
                  type="range"
                  min="-5"
                  max="5"
                  step=".1"
                  value={z}
                  onChange={(e) => setZ(Number(e.target.value))}
                  className="w-full mt-4 accent-teal-300"
                />
                <span className="block mt-2 text-xs text-slate-400">
                  당일 거래량을 제외한 직전 20세션 평균·모표준편차 기준
                </span>
              </label>
              <label className="block text-sm">
                20일 평균 거래대금{" "}
                <strong className="float-right text-teal-200">
                  ${adv}M 이상
                </strong>
                <input
                  aria-label="최소 평균 거래대금 백만 달러"
                  type="range"
                  min="0"
                  max="500"
                  step="10"
                  value={adv}
                  onChange={(e) => setAdv(Number(e.target.value))}
                  className="w-full mt-4 accent-teal-300"
                />
                <span className="block mt-2 text-xs text-slate-400">
                  기관·외국인 순매수와 다른 유동성 지표입니다.
                </span>
              </label>
              <label className="block text-sm">
                조회 기준일
                <select
                  aria-label="조회 기준일"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelected("");
                  }}
                  className="mt-2 w-full rounded border border-slate-600 bg-[#17212c] p-2"
                >
                  <option value="">최근 완료 거래일</option>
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
                200일 이동평균 위 종목만
              </label>
              <label className="block text-sm">
                편도 거래비용
                <select
                  aria-label="편도 거래비용"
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
                  전략 왕복 {cost * 2}bp · 기준선 비용 0bp
                </span>
              </label>
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">데이터 범위</h2>
              <dl className="mt-3 text-xs space-y-3 text-slate-400">
                <div>가격 기준일: {shown?.asof || "—"}</div>
                <div>
                  수집:{" "}
                  {shown
                    ? `${shown.collectedCount} / ${shown.expectedCount}개`
                    : "—"}
                </div>
                <div>당일 계산 가능: {shown?.evaluatedCount ?? "—"}개</div>
                <div>출처: {shown?.source || "—"}</div>
                <div>수집 시각: {shown?.fetchedAt || "—"}</div>
                <div>최신 완료 거래일: {shown?.expectedLatestSession || "—"}</div>
                <div>목록 확인: {shown?.rosterObservedAt || "—"}</div>
              </dl>
              {shown && (
                <a
                  className="text-xs mt-3 inline-block text-teal-200 underline"
                  href={shown.rosterSource}
                  target="_blank"
                  rel="noreferrer"
                >
                  현재 구성종목 보조 출처
                </a>
              )}
            </section>
          </aside>
          <section className="min-w-0 space-y-5">
            {error && (
              <div role="alert" className="card-dark p-5 text-amber-200">
                {error}
                <button
                  onClick={() => setRetry((x) => x + 1)}
                  className="block underline mt-3"
                >
                  다시 조회
                </button>
              </div>
            )}
            {loading && (
              <div role="status" className="card-dark p-5">
                조건에 맞는 실데이터를 조회하고 있습니다.
              </div>
            )}
            {shown && shown.dataStatus !== "available" && (
              <div
                role="alert"
                className="border border-amber-400/50 rounded p-4 text-sm text-amber-200"
              >
                {shown.dataStatus === "stale"
                  ? shown.freshnessReason === "missing_latest_session"
                    ? `최신 거래일 ${shown.expectedLatestSession}이 누락되었습니다. 스냅샷 기준일은 ${shown.latestSession}입니다.`
                    : "스냅샷 시각이 오래됐거나 올바르지 않습니다. 수집 상태를 확인하세요."
                  : "일부 종목만 수집됐습니다. 결과는 전체 S&P 500을 대표하지 않습니다."}{" "}
                누락 {Object.keys(shown.errors).length}개.
              </div>
            )}
            <section className="card-dark p-5 qs-market-card">
              <h2 className="font-semibold">시장 흐름 · 5일 성과 분석</h2>
              <p className="text-xs text-slate-400 mt-2">
                조건에 맞았던 최근 252세션 종목-일 ·{" "}
                {shown?.historyStart || "—"}~{shown?.asof || "—"} · 사후 평가
                종료 {shown?.latestSession || "—"}
              </p>
              <div className="grid grid-cols-3 gap-2 mt-6">
                {[
                  ["평균 시장초과수익률", pct(shown?.stats.meanExcess5Pct)],
                  [
                    "초과수익 평가 / 발생",
                    shown
                      ? `${shown.stats.matured} / ${shown.stats.signals}`
                      : "—",
                  ],
                  ["최저 시장초과수익률", pct(shown?.stats.worstExcess5Pct)],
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
                {shown?.benchmark || "기준선 가격의 충분한 수집이 필요합니다."}{" "}
                · 미성숙·결측 결과를 0으로 채우지 않습니다.
              </p>
            </section>
            <section className="card-dark p-5 qs-signal-card">
              <h2 className="font-semibold">
                신호 강도 · 구간별 발생 건수·5일 초과수익률
              </h2>
              <p className="text-xs text-slate-400 mt-2">
                서로 겹치지 않는 구간 · 모든 Z/거래대금 구간 탐색 · 가격 $5·추세
                체크박스만 공통 적용
              </p>
              <div className="overflow-x-auto mt-4">
                <table className="w-full text-center text-xs">
                  <thead>
                    <tr>
                      <th className="p-2">Z ↓ / 거래대금 →</th>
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
                                {cell ? `${cell.signals}건` : "—"}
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
                스캐닝 결과{" "}
                <span className="text-sm text-slate-400">
                  {shown?.rows.length ?? "—"}개
                </span>
              </h2>
              <div className="max-h-[450px] overflow-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400">
                    <tr>
                      {[
                        "종목",
                        "Z20",
                        "거래량 배수",
                        "평균 거래대금",
                        "5일 순초과",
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
                          현재 수집 범위에서 조건을 충족한 종목이 없습니다.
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
                  {shown?.selected || "종목 선택"} · 캔들 차트
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                일봉 · 조정 OHLC · 최근 60세션
              </p>
              <p className="text-xs text-slate-400 mt-2">
                시총 대비 거래대금 비율은 당시 시총 자료가 없어 제공하지
                않습니다.
              </p>
              <Candles bars={shown?.chart || []} />
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">거래량</h2>
              <p className="text-xs text-slate-400 mb-4">백만 주</p>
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
                      name="거래량(백만 주)"
                      fill="#67d6ca"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card-dark p-5">
              <h2 className="font-semibold">거래대금 추이</h2>
              <p className="text-xs text-slate-400 mb-4">
                종가×거래량 근사치 · 백만 USD · 투자자별 수급 아님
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
                      name="거래대금(백만 USD)"
                      stroke="#edb36a"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card-dark p-5 text-xs text-slate-400 space-y-3">
              <h2 className="font-semibold text-slate-100">해석과 제한</h2>
              {(
                shown?.warnings || [
                  "현재 구성종목·비 PIT 데이터입니다. 운영 전략 승격이나 수익성 검증 결과가 아닙니다.",
                ]
              ).map((w) => (
                <p key={w}>{w}</p>
              ))}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
