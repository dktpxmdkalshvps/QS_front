"use client";

import { ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import type { ForecastData, ForecastModel } from "@/lib/types";

interface Props {
  data: ForecastData;
  historicalClose: { date: string; close: number }[];
}
const COLORS = ["#f0883e", "#bc8cff"];

export function ForecastChart({ data, historicalClose }: Props) {
  const models = data.models ?? [data.drift, data.arima].filter((m): m is ForecastModel => !!m);
  const dates = Array.from(new Set(models.flatMap(m => m.forecast.map(p => p.date)))).sort();
  const chartData: Record<string, unknown>[] = historicalClose.slice(-60).map(p => {
    const row: Record<string, unknown> = { date: p.date, close: p.close };
    if (p.date === data.lastDate) models.forEach(m => {
      row[m.model] = data.lastPrice;
      row[m.model + "_band"] = [data.lastPrice, data.lastPrice];
    });
    return row;
  });
  dates.forEach(date => {
    const row: Record<string, unknown> = { date, close: null };
    models.forEach(m => {
      const p = m.forecast.find(p => p.date === date);
      row[m.model] = p?.yhat;
      row[m.model + "_band"] = p?.yhat_lower != null && p?.yhat_upper != null
        ? [p.yhat_lower, p.yhat_upper] : null;
    });
    chartData.push(row);
  });

  return <div className="space-y-4" data-testid="forecast-results">
    <p className="text-xs text-muted-foreground">기준일 {data.lastDate} 이후 {dates.length}거래일 통계 예측 · 학습 {data.trainingSessions ?? 252}거래일</p>
    <p className="text-xs text-muted-foreground">{data.message}</p>
    <div className="flex gap-4 text-xs font-mono">
      <span>실제 수정주가</span>
      {models.map((m, i) => <span key={m.model} style={{ color: COLORS[i % COLORS.length] }}>{m.label ?? m.model}</span>)}
    </div>
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={chartData} margin={{ left: 0, right: 8 }}>
        <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={v => String(v).slice(5)} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 10 }} width={60} domain={["auto", "auto"]} tickFormatter={v => `$${Number(v).toFixed(0)}`} />
        <Tooltip contentStyle={{ background: "#161b22", fontSize: 11 }} />
        <ReferenceLine x={data.lastDate} stroke="#8b949e" strokeDasharray="4 4" />
        <Area dataKey="close" name="실제 수정주가" stroke="#58a6ff" fill="rgba(88,166,255,.07)" dot={false} />
        {models.map((m, i) => <Area key={m.model + "band"} dataKey={m.model + "_band"} name={`${m.label ?? m.model} 95% 범위`} stroke="none" fill={COLORS[i % COLORS.length]} fillOpacity={0.1} connectNulls={false} />)}
        {models.map((m, i) => <Line key={m.model} dataKey={m.model} name={m.label ?? m.model} stroke={COLORS[i % COLORS.length]} strokeWidth={2} strokeDasharray="5 3" dot={false} connectNulls />)}
      </ComposedChart>
    </ResponsiveContainer>
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-mono" aria-label="거래일별 가격 예측">
        <thead><tr><th className="p-2 text-left">거래일</th>{models.map(m => <th key={m.model} className="p-2 text-right">{m.label ?? m.model} / 하한–상한</th>)}</tr></thead>
        <tbody>{dates.map(date => <tr key={date} className="border-t border-[hsl(var(--border))]">
          <td className="p-2">{date}</td>
          {models.map(m => { const p = m.forecast.find(p => p.date === date); return <td key={m.model} className="p-2 text-right">
            {p ? `$${p.yhat.toFixed(2)}` : "—"}
            {p?.yhat_lower != null && p?.yhat_upper != null && <span className="block text-[10px] text-muted-foreground">${p.yhat_lower.toFixed(2)}–${p.yhat_upper.toFixed(2)}</span>}
          </td>; })}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="text-xs text-muted-foreground space-y-1">
      <p>최근 최대 60거래일의 1거래일 순차 예측 오차(독립 검증 아님)</p>
      {models.map(m => <p key={m.model}>{m.label ?? m.model}: {m.validation?.sessions ?? 0}회 · 평균 절대 백분율 오차 {m.validation?.mapePercent != null ? `${m.validation.mapePercent.toFixed(2)}%` : "—"}</p>)}
    </div>
  </div>;
}
