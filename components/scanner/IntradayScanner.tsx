"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

type Bar = {
  ticker: string;
  o: number; h: number; l: number; c: number; v: number;
  z: number; ratio: number; change: number;
};
type Snapshot = {
  start: string; end: string; expectedStart: string; collectedAt: string;
  expected: number; delayMinutes: number; source: string;
  missing: string[]; unscored: string[]; rows: Bar[];
  status: "available" | "partial" | "stale";
  daily: null | {date: string; compared: number; differences: number; missing: string[]};
};
const et = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "America/New_York", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const stamp = (s: string) => et.format(new Date(s));

export default function IntradayScanner({ token, minutes }: { token: string; minutes: 15 | 60 }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [z, setZ] = useState(0.6);
  const [up, setUp] = useState(false);
  useEffect(() => {
    setData(null);
    setError("");
    if (!token) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const { data } = await apiClient.get<Snapshot>("/scanner/sp500/intraday", {
          params: { minutes }, headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) { setData(data); setError(""); }
      } catch (e: any) {
        if (controller.signal.aborted) return;
        setData(null);
        const reason = e.response?.data?.detail;
        setError(e.response?.status === 401 ? "연구 접근 토큰을 확인하세요."
          : reason === "Private scanner is not configured" ? "서버의 연구 접근 토큰이 설정되지 않았습니다."
          : reason === "No completed intraday snapshot" ? "첫 장중 수집이 아직 완료되지 않았습니다."
          : "장중 데이터를 조회하지 못했습니다. 수집기와 조회 DB 연결을 확인하세요.");
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [token, minutes, retry]);

  if (!token) return <p>접속 후 장중 연구 데이터를 확인할 수 있습니다.</p>;
  if (error) return <p role="alert" className="card-dark p-5 text-amber-200">
    {error} <button className="underline ml-2" onClick={() => setRetry(v => v + 1)}>다시 조회</button></p>;
  if (!data) return <p role="status">확정된 봉을 조회하고 있습니다.</p>;

  const filtered = data.rows.filter(b => b.z >= z && (!up || b.change > 0));
  return <section className="space-y-5">
    <div className="card-dark p-5 space-y-3">
      <p className="text-teal-200 text-sm">장중 연구 · {data.source} · 뉴욕 시각(ET) · 최소 16분 지연</p>
      <h2 className="text-xl font-semibold">{stamp(data.start)} – {stamp(data.end)}</h2>
      <p className="text-sm text-slate-300">수집 {stamp(data.collectedAt)} · 봉 종료 후 {data.delayMinutes}분 경과 · 1분마다 조회</p>
      {minutes === 60 && <p className="text-sm">정규장 개장부터 15분봉 4개씩 합산합니다. 남은 30분은 제외합니다.</p>}
      {data.status === "stale" && <p role="alert" className="text-amber-200">
        최신 확정 봉({stamp(data.expectedStart)} 시작)이 누락되어 이전 결과를 표시합니다.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["대상", data.expected], ["계산 가능", data.rows.length], ["봉 누락", data.missing.length],
          ["기준량 계산 불가", data.unscored.length]].map(([label, value]) =>
          <div key={label} className="bg-slate-800/70 p-3 rounded-md">
            <div className="text-xs text-slate-400">{label}</div>
            <div className="text-2xl tabular-nums">{value}</div>
          </div>)}
      </div>
      {data.status !== "available" && <p className="text-amber-200">일부 결과가 오래됐거나 불완전합니다.</p>}
      {[...data.missing, ...data.unscored].length > 0 && <details className="text-sm">
        <summary className="cursor-pointer">계산에서 제외된 종목</summary>
        <p>봉 누락 · {data.missing.join(", ") || "없음"}</p>
        <p>과거 결측 또는 표준편차 0 · {data.unscored.join(", ") || "없음"}</p>
      </details>}
    </div>
    <div className="card-dark p-5 space-y-4">
      <div className="flex flex-wrap gap-5 items-center">
        <h2 className="font-semibold">거래량 강세 · {filtered.length}개</h2>
        <label className="text-sm">Z-score {z.toFixed(1)} 이상
          <input type="range" min="-5" max="5" step=".1" value={z} onChange={e => setZ(+e.target.value)}
            className="ml-3 align-middle accent-teal-300" /></label>
        <label className="text-sm"><input type="checkbox" checked={up} onChange={e => setUp(e.target.checked)} /> 양봉만</label>
      </div>
      <p className="text-xs text-slate-400">직전 동일 시간대 20회 평균과 모표준편차 기준 · 등락률은 봉 시가 대비 · 현재 구성종목 기준, 생존편향 미통제</p>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm text-right tabular-nums">
          <thead className="text-slate-400"><tr>{["종목","Z-score","거래량 배수","거래량","등락률","시가 $","고가 $","저가 $","종가 $"].map(label =>
            <th className="p-2 first:text-left" key={label}>{label}</th>)}</tr></thead>
          <tbody>{filtered.map(b => <tr key={b.ticker} className="border-t border-slate-700">
            <th className="p-2 text-left">{b.ticker}</th>
            <td className="p-2 text-teal-200">{b.z.toFixed(2)}</td>
            <td className="p-2">{b.ratio.toFixed(2)}×</td>
            <td className="p-2">{b.v.toLocaleString()}</td>
            <td className={b.change >= 0 ? "text-teal-300" : "text-orange-300"}>{b.change.toFixed(2)}%</td>
            {[b.o,b.h,b.l,b.c].map((v,i) => <td key={i} className="p-2">{v.toFixed(2)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!filtered.length && <p>현재 조건을 충족한 종목이 없습니다.</p>}
    </div>
    <p className="text-sm text-slate-400">{data.daily
      ? `최근 일봉 대조 · ${data.daily.date} · 비교 ${data.daily.compared}개 · 차이 ${data.daily.differences}개 · 누락 ${data.daily.missing.length}개`
      : "일봉 대조 대기 중"} · 정규장 합계와 공급자 일봉은 거래 포함 범위에 따라 다를 수 있습니다.</p>
  </section>;
}
