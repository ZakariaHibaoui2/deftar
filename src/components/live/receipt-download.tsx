"use client";

import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import type { Entry, LiveState } from "@/lib/live/model";
import { useLang } from "@/lib/i18n";

const labels = {
  en: { download: "Download receipt PDF", busy: "Preparing PDF…", save: "Save or open PDF" },
  fr: { download: "Télécharger le reçu PDF", busy: "Préparation du PDF…", save: "Enregistrer ou ouvrir le PDF" },
  ar: { download: "حمّل الوصل PDF", busy: "كنوجدو PDF…", save: "سجّل ولا حلّ PDF" },
};

export function ReceiptDownload({ s, e, code }: { s: LiveState; e: Entry; code: string }) {
  const { t, lang, dir } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const urls = useRef<string[]>([]);
  const copy = labels[lang];
  useEffect(() => () => { urls.current.forEach((url) => URL.revokeObjectURL(url)); }, []);
  const download = async () => {
    if (busy) return;
    setBusy(true); setError(false);
    try {
      let mod: typeof import("@/lib/receipt-pdf");
      try { mod = await import("@/lib/receipt-pdf"); }
      catch (err) {
        // this page is from an older version of the app (a new one was deployed): reload once to get it
        if (!sessionStorage.getItem("dafter-reloaded")) { sessionStorage.setItem("dafter-reloaded", "1"); window.location.reload(); return; }
        throw err;
      }
      const { createReceiptPdf } = mod;
      const blob = await createReceiptPdf(s, e, { t, rtl: dir === "rtl", locale: lang === "ar" ? "ar-MA" : lang === "fr" ? "fr-MA" : "en-GB", code });
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      const name = `deftar-receipt-${code}.pdf`;
      setFile({ url, name });
      const link = document.createElement("a");
      link.href = url; link.download = name; link.rel = "noopener";
      document.body.append(link); link.click(); link.remove();
      // Keep the explicit link alive until unmount. On mobile it offers a fresh
      // user gesture if the browser opens PDFs instead of downloading them.
    } catch (err) { console.error("[receipt-pdf]", err); setError(true); }
    finally { setBusy(false); }
  };
  return <div className="mt-3 text-[13px] text-ink">
    <button type="button" onClick={download} disabled={busy} aria-busy={busy} aria-label={busy ? copy.busy : copy.download} className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rule bg-paper-2 px-4 py-2 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet disabled:opacity-60">
      {busy ? <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Download aria-hidden className="size-4" />}
      <span role="status">{busy ? copy.busy : copy.download}</span>
    </button>
    {file && <a href={file.url} download={file.name} target="_blank" rel="noopener" className="mt-1 flex min-h-11 items-center justify-center rounded-lg underline underline-offset-4 focus-visible:outline-2">{copy.save}</a>}
    {error && <p role="alert" className="mt-2 text-stamp-deep">{t("Couldn't create the PDF. Please try again.")}</p>}
  </div>;
}
