import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "QuantScreen | NASDAQ-100 Stock Scanner",
  description:
    "NASDAQ-100 volume Z-score and average dollar-volume scanner with retrospective performance analysis",
  keywords: "U.S. stocks, quantitative research, volume scanner, NASDAQ-100",
  openGraph: {
    title: "QuantScreen",
    description: "A personal research dashboard for testing quantitative signals and risk filters",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>
          {children}
          <footer className="qs-disclaimer-footer" role="note">
            Research output is experimental and based on unvalidated hypotheses. It is not investment advice or a trading recommendation. Check data sources and timestamps before drawing conclusions.
          </footer>
        </Providers>
      </body>
    </html>
  );
}

