"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchMarketBanner } from "@/lib/api";

function TickerItem({
  symbol,
  price,
  changePercent,
}: {
  symbol: string;
  price: number;
  changePercent: number;
}) {
  const isUp = changePercent >= 0;
  return (
    <span className="inline-flex items-center gap-2 px-4">
      <span className="text-muted-foreground text-[11px] font-mono">{symbol}</span>
      <span className="text-foreground text-[11px] font-mono font-semibold">
        ${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </span>
      <span
        className={`text-[11px] font-mono font-semibold ${isUp ? "text-bull" : "text-bear"}`}
      >
        {isUp ? "▲" : "▼"} {Math.abs(changePercent).toFixed(2)}%
      </span>
      <span className="text-[hsl(var(--border))]">·</span>
    </span>
  );
}

export function MarketBanner() {
  const { data } = useQuery({
    queryKey: ["marketBanner"],
    queryFn: fetchMarketBanner,
    refetchInterval: 60 * 1000, // refetch every minute

  });

  if (!data?.indices.length) return <div className="h-9 px-4 text-xs text-muted-foreground">시장지수·환율: 검증된 데이터 없음</div>;

  const items = [
    ...(data?.indices ?? []),
  ];

  const rateItems = data?.exchangeRates ?? [];

  return (
    <div className="h-9 bg-[hsl(var(--muted))] border-b border-[hsl(var(--border))] flex items-center overflow-hidden relative">
      {/* Static FX rates on the right */}
      <div className="hidden md:flex items-center border-l border-[hsl(var(--border))] px-3 gap-3 shrink-0 ml-auto z-10 bg-[hsl(var(--muted))]">
        {rateItems.map((rate) => (
          <span key={rate.pair} className="flex items-center gap-1 text-[11px] font-mono">
            <span className="text-muted-foreground">{rate.pair}</span>
            <span className="text-foreground font-semibold">{rate.rate.toLocaleString()}</span>
          </span>
        ))}
      </div>

      {/* Scrolling ticker */}
      <div className="flex-1 overflow-hidden">
        <div className="ticker-tape">
          {[...items, ...items].map((item, i) => (
            <TickerItem
              key={`${item.symbol}-${i}`}
              symbol={item.symbol}
              price={item.price}
              changePercent={item.changePercent}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
