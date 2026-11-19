import type { Metadata, Viewport } from "next";
import { Caveat, Geist, Geist_Mono, Instrument_Serif, Noto_Kufi_Arabic, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/lib/i18n";
import { MotionProvider } from "@/components/live/motion-provider";
import { RegisterSW } from "@/components/install-app";
import { LAUNCH_HEAD_SCRIPT } from "@/components/live/launch-splash";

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
  title: "Deftar",
  applicationName: "Deftar",
  description:
    "Deftar turns the paper credit notebook every Moroccan hanout keeps into a co-signed digital ledger, with QR and tap-on-phone repayment, offline acceptance, AI fraud defence and stock financing.",
  appleWebApp: { capable: true, title: "Deftar", statusBarStyle: "black-translucent" },
  // The app ships its own Darija, French and English. Browser auto-translate (Chrome/Google Translate)
  // would machine-translate the Darija back ("الجوج" → "the Gog"), so tell it not to.
  other: { google: "notranslate" },
};

export const viewport: Viewport = { themeColor: "#070820", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar" dir="rtl" translate="no" suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${instrument.variable} ${caveat.variable} ${kufi.variable} ${plexAr.variable} h-full antialiased`}
    >
      <head><script dangerouslySetInnerHTML={{ __html: LAUNCH_HEAD_SCRIPT }} /></head>
      <body className="grain notranslate h-full min-h-dvh" translate="no"><LangProvider><MotionProvider>{children}<RegisterSW /></MotionProvider></LangProvider></body>
    </html>
  );
}
