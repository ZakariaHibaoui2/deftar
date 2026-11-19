"use client";
/** Monthly statement: every line of the month with a running balance, printable (Save as PDF) and shareable. */
import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { LangSwitch, useLang } from "@/lib/i18n";
import { useLive } from "@/lib/live/client";
import { balanceOf } from "@/lib/live/model";
import { money } from "@/lib/money";
import { localeOf } from "./kit";
import { WhatsAppSend } from "./merchant";

export function Statement() {
  const { t, lang, dir } = useLang();
  const live = useLive();
  const s = live.state;
  const [cid] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("c") ?? ""));
  // the current month is read in the browser (prerendering may not read the clock)
  const [month, setMonth] = useState("");
  useEffect(() => { const d = new Date(); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }, []);
  const c = s?.customers.find((x) => x.id === cid);
  const rows = useMemo(() => {
    if (!s || !c || !month) return { lines: [], opening: 0, closing: 0, credit: 0, paid: 0 };
    const [y, m] = month.split("-").map(Number);
    const from = new Date(y, m - 1, 1).getTime(), to = new Date(y, m, 1).getTime();
    const counted = (e: { status: string; kind: string }) => e.kind === "credit" ? e.status === "signed" : e.status !== "rejected";
    const all = s.entries.filter((e) => e.customerId === c.id && e.kind !== "topup" && counted(e)).sort((a, b) => a.createdAt - b.createdAt);
    let bal = all.filter((e) => e.createdAt < from).reduce((a, e) => a + (e.kind === "credit" ? e.amount : -e.amount), 0);
    const opening = bal;
    let credit = 0, paid = 0;
    const lines = all.filter((e) => e.createdAt >= from && e.createdAt < to).map((e) => {
      const d = e.kind === "credit" ? e.amount : -e.amount;
      bal += d; if (d > 0) credit += d; else paid -= d;
      return { e, balance: bal };
    });
    return { lines, opening, closing: bal, credit, paid };
  }, [s, c, month]);

  if (!s || !month) return <p className="p-8 text-center">{t("Loading…")}</p>;
  if (!c) return <p className="p-8 text-center">{t("Please sign in")}</p>;
  const date = (n: number) => new Date(n).toLocaleDateString(localeOf(lang), { day: "2-digit", month: "short" });
  const monthLabel = new Date(Number(month.split("-")[0]), Number(month.split("-")[1]) - 1, 1).toLocaleDateString(localeOf(lang), { month: "long", year: "numeric" });
  const share = t("{shop}: your statement for {month}. Balance {amount}.", { shop: t(s.merchant.name), month: monthLabel, amount: money(balanceOf(s, c.id)) }) + " " + (typeof window !== "undefined" ? window.location.href : "");

  return (
    <div dir={dir} className="min-h-dvh bg-[#e9e6dc] px-4 py-6 text-[#14152e] print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[820px] flex-wrap items-center justify-between gap-2 print:hidden">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-xl border border-black/15 bg-white px-3 py-2 text-[14px]" aria-label={t("Month")} />
        <div className="flex items-center gap-2">
          <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-[#14152e] px-4 py-2.5 text-[14px] font-semibold text-white"><Printer className="size-4" />{t("Save as PDF")}</button>
          <div className="rounded-full bg-[#14152e] p-0.5"><LangSwitch /></div>
        </div>
      </div>

      <article className="mx-auto max-w-[820px] rounded-[6px] bg-white p-8 shadow-[0_20px_60px_-30px_rgba(0,0,0,.5)] print:max-w-none print:rounded-none print:p-6 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-[#14152e] pb-4">
          <div>
            <p className="font-[family-name:var(--font-instrument)] text-[34px] italic leading-none">deftar</p>
            <p className="mt-1 text-[12px] text-black/60">{t("The hanout notebook, signed by both sides.")}</p>
          </div>
          <div className="text-end">
            <p className="text-[18px] font-semibold">{t("Monthly statement")}</p>
            <p className="text-[13px] text-black/65">{monthLabel}</p>
          </div>
        </header>
        <section className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
          <div><p className="text-black/55">{t("Shop")}</p><p className="font-semibold">{t(s.merchant.name)}</p><p>{t(s.merchant.city)}</p></div>
          <div className="text-end"><p className="text-black/55">{t("Customer")}</p><p className="font-semibold">{t(c.name)}</p><p dir="ltr">{c.phone}</p></div>
        </section>
        <table className="mt-6 w-full border-collapse text-[13px]">
          <thead><tr className="border-b border-black/30 text-black/60">
            <th className="py-2 text-start font-medium">{t("Date")}</th><th className="py-2 text-start font-medium">{t("Description")}</th>
            <th className="py-2 text-end font-medium">{t("Credit")}</th><th className="py-2 text-end font-medium">{t("Payment")}</th><th className="py-2 text-end font-medium">{t("Balance")}</th>
          </tr></thead>
          <tbody>
            <tr className="border-b border-black/10 text-black/60"><td className="py-2" colSpan={4}>{t("Opening balance")}</td><td className="tnum py-2 text-end">{money(rows.opening)}</td></tr>
            {rows.lines.map(({ e, balance }) => (
              <tr key={e.id} className="border-b border-black/10 align-top">
                <td className="whitespace-nowrap py-2 pe-3 tabular-nums">{date(e.createdAt)}</td>
                <td className="py-2 pe-3">
                  {e.lines?.length ? (
                    <>
                      <span className="font-medium">{t(e.kind === "credit" ? "On credit" : "Payment")}</span>
                      {e.kind === "credit" && <span className="ms-1 text-[11px] text-emerald-700">✓ {t("co-signed")}</span>}
                      {/* every item with its quantity, unit price and amount, then the line's total */}
                      <table className="mt-1.5 w-full border-collapse text-[12px]">
                        <tbody>
                          {e.lines.map((l, i) => (
                            <tr key={i} className="border-b border-dashed border-black/10 last:border-0">
                              <td className="py-1 pe-2">{t(l.name)}</td>
                              <td className="tnum whitespace-nowrap py-1 pe-2 text-end text-black/60" dir="ltr">{l.qty} × {money(l.price)}</td>
                              <td className="tnum whitespace-nowrap py-1 text-end font-medium" dir="ltr">{money(l.qty * l.price)}</td>
                            </tr>
                          ))}
                          <tr className="border-t border-black/30">
                            <td colSpan={2} className="py-1 font-semibold">{t("Total")}</td>
                            <td className="tnum whitespace-nowrap py-1 text-end font-semibold" dir="ltr">{money(e.amount)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </>
                  ) : (
                    <>{t(e.items ?? (e.kind === "credit" ? "On credit" : "Payment"))}{e.kind === "credit" && <span className="ms-1 text-[11px] text-emerald-700">✓ {t("co-signed")}</span>}</>
                  )}
                </td>
                <td className="tnum py-2 text-end">{e.kind === "credit" ? money(e.amount) : ""}</td>
                <td className="tnum py-2 text-end text-emerald-700">{e.kind !== "credit" ? money(e.amount) : ""}</td>
                <td className="tnum py-2 text-end font-semibold">{money(balance)}</td>
              </tr>
            ))}
            {!rows.lines.length && <tr><td colSpan={5} className="py-6 text-center text-black/50">{t("No receipts yet.")}</td></tr>}
          </tbody>
          <tfoot><tr className="border-t-2 border-[#14152e] font-semibold">
            <td colSpan={2} className="py-3">{t("Closing balance")}</td>
            <td className="tnum py-3 text-end">{money(rows.credit)}</td><td className="tnum py-3 text-end text-emerald-700">{money(rows.paid)}</td><td className="tnum py-3 text-end">{money(rows.closing)}</td>
          </tr></tfoot>
        </table>
        <p className="mt-6 text-[11px] leading-relaxed text-black/55">{t("Only lines co-signed by both sides appear here. Each line is sealed in a SHA-256 audit chain: any change after signing is detected.")}</p>
      </article>
      <div className="mx-auto mt-4 max-w-[820px] print:hidden"><WhatsAppSend text={share} label={t("Send the statement on WhatsApp")} /></div>
    </div>
  );
}
