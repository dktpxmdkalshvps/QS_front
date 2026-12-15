"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchMarketBanner } from "@/lib/api";

export function MarketOverview() {
  const { data, isLoading } = useQuery({
    queryKey: ["marketBanner"],
    queryFn: fetchMarketBanner,
    refetchInterval: 60 * 1000,
  });

  const indices = data?.indices ?? [];
  if (!indices.length) return <p className="text-xs text-muted-foreground">{isLoading ? "시장 데이터 확인 중..." : "시장지수: 검증된 데이터 없음"}</p>;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {indices.map((idx, i) => {
        const isUp = idx.changePercent >= 0;
        return (
          <div
            key={idx.symbol}
            className="card-dark p-4 space-y-1 animate-slide-up"
            style={{ animationDelay: `${i * 60}ms`, animationFillMode: "both" }}
          >
            {isLoading ? (
              <>
                <div className="shimmer-bg h-3 w-20 rounded" />
                <div className="shimmer-bg h-6 w-28 rounded mt-1" />
              </>
            ) : (
              <>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
                  {idx.name}
                </p>
                <p className="font-display font-bold text-lg text-foreground">
                  {idx.price.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-mono font-semibold ${
                      isUp ? "text-bull" : "text-bear"
                    }`}
                  >
                    {isUp ? "▲" : "▼"} {Math.abs(idx.changePercent).toFixed(2)}%
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {isUp ? "+" : ""}
                    {idx.change.toFixed(2)}
                  </span>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
