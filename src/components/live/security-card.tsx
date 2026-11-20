"use client";

import { useCallback, useEffect, useState } from "react";
import { Fingerprint, KeyRound, LaptopMinimal, LoaderCircle, LogOut, MessageSquareText, ShieldCheck, Smartphone, UserPlus } from "lucide-react";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { api } from "./auth-client";
import { localeOf } from "./kit";
import { useToast } from "./kit";

type Device = { sid: string; device: string; method: "pin" | "code" | "passkey" | "signup"; createdAt: number; current: boolean };
type Event = { at: number; kind: "signin" | "signout_others" | "signout_device" | "pin_confirmed"; method?: Device["method"]; device?: string };

const METHOD: Record<Device["method"], string> = { pin: "with PIN", code: "with a code", passkey: "with fingerprint", signup: "account created" };
const methodIcon = (m?: Device["method"]) => (m === "passkey" ? Fingerprint : m === "pin" ? KeyRound : m === "signup" ? UserPlus : MessageSquareText);
const deviceIcon = (d: string) => (/iPhone|Android|iPad/.test(d) ? Smartphone : LaptopMinimal);

/** "Your devices": where this account is signed in, recent sign-ins, and one tap to sign out every other device. */
export function SecurityCard({ className }: { className?: string }) {
  const tr = useT();
  const { lang } = useLang();
  const toast = useToast();
  const [data, setData] = useState<{ devices: Device[]; events: Event[]; olderUnlisted: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch("/api/auth/devices", { cache: "no-store", credentials: "same-origin" }).then((r) => r.json()).then((j) => j.ok && setData(j)).catch(() => {});
  }, []);
  useEffect(load, [load]);
  const when = (n: number) => new Date(n).toLocaleString(localeOf(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const signOut = async (sid?: string) => {
    setBusy(sid ?? "others");
    const r = await api<{ removed: number }>("/api/auth/devices", sid ? { action: "signout", sid } : { action: "signout-others" });
    setBusy(null);
    if (!r.ok) return toast(tr(r.error ?? "Couldn't do that"), "err");
    toast(sid ? tr("That device is signed out") : tr("Every other device is signed out"), "ok");
    load();
  };
  const others = data?.devices.filter((d) => !d.current) ?? [];

  return (
    <section className={cn("glass rounded-[28px] p-5", className)} aria-labelledby="sec-h">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint-soft text-mint-deep"><ShieldCheck className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="sec-h" className="text-[16px] font-semibold">{tr("Your devices")}</h2>
          <p className="mt-1 text-[13px] text-ink-soft">{tr("Where your account is signed in. Don't recognise one? Sign it out.")}</p>
        </div>
      </div>
      {!data ? <LoaderCircle className="mt-4 size-5 animate-spin text-ink-soft" /> : (
        <>
          <ul className="mt-4 space-y-2">
            {data.devices.map((d) => {
              const Icon = deviceIcon(d.device);
              return (
                <li key={d.sid} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
                  <Icon className="size-5 shrink-0 text-ink-soft" />
                  <span className="min-w-0 flex-1 text-[13.5px]">
                    <b className="block truncate font-semibold">{d.device}{d.current && <span className="ms-2 rounded-full bg-mint-soft px-2 py-0.5 text-[11px] font-semibold text-mint-deep">{tr("This device")}</span>}</b>
                    <span className="text-ink-soft">{tr(METHOD[d.method])} · {when(d.createdAt)}</span>
                  </span>
                  {!d.current && (
                    <button type="button" onClick={() => signOut(d.sid)} disabled={!!busy} className="press shrink-0 rounded-xl border border-white/10 px-2.5 py-1.5 text-[12.5px] font-semibold text-stamp-deep disabled:opacity-50">
                      {busy === d.sid ? <LoaderCircle className="size-4 animate-spin" /> : tr("Sign out")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {(others.length > 0 || data.olderUnlisted) && (
            <button type="button" onClick={() => signOut()} disabled={!!busy} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-stamp/40 bg-stamp-soft py-3 text-[14px] font-semibold text-stamp-deep disabled:opacity-50">
              {busy === "others" ? <LoaderCircle className="size-4 animate-spin" /> : <LogOut className="size-4 rtl:rotate-180" />}{tr("Sign out every other device")}
            </button>
          )}
          {data.events.length > 0 && (
            <details className="mt-4 group">
              <summary className="cursor-pointer list-none text-[13px] font-semibold text-majorelle-bright">{tr("Recent activity")}</summary>
              <ul className="mt-2 space-y-1.5">
                {data.events.map((e, i) => {
                  const Icon = e.kind === "signin" ? methodIcon(e.method) : e.kind === "pin_confirmed" ? KeyRound : LogOut;
                  const label = e.kind === "signin" ? tr("Signed in {how}", { how: tr(METHOD[e.method ?? "code"]) }) : e.kind === "pin_confirmed" ? tr("PIN confirmed") : e.kind === "signout_others" ? tr("Signed out every other device") : tr("Signed out a device");
                  return (
                    <li key={i} className="flex items-center gap-2.5 text-[12.5px]">
                      <Icon className="size-3.5 shrink-0 text-ink-soft" />
                      <span className="min-w-0 flex-1 truncate">{label}{e.device ? ` · ${e.device}` : ""}</span>
                      <span className="shrink-0 tabular-nums text-ink-soft">{when(e.at)}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
