"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, KeyRound, LoaderCircle, Mail, MessageSquareText, ShieldCheck, Smartphone, Store, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Avatar, Wordmark } from "@/components/dafter/ui";
import { useLive } from "@/lib/live/client";
import { inputCls, PrimaryButton, Tilt3D } from "./kit";
import { PinPad } from "./customer";
import { initials } from "./merchant";
import { api, ensureDemoSession, fetchMe, type Preview } from "./auth-client";

type Role = "customer" | "shop" | "admin";
type Step = "roles" | "enter" | "code" | "profile" | "pin" | "demo" | "demo-pin" | "staff-pin";
const ease = [0.16, 1, 0.3, 1] as const;

/** kept for older imports; sessions now live in a secure server cookie */
export const session = { get: (_k: string) => null as string | null, set: (_k: string, _v: string) => {}, clear: (_k: string) => {} };

/** Redirect to /login unless the server session has this role (projector frames pass ?demo=1). */
export function useRequireRole(role: "shop" | "admin") {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      if (q.get("demo") === "1") await ensureDemoSession();
      const me = await fetchMe();
      if ((role === "shop" && me.shop) || (role === "admin" && me.admin)) { setOk(true); return; }
      window.location.replace(`/login?role=${role}&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    })();
  }, [role]);
  return ok;
}

const ROLES: { id: Role; title: string; sub: string; icon: typeof Store; tone: string }[] = [
  { id: "customer", title: "I'm a customer", sub: "My tab, receipts, wallet and cards", icon: UserRound, tone: "from-[#8a7bff] to-[#5b4bff]" },
  { id: "shop", title: "I run a shop", sub: "Record credit, collect, get financing", icon: Store, tone: "from-[#ffc24d] to-[#f07b20]" },
  { id: "admin", title: "Dafter admin", sub: "Network, risk and impact console", icon: ShieldCheck, tone: "from-[#3ee6b8] to-[#078a68]" },
];

export function LoginPage() {
  const live = useLive();
  const [role, setRole] = useState<Role | null>(null);
  const [step, setStep] = useState<Step>("roles");
  const [channel, setChannel] = useState<"phone" | "email">("phone");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [signupToken, setSignupToken] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [demoId, setDemoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("role") as Role | null;
    if (r === "customer") { setRole(r); setStep("enter"); }
    if (r === "shop" || r === "admin") { setRole(r); setStep("staff-pin"); }
    setNext(q.get("next"));
  }, []);

  const s = live.state;
  const done = (fallback: string) => window.location.assign(next && next.startsWith("/") ? next : fallback);
  const fail = (e?: string) => { setErr(e || "Something went wrong"); setBusy(false); };

  const sendCode = async () => {
    setBusy(true); setErr("");
    const r = await api<{ sentTo: string; preview?: Preview }>("/api/auth/start", { channel, target });
    if (!r.ok) return fail(r.error);
    setSentTo(r.sentTo); setPreview(r.preview ?? null); setCode(""); setStep("code"); setBusy(false);
  };
  const verify = async (c: string) => {
    setBusy(true); setErr("");
    const r = await api<{ isNew: boolean; signupToken?: string; needPin?: boolean }>("/api/auth/verify", { channel, target, code: c });
    if (!r.ok) { setCode(""); return fail(r.error ?? "Wrong code"); }
    if (r.isNew) { setSignupToken(r.signupToken ?? ""); setStep("profile"); setBusy(false); return; }
    // existing account + code not really delivered: also prove it's you with your PIN
    if (r.needPin) { setPin(""); setStep("pin"); setBusy(false); return; }
    done("/c");
  };
  const signup = async () => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/signup", { signupToken, name, pin });
    if (!r.ok) return fail(r.error);
    done("/c");
  };
  const pinLogin = async (p: string) => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/pin", { target, pin: p });
    if (!r.ok) { setPin(""); return fail(r.error ?? "Wrong PIN"); }
    done("/c");
  };
  const demoLogin = async (p: string) => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/demo", role === "customer" ? { role, customerId: demoId, pin: p } : { role, pin: p });
    if (!r.ok) { setPin(""); return fail(r.error ?? "Wrong PIN"); }
    done(role === "customer" ? "/c" : role === "shop" ? "/m" : "/ops");
  };

  useEffect(() => { if (code.length === 6 && step === "code" && !busy) verify(code); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    if (step === "pin") pinLogin(pin);
    if (step === "demo-pin" || step === "staff-pin") demoLogin(pin);
  }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    setErr(""); setPin(""); setCode("");
    if (step === "code" || step === "pin") setStep("enter");
    else if (step === "demo-pin") setStep("demo");
    else if (step === "demo" || step === "profile") setStep("enter");
    else { setStep("roles"); setRole(null); }
  };
  const demoCust = s?.customers.find((c) => c.id === demoId);
  const valid = channel === "email" ? /^\S+@\S+\.\S+$/.test(target.trim()) : target.replace(/\D/g, "").length >= 9;

  return (
    <div className="app-modern min-h-dvh text-ink lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12" style={{ background: "radial-gradient(900px 600px at 20% 10%, #2a1fa8 0%, #07080d 62%)" }}>
        <Wordmark />
        <div className="mx-auto w-full max-w-[460px]">
          <Tilt3D max={12}>
            <div className="relative aspect-[1.586] overflow-hidden rounded-[28px] p-7 text-white shadow-[0_50px_100px_-40px_rgb(122_106_255/0.9)]" style={{ background: "linear-gradient(135deg, #8a7bff 0%, #5b4bff 35%, #2b1f8f 75%, #0d0e14 120%)" }}>
              <div aria-hidden className="absolute inset-0 opacity-[0.14]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 25px, white 25px 26px)" }} />
              <div aria-hidden className="absolute -right-16 -top-16 size-60 rounded-full bg-white/25 blur-2xl" />
              <div className="relative flex h-full flex-col justify-between">
                <div className="flex items-start justify-between"><span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/80">Dafter Pass</span><ShieldCheck className="size-8 text-white/80" /></div>
                <div><p className="text-[40px] font-semibold leading-none tracking-[-0.05em]">712</p><p className="mt-1 text-[13px] text-white/75">Score built from signed shop tabs</p></div>
                <div className="flex items-end justify-between text-[13px]"><span className="font-mono tracking-[0.18em] text-white/80">•••• 4821</span><span className="text-white/75">Verified · Fès</span></div>
              </div>
            </div>
          </Tilt3D>
        </div>
        <ul className="space-y-2 text-[14px] text-white/75">
          {["Codes sent to your phone or email", "Fingerprint signing on your own phone", "Every receipt signed by both sides"].map((x) => <li key={x} className="flex items-center gap-2"><ShieldCheck className="size-4 text-[#3ee6b8]" />{x}</li>)}
        </ul>
      </aside>

      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),24px)] lg:justify-center">
        <div className="lg:hidden"><Wordmark /></div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease }} className="mt-8 lg:mt-0">
            {step !== "roles" && <button onClick={back} className="mb-5 flex items-center gap-1 text-[14px] font-medium text-majorelle-bright"><ArrowLeft className="size-4" /> Back</button>}

            {step === "roles" && (
              <>
                <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.045em]">Welcome to Dafter</h1>
                <p className="mt-1 text-[15px] text-ink-soft">Who is signing in?</p>
                <ul className="mt-6 space-y-3">
                  {ROLES.map((r, i) => (
                    <motion.li key={r.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.06, duration: 0.4, ease }}>
                      <button onClick={() => { setRole(r.id); setStep(r.id === "customer" ? "enter" : "staff-pin"); setErr(""); }} className="group flex w-full items-center gap-4 rounded-[24px] bg-paper-2 p-4 text-left transition-transform duration-200 active:scale-[0.99]">
                        <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-[0_12px_24px_-12px_rgb(0_0_0/0.8)] transition-transform duration-300 group-hover:scale-105", r.tone)}><r.icon className="size-6" /></span>
                        <span className="flex-1"><span className="block text-[16px] font-semibold">{r.title}</span><span className="block text-[13px] text-ink-soft">{r.sub}</span></span>
                        <ArrowRight className="size-4 text-ink-soft transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </motion.li>
                  ))}
                </ul>
              </>
            )}

            {step === "enter" && (
              <>
                <h1 className="text-[30px] font-semibold tracking-[-0.045em]">Sign in or create an account</h1>
                <p className="mt-1 text-[14px] text-ink-soft">We send a one-time code to confirm it&apos;s really you.</p>
                <div className="mt-5 grid grid-cols-2 rounded-2xl bg-paper-3 p-1 text-[14px] font-semibold">
                  {(["phone", "email"] as const).map((c) => (
                    <button key={c} onClick={() => { setChannel(c); setTarget(""); setErr(""); }} className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors", channel === c ? "bg-majorelle text-white" : "text-ink-soft")}>
                      {c === "phone" ? <Smartphone className="size-4" /> : <Mail className="size-4" />}{c === "phone" ? "Phone" : "Email"}
                    </button>
                  ))}
                </div>
                <label className="mt-4 block">
                  <span className="text-[13px] font-medium text-ink-soft">{channel === "phone" ? "Moroccan mobile number" : "Email address"}</span>
                  <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-rule bg-paper-2 px-4 focus-within:border-majorelle">
                    {channel === "phone" && <span className="text-[16px] font-semibold text-ink-soft">🇲🇦 +212</span>}
                    <input autoFocus value={target} onChange={(e) => setTarget(e.target.value)} inputMode={channel === "phone" ? "tel" : "email"} autoComplete={channel === "phone" ? "tel" : "email"} placeholder={channel === "phone" ? "6 12 34 56 78" : "you@example.com"} className="w-full bg-transparent py-3.5 text-[17px] outline-none placeholder:text-ink-soft/60" onKeyDown={(e) => e.key === "Enter" && valid && sendCode()} />
                  </div>
                </label>
                {err && <p className="mt-3 text-[13px] font-medium text-stamp-deep">{err}</p>}
                <PrimaryButton className="mt-4" disabled={!valid || busy} onClick={sendCode}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />} Send me a code</PrimaryButton>
                <button disabled={!valid} onClick={() => { setStep("pin"); setPin(""); setErr(""); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[14px] font-semibold text-ink-soft hover:text-ink disabled:opacity-40"><KeyRound className="size-4" /> I already have a PIN</button>
                <div className="mt-8 border-t border-rule pt-5">
                  <p className="text-[13px] font-semibold text-ink-soft">For the jury: demo accounts</p>
                  <button onClick={() => { setStep("demo"); setErr(""); }} className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-paper-2 p-3 text-left">
                    <div className="flex -space-x-2">{(s?.customers ?? []).slice(0, 4).map((c) => <span key={c.id} className="rounded-full ring-2 ring-paper-2"><Avatar short={initials(c.name)} hue={c.hue} size={30} /></span>)}</div>
                    <span className="flex-1 text-[14px] font-medium">Try as Fatima or a neighbour</span><ArrowRight className="size-4 text-ink-soft" />
                  </button>
                </div>
              </>
            )}

            {step === "code" && (
              <>
                <h1 className="text-[30px] font-semibold tracking-[-0.045em]">Enter the code</h1>
                <p className="mt-1 text-[14px] text-ink-soft">Sent to <b className="text-ink">{sentTo}</b>. Valid 5 minutes.</p>
                {preview && <PreviewBubble p={preview} />}
                <OtpInput value={code} onChange={(v) => { setCode(v); setErr(""); }} disabled={busy} />
                {err && <p className="mt-3 text-center text-[13px] font-medium text-stamp-deep">{err}</p>}
                <button onClick={sendCode} disabled={busy} className="mt-5 w-full text-center text-[14px] font-semibold text-majorelle-bright disabled:opacity-40">Send a new code</button>
              </>
            )}

            {step === "profile" && (
              <>
                <h1 className="text-[30px] font-semibold tracking-[-0.045em]">Create your account</h1>
                <p className="mt-1 text-[14px] text-ink-soft">Verified ✓ {sentTo}. Choose your name and a 4-digit PIN.</p>
                <input className={cn(inputCls, "mt-5")} placeholder="Your full name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                <p className="mt-5 text-[13px] font-medium text-ink-soft">Your PIN (to sign in and approve receipts)</p>
                <PinPad value={pin} onChange={(v) => { setPin(v); setErr(""); }} />
                {err && <p className="mt-3 text-center text-[13px] font-medium text-stamp-deep">{err}</p>}
                <PrimaryButton className="mt-5" disabled={name.trim().length < 2 || pin.length !== 4 || busy} onClick={signup}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : null} Create my account</PrimaryButton>
              </>
            )}

            {step === "pin" && (
              <PinStep title="Enter your PIN" sub={target} pin={pin} setPin={(v) => { setPin(v); setErr(""); }} err={err} busy={busy} />
            )}

            {step === "demo" && (
              <>
                <h1 className="text-[30px] font-semibold tracking-[-0.045em]">Demo accounts</h1>
                <p className="mt-1 text-[14px] text-ink-soft">Every demo account uses PIN 1234.</p>
                <ul className="mt-4 space-y-2">
                  {(s?.customers ?? []).map((x) => (
                    <li key={x.id}><button onClick={() => { setDemoId(x.id); setStep("demo-pin"); setPin(""); }} className="flex w-full items-center gap-3 rounded-2xl bg-paper-2 p-3 text-left active:scale-[0.99]"><Avatar short={initials(x.name)} hue={x.hue} /><span className="flex-1"><span className="block text-[15px] font-medium">{x.name}</span><span className="text-[12px] text-ink-soft">{x.phone}</span></span></button></li>
                  ))}
                </ul>
              </>
            )}

            {step === "demo-pin" && demoCust && <PinStep title={demoCust.name} sub="Demo PIN 1234" pin={pin} setPin={(v) => { setPin(v); setErr(""); }} err={err} busy={busy} avatar={<Avatar short={initials(demoCust.name)} hue={demoCust.hue} size={64} />} />}

            {step === "staff-pin" && role && role !== "customer" && (
              <PinStep title={role === "shop" ? s?.merchant.name ?? "Your shop" : "Dafter operations"} sub={role === "shop" ? "Shop PIN · demo 0000" : "Admin code · demo 2026"} pin={pin} setPin={(v) => { setPin(v); setErr(""); }} err={err} busy={busy}
                avatar={<span className={cn("grid size-16 place-items-center rounded-2xl bg-gradient-to-br text-white", ROLES.find((r) => r.id === role)!.tone)}>{role === "shop" ? <Store className="size-7" /> : <ShieldCheck className="size-7" />}</span>} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function PinStep({ title, sub, pin, setPin, err, busy, avatar }: { title: string; sub: string; pin: string; setPin: (v: string) => void; err: string; busy: boolean; avatar?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center">
      {avatar ?? <span className="grid size-16 place-items-center rounded-2xl bg-majorelle-soft text-majorelle-bright"><KeyRound className="size-7" /></span>}
      <h1 className="mt-4 text-[26px] font-semibold tracking-[-0.04em]">{title}</h1>
      <p className="text-[14px] text-ink-soft">{sub}</p>
      <div className="w-full"><PinPad value={pin} onChange={setPin} disabled={busy} /></div>
      <AnimatePresence>{err && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -6, 6, -4, 0] }} exit={{ opacity: 0 }} className="mt-4 text-[13px] font-medium text-stamp-deep">{err}</motion.p>}</AnimatePresence>
    </div>
  );
}

/** Six boxes, paste-friendly, numeric keyboard, auto-advance. */
export function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <button type="button" onClick={() => ref.current?.focus()} className="relative mt-6 grid w-full grid-cols-6 gap-2" aria-label="Verification code">
      {Array.from({ length: 6 }).map((_, i) => (
        <span key={i} className={cn("grid h-14 place-items-center rounded-2xl border bg-paper-2 text-[24px] font-semibold tabular-nums transition-colors", value.length === i ? "border-majorelle shadow-[0_0_0_3px_rgb(122_106_255/0.25)]" : "border-rule")}>
          {value[i] ?? ""}
        </span>
      ))}
      <input ref={ref} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="absolute inset-0 opacity-0" aria-label="6-digit code" />
    </button>
  );
}

/** Simulated delivery (SMS always; email only when no email service is configured). */
export function PreviewBubble({ p }: { p: Preview }) {
  return (
    <motion.div initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 28 }} className="mt-4 rounded-2xl border border-rule bg-paper-3 p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">
        {p.channel === "sms" ? <MessageSquareText className="size-3.5" /> : <Mail className="size-3.5" />}
        {p.channel === "sms" ? `SMS to ${p.to} · simulated` : `Email to ${p.to} · preview`}
      </p>
      <p className="mt-1.5 text-[14px] leading-snug">{p.message}</p>
    </motion.div>
  );
}
