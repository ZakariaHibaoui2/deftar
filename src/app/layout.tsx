import type { Metadata, Viewport } from "next";
import { Caveat, Geist, Geist_Mono, Instrument_Serif, Noto_Kufi_Arabic, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/lib/i18n";
import { MotionProvider } from "@/components/live/motion-provider";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrument = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "700"] });
const plexAr = IBM_Plex_Sans_Arabic({ variable: "--font-plex-ar", subsets: ["arabic"], weight: ["400", "500", "600", "700"] });
const kufi = Noto_Kufi_Arabic({ variable: "--font-kufi", subsets: ["arabic"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Dafter · the hanout notebook, made bankable",
  description:
    "Dafter turns the paper credit notebook every Moroccan hanout keeps into a co-signed digital ledger, with QR and tap-on-phone repayment, offline acceptance, AI fraud defence and stock financing.",
  appleWebApp: { capable: true, title: "Dafter", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#13142a", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar" dir="rtl" suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${instrument.variable} ${caveat.variable} ${kufi.variable} ${plexAr.variable} h-full antialiased`}
    >
      <body className="grain h-full min-h-dvh"><LangProvider><MotionProvider>{children}</MotionProvider></LangProvider></body>
    </html>
  );
}
