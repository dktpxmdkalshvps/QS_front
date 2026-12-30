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
        setError(e.response?.status === 401 ? "Check the research access token."
          : reason === "Private scanner is not configured" ? "The server research access token is not configured."
          : reason === "No completed intraday snapshot" ? "The first intraday collection has not completed yet."
          : "Could not load intraday data. Check the collector and read-only database connection.");
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [token, minutes, retry]);

  if (!token) return <p>Connect to view intraday research data.</p>;
  if (error) return <p role="alert" className="card-dark p-5 text-amber-200">
    {error} <button className="underline ml-2" onClick={() => setRetry(v => v + 1)}>Refresh</button></p>;
  if (!data) return <p role="status">Loading the latest completed bar…</p>;

  const filtered = data.rows.filter(b => b.z >= z && (!up || b.change > 0));
  return <section className="space-y-5">
    <div className="card-dark p-5 space-y-3">
      <p className="text-teal-200 text-sm">Intraday research · {data.source} · New York time (ET) · at least 16 minutes delayed</p>
      <h2 className="text-xl font-semibold">{stamp(data.start)} – {stamp(data.end)}</h2>
      <p className="text-sm text-slate-300">Collected {stamp(data.collectedAt)} · {data.delayMinutes} minutes after bar close · refreshes every minute</p>
      {minutes === 60 && <p className="text-sm">Aggregates four 15-minute bars from the regular-session open. The final 30 minutes are excluded.</p>}
      {data.status === "stale" && <p role="alert" className="text-amber-200">
        The latest completed bar starting at {stamp(data.expectedStart)} is missing. Showing the prior result.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Universe", data.expected], ["Scored", data.rows.length], ["Missing bars", data.missing.length],
          ["Unscored", data.unscored.length]].map(([label, value]) =>
          <div key={label} className="qs-intraday-kpi p-3 rounded-xl">
            <div className="text-xs text-slate-400">{label}</div>
            <div className="text-2xl tabular-nums">{value}</div>
          </div>)}
      </div>
      {data.status !== "available" && <p className="text-amber-200">Some results are stale or incomplete.</p>}
      {[...data.missing, ...data.unscored].length > 0 && <details className="text-sm">
        <summary className="cursor-pointer">Excluded stocks</summary>
        <p>Missing bars · {data.missing.join(", ") || "None"}</p>
        <p>Insufficient history or zero variance · {data.unscored.join(", ") || "None"}</p>
      </details>}
    </div>
    <div className="card-dark p-5 space-y-4">
      <div className="flex flex-wrap gap-5 items-center">
        <h2 className="font-semibold">Volume leaders · {filtered.length} stocks</h2>
        <label className="text-sm">Z-score {z.toFixed(1)} or more
          <input type="range" min="-5" max="5" step=".1" value={z} onChange={e => setZ(+e.target.value)}
            className="ml-3 align-middle accent-teal-300" /></label>
        <label className="text-sm"><input type="checkbox" checked={up} onChange={e => setUp(e.target.checked)} /> Bullish bars only</label>
      </div>
      <p className="text-xs text-slate-400">Based on the prior 20 matching time slots and population standard deviation · change is from bar open · current roster, survivorship bias not controlled</p>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm text-right tabular-nums">
          <thead className="text-slate-400"><tr>{["Stock","Z-score","Volume multiple","Volume","Change","Open $","High $","Low $","Close $"].map(label =>
            <th className="p-2 first:text-left" key={label}>{label}</th>)}</tr></thead>
          <tbody>{filtered.map(b => <tr key={b.ticker} className="border-t border-slate-200">
            <th className="p-2 text-left">{b.ticker}</th>
            <td className="p-2 text-teal-200">{b.z.toFixed(2)}</td>
            <td className="p-2">{b.ratio.toFixed(2)}×</td>
            <td className="p-2">{b.v.toLocaleString()}</td>
            <td className={b.change >= 0 ? "text-teal-300" : "text-orange-300"}>{b.change.toFixed(2)}%</td>
            {[b.o,b.h,b.l,b.c].map((v,i) => <td key={i} className="p-2">{v.toFixed(2)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!filtered.length && <p>No stocks match the current filters.</p>}
    </div>
    <p className="text-sm text-slate-400">{data.daily
      ? `Latest daily comparison · ${data.daily.date} · ${data.daily.compared} compared · ${data.daily.differences} differences · ${data.daily.missing.length} missing`
      : "Waiting for daily comparison"} · Regular-session totals may differ from vendor daily bars depending on included trades.</p>
  </section>;
}
