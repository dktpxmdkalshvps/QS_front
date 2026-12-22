import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "QuantScreen | NASDAQ-100 강세 종목 스캐너",
  description:
    "NASDAQ-100 거래량 Z-score·평균 거래대금 스캐너와 사후 성과 탐색",
  keywords: "미국주식, 퀀트분석, PER, PEG, ROE, 배당주, 성장주, 투자",
  openGraph: {
    title: "QuantScreen",
    description: "정량 신호와 리스크 필터를 검증하는 개인용 연구 대시보드",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body>
        <Providers>
          <div role="note" className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200">실험용 연구 출력입니다. 검증되지 않은 가설에 기반하며 투자 권유나 매매 조언이 아닙니다. 데이터 출처와 기준 시각을 확인하세요.</div>
          {children}
        </Providers>
      </body>
    </html>
  );
}

