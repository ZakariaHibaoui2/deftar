"use client";

import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { api, fetchMe } from "./auth-client";
import { confirmDialog } from "./confirm-logout";
import { forgetPasskey } from "./passkey-client";

type Hold = { text: string; vars?: Record<string, string | number> };

const CONFIRM = {
  ar: { title: "تمسح الحساب ديالك نهائيا؟", body: "ما يمكنش ترجع فهاد الخطوة. الدخول والبصمة ديالك غادي يتمسحو.", stay: "لا", out: "إيه، مسح الحساب" },
  fr: { title: "Supprimer définitivement votre compte ?", body: "C'est irréversible. Votre connexion et votre empreinte seront effacées.", stay: "Non", out: "Oui, supprimer" },
  en: { title: "Delete your account for good?", body: "This can't be undone. Your sign-in and fingerprint are erased.", stay: "No", out: "Yes, delete it" },
};

/**
 * "Delete my account", for customers (profile) and shop owners (Growth tab). Only possible with nothing financial open:
 * no money owed, no line waiting for a signature, no money held in a wallet. The PIN confirms it, then a final Yes / No.
 */
export function DeleteAccount({ role, className }: { role: "customer" | "shop"; className?: string }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [holds, setHolds] = useState<Hold[] | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const check = async () => {
    setOpen(true); setErr(""); setHolds(null);
    try {
      const r = await fetch("/api/account", { cache: "no-store", credentials: "same-origin" });
      const j = (await r.json()) as { ok: boolean; holds?: Hold[] };
      setHolds(j.holds ?? []);
    } catch { setErr(tr("Can't reach the server")); }
  };
  const remove = async () => {
    setErr("");
    if (!(await confirmDialog(CONFIRM))) return;
    setBusy(true);
    const uid = (await fetchMe().catch(() => null))?.user?.id;
    const r = await api<{ holds?: Hold[] }>("/api/account", { action: "delete", pin });
    setBusy(false);
    if (!r.ok) { if (r.holds) setHolds(r.holds); setPin(""); setErr(tr(r.error ?? "Couldn't delete the account")); return; }
    if (uid) forgetPasskey(uid); // only this account: others sharing the phone keep theirs
    try { for (const k of Object.keys(localStorage)) if (k.startsWith("dafter-") && !["dafter-lang", "dafter-passkeys", "dafter-fp-declined"].includes(k)) localStorage.removeItem(k); } catch { /* ignore */ }
    window.location.replace("/login?deleted=1");
  };

  if (!open) {
    return (
      <button type="button" onClick={check} className={cn("press flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[14px] font-semibold text-stamp-deep/90 underline-offset-4 hover:underline", className)}>
        <Trash2 className="size-4" />{tr("Delete my account")}
      </button>
    );
  }
  return (
    <section className={cn("rounded-2xl border border-stamp/35 bg-stamp-soft/60 p-4", className)} aria-labelledby="del-h">
      <h3 id="del-h" className="flex items-center gap-2 text-[15px] font-semibold text-stamp-deep"><Trash2 className="size-4" />{tr("Delete my account")}</h3>
      {holds === null && !err && <LoaderCircle className="mt-3 size-5 animate-spin text-stamp-deep" />}
      {holds && holds.length > 0 && (
        <div className="mt-2">
          <p className="flex items-start gap-2 text-[13.5px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-saffron-deep" />{tr("You can delete your account once nothing is left to settle:")}</p>
          <ul className="mt-2 space-y-1.5 ps-6 text-[13.5px]">
            {holds.map((h, i) => <li key={i} className="list-disc">{tr(h.text, h.vars)}</li>)}
          </ul>
        </div>
      )}
      {holds && holds.length === 0 && (
        <div className="mt-2 space-y-3">
          <p className="text-[13.5px] text-ink-soft">
            {role === "shop"
              ? tr("Your shop closes and disappears from your customers' apps. Its settled records are kept for the audit trail.")
              : tr("Your sign-in, fingerprint and message settings are erased. Shops keep their settled records, without your name.")}
          </p>
          <label className="block text-[13px] font-medium">{tr("Your 4-digit PIN")}
            <input type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="mt-1 block w-32 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-center text-[18px] tracking-[0.4em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stamp" dir="ltr" />
          </label>
          <button type="button" onClick={remove} disabled={busy || pin.length !== 4} className="press flex w-full items-center justify-center gap-2 rounded-2xl bg-stamp py-3.5 text-[15px] font-semibold text-white disabled:opacity-50">
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{tr("Delete my account for good")}
          </button>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-[13px] text-stamp-deep">{err}</p>}
      <button type="button" onClick={() => { setOpen(false); setPin(""); }} className="mt-2 w-full text-center text-[13px] font-semibold text-ink-soft hover:text-ink">{tr("Cancel")}</button>
    </section>
  );
}
