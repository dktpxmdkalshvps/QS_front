"use client";

import { Suspense } from "react";
import Link from "next/link";
import { MarketBanner } from "@/components/MarketBanner";
import { ThemeSelector } from "@/components/ThemeSelector";
import { StockTable } from "@/components/StockTable";
import { MarketCalendar } from "@/components/MarketCalendar";
import { MarketOverview } from "@/components/MarketOverview";
import { TickerSearchBar } from "@/components/TickerSearchBar";
import { StockDetailModal } from "@/components/StockDetailModal";
import { useThemeStore, useSearchStore } from "@/lib/store";
import { Skeleton } from "@/components/ui/Skeleton";

export default function DashboardPage() {
  const { activeTheme } = useThemeStore();
  const { searchTicker, setSearchTicker } = useSearchStore();

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Top Ticker Banner ── */}
      <Suspense fallback={<div className="h-9 shimmer-bg" />}>
        <MarketBanner />
      </Suspense>

      {/* ── Header ── */}
      <header className="border-b border-[hsl(var(--border))] px-4 md:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-7 h-7 rounded bg-bull flex items-center justify-center">
            <span className="text-[hsl(var(--background))] text-xs font-bold font-display">Q</span>
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-foreground">
            Quant<span className="text-bull">Screen</span>
          </span>
          <span className="hidden md:block text-xs text-muted-foreground font-mono border border-[hsl(var(--border))] px-2 py-0.5 rounded">
            BETA
          </span>
        </div>

        {/* 검색창 */}
        <TickerSearchBar />

        <div className="flex items-center gap-4 shrink-0">
          <span className="text-xs text-muted-foreground font-mono hidden sm:block">
            일봉 기준 · 실시간 시세 아님
          </span>

        </div>
      </header>

      <main className="flex-1 px-4 md:px-8 py-6 space-y-6">
        <div className="card-dark p-4 text-sm"><Link href="/" className="text-bull">← Z-score 연구 대시보드</Link><p className="mt-2 text-muted-foreground">기존 테마 분류 · S&P 500 전체 연구 후보와 별도입니다.</p></div>
        {/* ── Market Overview Row ── */}
        <Suspense fallback={<div className="h-24 shimmer-bg rounded-lg" />}>
          <MarketOverview />
        </Suspense>

        {/* ── Main Content Grid ── */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-6">
          {/* Left: Theme + Table */}
          <div className="space-y-4">
            <ThemeSelector />
            <Suspense fallback={<Skeleton rows={10} />}>
              <StockTable themeKey={activeTheme} />
            </Suspense>
          </div>

          {/* Right: Calendar + Info Panel */}
          <div className="space-y-4">
            <Suspense fallback={<div className="h-64 shimmer-bg rounded-lg" />}>
              <MarketCalendar />
            </Suspense>
            <RiskGuardInfo />
          </div>
        </div>
      </main>

      <footer className="border-t border-[hsl(var(--border))] px-4 md:px-8 py-4 flex items-center justify-between text-xs text-muted-foreground font-mono">
        <span>QuantScreen © 2025 · 투자 참고용 데이터, 투자 손익의 책임은 본인에게 있습니다.</span>
        <span className="hidden sm:block">데이터 출처·기준일은 종목 상세에서 확인</span>
      </footer>

      {/* 직접 검색 모달 */}
      {searchTicker && (
        <StockDetailModal
          ticker={searchTicker}
          onClose={() => setSearchTicker(null)}
        />
      )}
    </div>
  );
}

function RiskGuardInfo() {
  return (
    <div className="card-dark p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-warn text-sm">⚠</span>
        <h3 className="text-sm font-display font-semibold text-foreground">기본 제외 기준</h3>
      </div>
      <div className="space-y-2 text-xs font-mono text-muted-foreground">
        {[
          { label: "저가 종목 제외", desc: "주가 $5 미만" },
          { label: "소형주 제외", desc: "시가총액 $3억 미만" },
          { label: "자기자본 확인", desc: "자기자본이 양수인 종목만 포함" },
        ].map((item) => (
          <div key={item.label} className="flex items-start gap-2 p-2 bg-[hsl(var(--muted))] rounded">
            <span className="text-muted-foreground mt-0.5">—</span>
            <div>
              <p className="text-foreground font-semibold">{item.label}</p>
              <p className="text-[10px]">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

