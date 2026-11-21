"use client";

import { digitsOnly } from "@/lib/digits";
import { useT, LangSwitch, useLang } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, BadgeCheck, CircleCheck, FileText, Fingerprint, HeartHandshake, KeyRound, LoaderCircle, Lock, Mail, MessageCircle, MessageSquareText, ShieldCheck, Smartphone, Sparkles, Store, Upload, UserRound, X } from "lucide-react";
import { DOC_ACCEPT, DOC_INFO, DOC_KINDS, DOC_MAX_BYTES, type DocKind } from "@/lib/shop-docs/kinds";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { InstallApp } from "@/components/install-app";
import { Wordmark } from "@/components/dafter/ui";
import { useLive } from "@/lib/live/client";
import { FieldHint, inputCls, PrimaryButton, useNow } from "./kit";
import { checkEmail, checkPhone } from "@/lib/contact-check";
import { PinPad } from "./customer";
import { api, fetchMe, type Me, type Preview } from "./auth-client";
import { fingerprintAvailable, registerFingerprint, savedPasskeys, signInWithFingerprint, type SavedPasskey } from "./passkey-client";
import { ClickFxLayer, Companion, DotMatrix, fx, Mascot, Symbiote, type MascotMood } from "./fx2";
import { LoopVideo, MEDIA } from "./media";
import { markLaunched, SplashScreen } from "./launch-splash";
import { CodePreviewView, OtpInput4, type CodePreview } from "./elder-otp";
import { WhatsappPinSetup } from "./counter-settings";

type Role = "customer" | "shop" | "admin";
type Step = "roles" | "kind" | "elder" | "elder-code" | "docs" | "enter" | "code" | "profile" | "pin" | "newpin" | "open-shop" | "admin" | "fp-offer" | "wa";
const ease = [0.16, 1, 0.3, 1] as const;

/** kept for older imports; sessions now live in a secure server cookie */
export const session = { get: (_k: string) => null as string | null, set: (_k: string, _v: string) => {}, clear: (_k: string) => {} };

/** Redirect to /login unless the server session has this role. */
export function useRequireRole(role: "shop" | "admin") {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    (async () => {
      const me = await fetchMe();
      if ((role === "shop" && me.shop) || (role === "admin" && me.admin)) { setOk(true); return; }
      window.location.replace(`/login?role=${role}&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    })();
  }, [role]);
  return ok;
}

/* ------------------------------------------------------------------ */
/* App entry ("/"): splash, then straight into the right app           */
/* ------------------------------------------------------------------ */

export function AppEntry() {
  const [me, setMe] = useState<Me | null>(null);
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    let alive = true;
    const t0 = Date.now();
    markLaunched(); // the app this opens next (/c, /m) won't play it again
    fetchMe().then((m) => {
      if (!alive) return;
      // the splash always plays (about 1.5 s), then: one user-app session on this device opens that app directly
      const wait = Math.max(0, 1500 - (Date.now() - t0));
      if (m.customerId && !m.shop) { window.setTimeout(() => alive && window.location.replace("/c"), wait); return; }
      if (m.shop && !m.customerId) { window.setTimeout(() => alive && window.location.replace("/m"), wait); return; }
      setMe(m);
      window.setTimeout(() => alive && setSplash(false), wait);
    });
    return () => { alive = false; };
  }, []);
  return (
    <>
      <AnimatePresence>
        {splash && <SplashScreen />}
      </AnimatePresence>
      {me && <LoginPage me={me} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Sign in                                                             */
/* ------------------------------------------------------------------ */

const ROLES: { id: Role; title: string; sub: string; icon: typeof Store; hero: string; ink: string }[] = [
  { id: "customer", title: "I'm a customer", sub: "My tab, receipts, wallet and cards", icon: UserRound, hero: "hero-majorelle", ink: "text-white" },
  { id: "shop", title: "I run a shop", sub: "Record credit, collect, get financing", icon: Store, hero: "hero-saffron", ink: "text-[#2a1200]" },
];

/** After "I'm a customer": my own karné, or the karné of an elderly parent / relative I manage and pay. */
type Kind = "personal" | "elder";
const KINDS: { id: Kind; title: string; sub: string; icon: typeof Store; hero: string; ink: string }[] = [
  { id: "personal", title: "Personal Account", sub: "My own karné, wallet, and receipts", icon: UserRound, hero: "hero-majorelle", ink: "text-white" },
  { id: "elder", title: "Close Elder Account", sub: "Manage & pay the karné for an elderly parent or relative", icon: HeartHandshake, hero: "hero-saffron", ink: "text-[#2a1200]" },
];

/** "Not now" for fingerprint, remembered per account on this phone ("*" = never ask, used by tests). */
const FP_NO = "dafter-fp-declined";
// legal documents: once all 3 went up from this device, the optional "Make your store recognized" step stops showing
const DOCS_KEY = "dafter-shop-docs";
function docsSent(): boolean {
  try { return localStorage.getItem(DOCS_KEY) === "all"; } catch { return false; }
}
function markDocsSent() {
  try { localStorage.setItem(DOCS_KEY, "all"); } catch { /* private mode: the step simply shows again */ }
}
type DocPick = { file: File; sent?: boolean };

function declinedFp(uid: string): boolean {
  try {
    const v = localStorage.getItem(FP_NO);
    if (!v) return false;
    if (v === "*" || v === uid) return true;
    const list = JSON.parse(v);
    return Array.isArray(list) && list.includes(uid);
  } catch { return false; }
}
function declineFp(uid: string) {
  try {
    const v = localStorage.getItem(FP_NO);
    if (v === "*") return;
    let list: string[] = [];
    try { const p = JSON.parse(v ?? "[]"); list = Array.isArray(p) ? p : v ? [v] : []; } catch { list = v ? [v] : []; }
    localStorage.setItem(FP_NO, JSON.stringify([...new Set([...list, uid])]));
  } catch { /* ignore */ }
}

export function LoginPage({ me }: { me?: Me | null } = {}) {
  const tr = useT();
  const { lang } = useLang();
  // already signed in on this device (e.g. after the phone's back button): go straight back into the app
  useEffect(() => {
    if (me) return; // the start screen already decided
    const q = new URLSearchParams(window.location.search);
    if (q.get("role") === "admin" || q.get("switch")) return;
    fetchMe().then((m) => {
      if (m.customerId && !m.shop) window.location.replace("/c");
      else if (m.shop && !m.customerId) window.location.replace("/m");
    }).catch(() => {});
  }, [me]);
  const live = useLive();
  const [role, setRole] = useState<Role | null>(null);
  const [step, setStep] = useState<Step>("roles");
  // email is the default: codes arrive by Gmail (SMS comes later)
  const [channel, setChannel] = useState<"phone" | "email">("email");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [signupToken, setSignupToken] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const [shopName, setShopName] = useState("");
  const [city, setCity] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const [next, setNext] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  // optional legal documents (shop owners): picked before sign-in, uploaded once the shop exists
  const [docs, setDocs] = useState<Partial<Record<DocKind, DocPick>>>({});
  const [docsDest, setDocsDest] = useState<string | null>(null);
  // Close Elder account: the elder's phone is checked first (4-digit SMS), then the caregiver signs up as usual
  const [kind, setKind] = useState<Kind>("personal");
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [elderCode, setElderCode] = useState("");
  const [elderSentTo, setElderSentTo] = useState("");
  const [elderSentAt, setElderSentAt] = useState(0);
  const [elderPreview, setElderPreview] = useState<CodePreview | null>(null);
  // how purchases are confirmed at the counter: the elder's code by SMS or as a WhatsApp photo receipt + PIN;
  // a personal account may also pick the WhatsApp photo receipt (set up right after sign-up)
  const [elderVia, setElderVia] = useState<"sms" | "whatsapp">("sms");
  const [wantWa, setWantWa] = useState(false);
  const [waAvailable, setWaAvailable] = useState(false);
  useEffect(() => { fetch("/api/counter/whatsapp", { cache: "no-store" }).then((r) => r.json()).then((j) => setWaAvailable(!!j.available)).catch(() => {}); }, []);
  const [elderToken, setElderToken] = useState("");
  const [relationship, setRelationship] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("role") as Role | null;
    if (r === "customer" || r === "shop") { setRole(r); setStep(r === "shop" && !docsSent() ? "docs" : "enter"); }
    if (r === "admin") { setRole(r); setStep("admin"); }
    setNext(q.get("next"));
    if (q.get("deleted") === "1") setDeleted(true);
  }, []);

  const done = (fallback: string) => {
    setOk(true); setBusy(false);
    fx.burst("success"); fx.react("happy");
    window.setTimeout(() => window.location.replace(next && next.startsWith("/") ? next : fallback), 650);
  };
  const fail = (e?: string) => { setErr(e || "Something went wrong"); setBusy(false); fx.react("sad"); };

  // fingerprint sign-in: after the first sign-in, one touch replaces the phone code and the PIN
  const [fp, setFp] = useState<{ available: boolean; saved: SavedPasskey[] }>({ available: false, saved: [] });
  const [fpBusy, setFpBusy] = useState<string | null>(null);
  const [fpDest, setFpDest] = useState<{ dest: string; uid: string; name: string; role: "customer" | "shop" } | null>(null);
  useEffect(() => { fingerprintAvailable().then((available) => setFp({ available, saved: savedPasskeys() })); }, []);
  const finish = async (dest: string) => {
    if (!fp.available) return done(dest);
    const m = await fetchMe().catch(() => null);
    const uid = m?.user?.id;
    // this account already has its own fingerprint on this phone
    if (!uid || savedPasskeys().some((x) => x.uid === uid)) return done(dest);
    // "Not now" is remembered per account on this phone: ask each account once, never nag
    if (declinedFp(uid)) return done(dest);
    setFpDest({ dest, uid, name: m?.user?.name ?? "", role: dest === "/m" ? "shop" : "customer" });
    setStep("fp-offer"); setBusy(false);
  };
  const turnOnFingerprint = async () => {
    if (!fpDest) return;
    setBusy(true); setErr("");
    const r = await registerFingerprint({ uid: fpDest.uid, name: fpDest.name, role: fpDest.role });
    if (!r.ok) { setBusy(false); setErr(r.error ?? "Fingerprint wasn't set up"); return; }
    done(fpDest.dest);
  };
  const fingerprintLogin = async (acc: SavedPasskey) => {
    setBusy(true); setFpBusy(acc.uid); setErr("");
    const r = await signInWithFingerprint(acc);
    setFpBusy(null);
    if (!r.ok) { setFp((v) => ({ ...v, saved: savedPasskeys() })); return fail(r.error ?? "Fingerprint not recognised"); }
    done(r.shop && !r.customerId ? "/m" : "/c");
  };

  const sendCode = async () => {
    setBusy(true); setErr("");
    const r = await api<{ sentTo: string; preview?: Preview }>("/api/auth/start", { channel, target, lang });
    if (!r.ok) return fail(r.error);
    setSentTo(r.sentTo); setSentAt(Date.now()); setPreview(r.preview ?? null); setCode(""); setStep("code"); setBusy(false);
  };
  // after a real sign-in: customers open their karné; owners open their shop (or set it up the first time)
  const signedIn = async () => {
    if (role !== "shop") return finish("/c");
    const m = await fetchMe();
    if (m.shop) return afterShop("/m");
    // every shop account runs its own shop: the first time, open it
    setName((v) => v || m.user?.name || ""); setStep("open-shop"); setBusy(false);
  };
  const openShop = async () => {
    setBusy(true); setErr("");
    const r = await live.send({ type: "openShop", name: shopName, city, owner: name, ownerUid: "" });
    if (!r.ok) return fail(r.error);
    afterShop("/m");
  };
  // the shop exists now: send the documents picked before sign-in (if any), then continue
  const afterShop = async (dest: string) => {
    const todo = DOC_KINDS.filter((k) => docs[k] && !docs[k]!.sent);
    if (!todo.length) return finish(dest);
    setBusy(true); setErr("");
    const sentNow = new Set<DocKind>();
    for (const k of todo) {
      const fd = new FormData();
      fd.append("kind", k); fd.append("file", docs[k]!.file);
      const r = await fetch("/api/shop/documents", { method: "POST", body: fd, credentials: "same-origin" })
        .then((x) => x.json() as Promise<{ ok: boolean; error?: string }>)
        .catch(() => ({ ok: false, error: "Upload failed. Check your connection" }));
      if (!r.ok) {
        // signed in already: stay on the documents screen so they can fix the file, or skip
        setDocsDest(dest); setStep("docs"); setBusy(false);
        setErr(`${tr(DOC_INFO[k].title)}: ${tr(r.error ?? "Upload failed")}`); fx.react("sad");
        return;
      }
      sentNow.add(k);
      setDocs((v) => ({ ...v, [k]: { ...v[k]!, sent: true } }));
    }
    if (DOC_KINDS.every((k) => docs[k]?.sent || sentNow.has(k))) markDocsSent();
    finish(dest);
  };
  const pickDoc = (k: DocKind, f: File | null | undefined) => {
    setErr("");
    if (!f) return;
    if (f.size > DOC_MAX_BYTES) { setErr(`${tr(DOC_INFO[k].title)}: ${tr("The file is too large (8 MB max)")}`); return; }
    if (!/^image\/|^application\/pdf$/.test(f.type) && !/\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(f.name)) { setErr(`${tr(DOC_INFO[k].title)}: ${tr("Use a photo (JPG, PNG, WebP, HEIC) or a PDF")}`); return; }
    setDocs((v) => ({ ...v, [k]: { file: f } }));
  };
  const adminLogin = async () => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/admin", { code: adminCode });
    if (!r.ok) { setAdminCode(""); return fail(r.error ?? "Wrong code"); }
    done("/admin");
  };
  const verify = async (c: string) => {
    setBusy(true); setErr("");
    const r = await api<{ isNew: boolean; signupToken?: string; needPin?: boolean; resetToken?: string }>("/api/auth/verify", { channel, target, code: c });
    if (!r.ok) { setCode(""); return fail(r.error ?? "Wrong code"); }
    if (r.isNew) { setSignupToken(r.signupToken ?? ""); setStep("profile"); setBusy(false); return; }
    // one account per phone / email: the elder's karné needs a contact that has no Deftar account yet
    if (kind === "elder" && elderToken) { setCode(""); setStep("enter"); return fail("This phone or email already has a Deftar account. Use another one of yours for the elder's karné (your email if you signed up with your phone, or the other way round)."); }
    // existing account + code not really delivered: also prove it's you with your PIN
    if (r.needPin) { setPin(""); setStep("pin"); setBusy(false); return; }
    if (resetting && r.resetToken) { setResetToken(r.resetToken); setPin(""); setStep("newpin"); setBusy(false); return; }
    signedIn();
  };
  // forgot PIN: the same 6-digit code proves the email/phone is yours, then you pick a new PIN
  const forgotPin = () => { setResetting(true); setPin(""); setErr(""); sendCode(); };
  const resetPin = async (p: string) => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/pin/reset", { resetToken, pin: p, lang });
    if (!r.ok) { setPin(""); return fail(r.error ?? "Could not change your PIN"); }
    setResetting(false); setResetToken("");
    signedIn();
  };
  const signup = async () => {
    setBusy(true); setErr("");
    const elder = kind === "elder" && role === "customer";
    const r = await api("/api/auth/signup", { signupToken, name, pin, role: role === "shop" ? "shop" : "customer", lang, ...(elder ? { elderToken, relationship } : {}) });
    if (!r.ok) return fail(r.error);
    // a personal account that chose the WhatsApp photo receipt: check that number now (or later, in Messages)
    if (role === "customer" && !elder && wantWa && waAvailable) { setBusy(false); setStep("wa"); return; }
    signedIn();
  };
  const sendElderCode = async () => {
    setBusy(true); setErr("");
    const r = await api<{ sentTo: string; preview?: CodePreview }>("/api/auth/elder/start", { phone: elderPhone, name: elderName, lang, channel: elderVia });
    if (!r.ok) return fail(r.error);
    setElderSentTo(r.sentTo); setElderSentAt(Date.now()); setElderPreview(r.preview ?? null); setElderCode(""); setStep("elder-code"); setBusy(false);
  };
  const verifyElderCode = async (c: string) => {
    setBusy(true); setErr("");
    const r = await api<{ elderToken: string }>("/api/auth/elder/verify", { phone: elderPhone, name: elderName, code: c });
    if (!r.ok) { setElderCode(""); return fail(r.error ?? "Wrong code"); }
    // the elder said yes: now the caregiver's own phone or email
    setElderToken(r.elderToken); setChannel("email"); setTarget(""); setStep("enter"); setBusy(false); fx.burst("success"); fx.react("happy");
  };
  const pinLogin = async (p: string) => {
    setBusy(true); setErr("");
    const r = await api("/api/auth/pin", { target, pin: p });
    if (!r.ok) { setPin(""); return fail(r.error ?? "Wrong PIN"); }
    signedIn();
  };

  useEffect(() => { if (code.length === 6 && step === "code" && !busy) verify(code); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    if (step === "pin") pinLogin(pin);
    if (step === "newpin") resetPin(pin);
  }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    setErr(""); setPin(""); setCode("");
    if (step === "code" || step === "pin" || step === "newpin") { setResetting(false); setStep("enter"); }
    else if (step === "profile") setStep("enter");
    else if (step === "wa") { signedIn(); return; }
    else if (step === "enter" && role === "shop" && !docsSent()) setStep("docs");
    else if (step === "elder-code") { setElderCode(""); setStep("elder"); }
    else if (step === "enter" && role === "customer" && kind === "elder") { setElderToken(""); setStep("elder"); }
    else if ((step === "enter" || step === "elder") && role === "customer") { setElderToken(""); setStep("kind"); }
    else { setStep("roles"); setRole(null); setKind("personal"); setElderToken(""); }
  };
  // live check: the button only wakes up for a real Moroccan mobile (06 / 07, +212) or a real email
  const check = channel === "email" ? checkEmail(target) : checkPhone(target);
  const valid = check.state === "ok";

  // Dafti's mood and line follow the flow
  const mood: MascotMood = ok ? "happy" : err ? "sad" : busy ? "think" : step === "roles" ? "wave" : step === "code" ? "think" : "idle";
  const line = ok ? tr("Marhba! Opening your karné…")
    : err ? tr("Hmm, that didn't work. Try again?")
    : busy ? tr("One moment…")
    : ({
      roles: tr("Salam! I'm Dafti, your karné. Who are you today?"),
      kind: tr("Your own karné, or one you run for an elder in your family?"),
      elder: tr("First the elder's phone: a basic phone is enough."),
      "elder-code": tr("Ask the elder to read you the 4 digits."),
      wa: tr("Photos of the items and a PIN, right in WhatsApp."),
      enter: tr("Your number stays private. I only send a code."),
      code: tr("Check your messages: 6 digits."),
      profile: tr("Nice to meet you! Pick a name and a secret PIN."),
      pin: tr("Type your 4-digit PIN."),
      "open-shop": tr("Last step: tell your customers who you are."),
      docs: tr("Optional: show your papers so customers and lenders trust your shop."),
      admin: tr("Operations team only."),
    } as Record<Step, string>)[step];

  const continueAs = me && (me.customerId || me.shop) ? (
    <div className="mb-4 flex flex-wrap gap-2">
      {me.customerId && <a href="/c" className="press glass flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold"><UserRound className="size-4 text-majorelle-bright" />{tr("Continue to my account")}</a>}
      {me.shop && <a href="/m" className="press glass flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold"><Store className="size-4 text-saffron" />{tr("Continue to my shop")}</a>}
    </div>
  ) : null;

  return (
    <div className="app-modern relative min-h-dvh overflow-hidden text-ink">
      <ClickFxLayer />
      {/* the hero video stage is this page's one standout: the WebGL backdrop stays faint */}
      <Symbiote className="opacity-30" />
      <div aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.04]" />

      <div className="relative mx-auto grid min-h-dvh w-full max-w-[1180px] lg:grid-cols-[1fr_minmax(0,460px)] lg:gap-14 lg:px-10">
        {/* Dafti's stage (laptops) */}
        <aside className="relative isolate hidden lg:my-8 lg:flex lg:flex-col lg:justify-between lg:p-9">
          {/* cinematic backdrop: the hanout at night (Higgsfield Seedance loop) */}
          <LoopVideo src={MEDIA.heroLoop.src} poster={MEDIA.heroLoop.poster} rounded="rounded-[36px]" className="!absolute inset-0 -z-10 border border-white/10 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.95)]" />
          <span dir="ltr" className="flex rtl:justify-end"><Wordmark /></span>
          <div className="flex flex-col items-center text-center">
            <Speech text={line} big />
            {/* the three companions: Flous (wallet) · Dafti (notebook) · Aman (guardian) */}
            <div className="mt-4 flex items-end justify-center gap-2">
              <motion.div initial={{ opacity: 0, x: 30, scale: 0.8 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 0.35, type: "spring", bounce: 0.35 }}><Companion id="flous" size={118} mood={ok ? "happy" : "idle"} /></motion.div>
              <motion.div animate={ok ? { y: [0, -18, 0] } : { y: 0 }} transition={{ duration: 0.6, ease }}>
                <Mascot mood={mood} size={230} onClick={() => fx.react("happy")} />
              </motion.div>
              <motion.div initial={{ opacity: 0, x: -30, scale: 0.8 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 0.45, type: "spring", bounce: 0.35 }}><Companion id="aman" size={118} mood={ok ? "happy" : "idle"} /></motion.div>
            </div>
            <h2 className="mt-8 max-w-[480px] text-[40px] font-semibold leading-[1.04] tracking-[-0.045em] drop-shadow-[0_4px_24px_rgb(0_0_0/0.6)]"><span className="text-gradient">{tr("The hanout notebook, signed by both sides.")}</span></h2>
          </div>
          <div className="flex items-end justify-between gap-6">
            <ul className="space-y-2 text-[14px] text-white/75">
              {["Codes sent to your phone or email", "Pay your tab from your phone, from anywhere", "Every receipt signed by both sides"].map((x, i) => (
                <li key={x} className="flex items-center gap-2">{[<MessageSquareText key="a" className="size-4 text-[#5cf0c8]" />, <Smartphone key="b" className="size-4 text-[#ffcc6b]" />, <ShieldCheck key="c" className="size-4 text-[#b0a6ff]" />][i]}{tr(x)}</li>
              ))}
            </ul>
            <div className="flex flex-col items-end gap-3"><InstallApp compact /><Clock /></div>
          </div>
        </aside>

        <main className="mx-auto flex w-full max-w-md flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),20px)] lg:max-w-none lg:justify-center lg:px-0">
          <div className="flex items-center justify-between gap-4"><span dir="ltr" className="lg:invisible"><Wordmark /></span><LangSwitch /></div>

          {/* Dafti (phones) */}
          <div className="mt-5 flex items-end gap-3 lg:hidden">
            <motion.div className="shrink-0" animate={ok ? { y: [0, -14, 0] } : { y: 0 }} transition={{ duration: 0.6, ease }}>
              <Mascot mood={mood} size={step === "roles" ? 92 : 72} onClick={() => fx.react("happy")} />
            </motion.div>
            <Speech text={line} />
          </div>

          <div className="glass-strong relative mt-5 rounded-[30px] p-5 sm:p-6 lg:mt-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={step} initial={{ opacity: 0, y: 14, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(4px)" }} transition={{ duration: 0.28, ease }}>
                {step !== "roles" && !(step === "docs" && docsDest) && <button onClick={back} className="press mb-4 flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-[13px] font-semibold text-majorelle-bright"><ArrowLeft className="size-4 rtl:rotate-180" />{tr("Back")}</button>}

                {step === "roles" && (
                  <>
                    {continueAs}
                    {fp.available && fp.saved.length > 0 && (
                      <div className="mb-5 space-y-2">
                        {fp.saved.map((acc) => (
                          <button key={acc.uid} type="button" onClick={() => fingerprintLogin(acc)} disabled={busy} className="press flex w-full items-center gap-4 rounded-[24px] border border-[#5cf0c8]/35 bg-[#5cf0c8]/10 p-4 text-start transition-colors hover:bg-[#5cf0c8]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5cf0c8] disabled:opacity-60">
                            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#5cf0c8]/20 text-[#5cf0c8]">{fpBusy === acc.uid ? <LoaderCircle className="size-7 animate-spin" /> : <Fingerprint className="size-8" />}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[17px] font-semibold">{tr("Continue as {v}", { v: acc.name.split(" ")[0] || tr(acc.role === "shop" ? "Shop owner" : "Customer") })}</span>
                              <span className="block text-[13px] text-ink-soft">{tr(acc.role === "shop" ? "Shop owner" : "Customer")} · {tr("Touch the fingerprint sensor")}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {fp.available && fp.saved.length > 0 && err && <p role="alert" className="-mt-3 mb-4 text-center text-[13px] text-stamp">{tr(err)}</p>}
                    {deleted && <p role="status" className="mb-4 rounded-xl bg-white/[0.07] px-3 py-2 text-center text-[13.5px] font-medium">{tr("Your account was deleted.")}</p>}
                    <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.045em]">{tr("Welcome to Deftar")}</h1>
                    <p className="mt-1 text-[15px] text-ink-soft">{tr("Who is signing in?")}</p>
                    <ul className="mt-5 grid gap-3">
                      {ROLES.map((r, i) => (
                        <motion.li key={r.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.06, duration: 0.45, ease }}>
                          <button onClick={() => { setRole(r.id); setStep(r.id === "shop" && !docsSent() ? "docs" : r.id === "customer" ? "kind" : "enter"); setErr(""); fx.react("happy"); }}
                            className={cn("press group relative flex w-full items-center gap-4 overflow-hidden rounded-[24px] p-4 text-start shadow-[0_22px_44px_-26px_rgb(0_0_0/0.9),inset_0_1px_0_rgb(255_255_255/0.25)]", r.hero, r.ink)}>
                            <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.12]" />
                            <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] backdrop-blur transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105"><r.icon className="size-7" /></span>
                            <span className="relative flex-1"><span className="block text-[17px] font-semibold">{tr(r.title)}</span><span className="block text-[13px] opacity-80">{tr(r.sub)}</span></span>
                            <ArrowRight className="relative size-5 opacity-80 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                          </button>
                        </motion.li>
                      ))}
                    </ul>
                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-[12.5px] text-ink-soft">
                      <span className="flex items-center gap-1.5"><Lock className="size-3.5" />{tr("Secured by one-time codes and your PIN")}</span>
                      <button onClick={() => { setRole("admin"); setStep("admin"); setErr(""); }} className="shrink-0 font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">{tr("Admin console")}</button>
                    </div>
                  </>
                )}

                {step === "kind" && (
                  <>
                    <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.045em]">{tr("Whose karné is it?")}</h1>
                    <p className="mt-1 text-[15px] text-ink-soft">{tr("Choose the kind of customer account.")}</p>
                    <ul className="mt-5 grid gap-3">
                      {KINDS.map((k, i) => (
                        <motion.li key={k.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.06, duration: 0.45, ease }}>
                          <button data-kind={k.id} onClick={() => { setKind(k.id); setElderToken(""); setStep(k.id === "elder" ? "elder" : "enter"); setErr(""); fx.react("happy"); }}
                            className={cn("press group relative flex w-full items-center gap-4 overflow-hidden rounded-[24px] p-4 text-start shadow-[0_22px_44px_-26px_rgb(0_0_0/0.9),inset_0_1px_0_rgb(255_255_255/0.25)]", k.hero, k.ink)}>
                            <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.12]" />
                            <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] backdrop-blur transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105"><k.icon className="size-7" /></span>
                            <span className="relative flex-1"><span className="block text-[17px] font-semibold">{tr(k.title)}</span><span className="block text-[13px] opacity-80">{tr(k.sub)}</span></span>
                            <ArrowRight className="relative size-5 opacity-80 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                          </button>
                        </motion.li>
                      ))}
                    </ul>
                    <p className="mt-4 flex items-start gap-1.5 text-[12.5px] text-ink-soft"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" />{tr("For an elder's karné, every purchase is confirmed at the counter with a code texted to the elder's phone.")}</p>
                  </>
                )}

                {step === "elder" && (
                  <>
                    <span className="hero-saffron grid size-14 place-items-center rounded-2xl text-[#2a1200] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><HeartHandshake className="size-7" /></span>
                    <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.045em]">{tr("The elder's details")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Step 1 of 2. We text a 4-digit code to the elder's phone to check it works and that they agree.")}</p>
                    <label className="mt-5 block"><span className="text-[13px] font-medium text-ink-soft">{tr("Elder's name or nickname")}</span>
                      <input className={cn(inputCls, "mt-1.5")} placeholder={tr("e.g. Hajj Ahmed")} value={elderName} onChange={(e) => { setElderName(e.target.value); setErr(""); }} maxLength={40} autoFocus /></label>
                    <label className="mt-3 block">
                      <span className="text-[13px] font-medium text-ink-soft">{tr("Elder's mobile number")}</span>
                      <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 transition-shadow focus-within:border-majorelle-bright/70 focus-within:ring-4 focus-within:ring-majorelle/25">
                        <span dir="ltr" className="shrink-0 text-[16px] font-semibold text-ink-soft">🇲🇦 +212</span>
                        <input dir="ltr" value={elderPhone} onChange={(e) => { setElderPhone(e.target.value); setErr(""); }} inputMode="tel" autoComplete="off" placeholder="6 / 7 12 34 56 78" className="w-full min-w-0 bg-transparent py-3.5 text-[17px] outline-none placeholder:text-ink-soft/50 rtl:text-end" onKeyDown={(e) => e.key === "Enter" && elderName.trim().length >= 2 && checkPhone(elderPhone).state === "ok" && sendElderCode()} />
                      </div>
                    </label>
                    {!err && <FieldHint check={checkPhone(elderPhone)} />}
                    <p className="mt-4 text-[13px] font-medium text-ink-soft">{tr("How will the elder confirm each purchase?")}</p>
                    <ConfirmChoice value={elderVia === "whatsapp"} onChange={(w) => { setElderVia(w ? "whatsapp" : "sms"); setErr(""); }} waAvailable={waAvailable} off={{ title: tr("SMS code"), sub: tr("A basic button phone is enough. At the shop, the elder reads the code from the SMS to approve each purchase.") }} />
                    {err && <ErrLine text={tr(err)} />}
                    <PrimaryButton className="mt-4" disabled={elderName.trim().length < 2 || checkPhone(elderPhone).state !== "ok" || busy} onClick={sendElderCode}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : elderVia === "whatsapp" ? <MessageCircle className="size-4" /> : <MessageSquareText className="size-4" />}{tr(elderVia === "whatsapp" ? "Send the WhatsApp PIN to the elder" : "Text the code to the elder")}</PrimaryButton>
                  </>
                )}

                {step === "elder-code" && (
                  <>
                    <h1 className="text-[28px] font-semibold tracking-[-0.045em]">{tr("Enter the elder's code")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr(elderVia === "whatsapp" ? "Sent on WhatsApp to" : "Sent by SMS to")} <b dir="ltr" className="text-ink">{elderSentTo}</b>{tr(". Valid 5 minutes, 3 tries.")}</p>
                    <Countdown from={elderSentAt} />
                    {elderPreview && <CodePreviewView p={elderPreview} />}
                    <OtpInput4 value={elderCode} onChange={(v) => { setElderCode(v); setErr(""); if (v.length === 4 && !busy) verifyElderCode(v); }} disabled={busy} label={tr("Elder's 4-digit code")} />
                    {err && <ErrLine text={tr(err)} center />}
                    <button onClick={sendElderCode} disabled={busy} className="press mt-5 w-full text-center text-[14px] font-semibold text-majorelle-bright disabled:opacity-40">{tr("Send a new code")}</button>
                  </>
                )}

                {step === "docs" && (
                  <>
                    <span className="hero-saffron grid size-14 place-items-center rounded-2xl text-[#2a1200] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><BadgeCheck className="size-7" /></span>
                    <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.045em]">{tr("Make your store recognized!")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Optional. Add the 3 papers that show your shop operates legally in Morocco. Recognized stores earn more trust from customers and lenders.")}</p>
                    <div className="mt-5 space-y-2.5">
                      {DOC_KINDS.map((k) => {
                        const d = docs[k];
                        return (
                          <div key={k} data-doc={k} className={cn("rounded-2xl border bg-white/[0.05] p-3.5 transition-colors focus-within:border-majorelle-bright/70 focus-within:ring-4 focus-within:ring-majorelle/25", d ? "border-[#5cf0c8]/40" : "border-white/10")}>
                            <div className="flex items-start gap-3">
                              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", d ? "bg-[#5cf0c8]/15 text-[#5cf0c8]" : "bg-white/[0.07] text-ink-soft")}>{d ? <CircleCheck className="size-5" /> : <FileText className="size-5" />}</span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[15px] font-semibold leading-snug">{tr(DOC_INFO[k].title)}</p>
                                {d
                                  ? <p className="mt-0.5 truncate text-[12.5px] text-ink-soft" dir="ltr">{d.file.name} · {d.file.size < 1024 * 1024 ? `${Math.max(1, Math.round(d.file.size / 1024))} KB` : `${(d.file.size / 1024 / 1024).toFixed(1)} MB`}{d.sent ? ` · ${tr("Sent")}` : ""}</p>
                                  : <p className="mt-0.5 text-[12.5px] text-ink-soft">{tr(DOC_INFO[k].sub)}</p>}
                              </div>
                              {d && !d.sent && !busy && (
                                <button type="button" onClick={() => setDocs((v) => { const n = { ...v }; delete n[k]; return n; })} aria-label={tr("Remove")} className="press grid size-8 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-white/[0.08] hover:text-ink"><X className="size-4" /></button>
                              )}
                            </div>
                            {!d?.sent && (
                              <label className={cn("press mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold", d ? "bg-white/[0.06] text-ink-soft" : "bg-majorelle/20 text-majorelle-bright", busy && "pointer-events-none opacity-50")}>
                                <Upload className="size-4" />{d ? tr("Change file") : tr("Upload photo or PDF")}
                                <input type="file" accept={DOC_ACCEPT} className="sr-only" disabled={busy} onChange={(e) => { pickDoc(k, e.target.files?.[0]); e.target.value = ""; }} />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-ink-soft"><Lock className="mt-0.5 size-3.5 shrink-0" />{tr("Encrypted on our server and used only to verify your store. JPG, PNG, HEIC or PDF, 8 MB max each.")}</p>
                    {err && <ErrLine text={err} />}
                    <PrimaryButton className="mt-4" disabled={busy || !DOC_KINDS.some((k) => docs[k] && !docs[k]!.sent)} onClick={() => { setErr(""); if (docsDest) afterShop(docsDest); else setStep("enter"); }}>
                      {busy ? <LoaderCircle className="size-4 animate-spin" /> : docsDest ? <Upload className="size-4" /> : <ArrowRight className="size-4 rtl:rotate-180" />}{docsDest ? tr("Upload and continue") : tr("Continue")}
                    </PrimaryButton>
                    <button type="button" disabled={busy} onClick={() => { setErr(""); if (docsDest) finish(docsDest); else { setDocs({}); setStep("enter"); } }} className="press mt-2 w-full rounded-2xl py-3 text-[15px] font-semibold text-ink-soft hover:text-ink disabled:opacity-40">{tr("Skip for now")}</button>
                    {!docsDest && Object.keys(docs).length > 0 && <p className="text-center text-[12.5px] text-ink-soft">{tr("They'll be sent right after you sign in.")}</p>}
                  </>
                )}

                {step === "enter" && (
                  <>
                    {kind === "elder" && elderToken && <p className="mb-3 flex items-center gap-2 rounded-xl bg-[#5cf0c8]/10 px-3 py-2 text-[13px] font-semibold text-[#5cf0c8]"><CircleCheck className="size-4 shrink-0" />{tr("{v0}'s phone is verified", { v0: elderName.trim() })}</p>}
                    <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.045em]">{tr(kind === "elder" && elderToken ? "Now you, the caregiver" : "Sign in or create an account")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr(kind === "elder" && elderToken ? "Step 2 of 2. Your own phone or Gmail: receipts and alerts for the elder's karné come to you." : "We send a one-time code to confirm it's really you.")}</p>
                    <div className="relative mt-5 grid grid-cols-2 rounded-2xl bg-white/[0.06] p-1 text-[14px] font-semibold">
                      {(["email", "phone"] as const).map((c) => (
                        <button key={c} onClick={() => { setChannel(c); setTarget(""); setErr(""); }} className={cn("relative flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors", channel === c ? "text-white" : "text-ink-soft")}>
                          {channel === c && <motion.span layoutId="chan" className="absolute inset-0 rounded-xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2]" transition={{ type: "spring", duration: 0.4, bounce: 0.2 }} />}
                          <span className="relative flex items-center gap-2">{c === "phone" ? <Smartphone className="size-4" /> : <Mail className="size-4" />}{c === "phone" ? tr("Phone") : tr("Email")}</span>
                        </button>
                      ))}
                    </div>
                    <label className="mt-4 block">
                      <span className="text-[13px] font-medium text-ink-soft">{channel === "phone" ? tr("Moroccan mobile number") : tr("Email address")}</span>
                      <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 transition-shadow focus-within:border-majorelle-bright/70 focus-within:ring-4 focus-within:ring-majorelle/25">
                        {channel === "phone" && <span dir="ltr" className="shrink-0 text-[16px] font-semibold text-ink-soft">🇲🇦 +212</span>}
                        <input autoFocus dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} inputMode={channel === "phone" ? "tel" : "email"} autoComplete={channel === "phone" ? "tel" : "email"} placeholder={channel === "phone" ? "6 / 7 12 34 56 78" : tr("you@example.com")} className="w-full min-w-0 bg-transparent py-3.5 text-[17px] outline-none placeholder:text-ink-soft/50 rtl:text-end" onKeyDown={(e) => e.key === "Enter" && valid && sendCode()} />
                      </div>
                    </label>
                    {!err && <FieldHint check={check} />}
                    {err && <ErrLine text={tr(err)} />}
                    <PrimaryButton className="mt-4" disabled={!valid || busy} onClick={sendCode}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4 rtl:rotate-180" />}{tr("Send me a code")}</PrimaryButton>
                    {!(kind === "elder" && elderToken) && <button disabled={!valid} onClick={() => { setStep("pin"); setPin(""); setErr(""); }} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[14px] font-semibold text-ink-soft hover:text-ink disabled:opacity-40"><KeyRound className="size-4" />{tr("I already have a PIN")}</button>}
                  </>
                )}

                {step === "code" && (
                  <>
                    <h1 className="text-[28px] font-semibold tracking-[-0.045em]">{tr("Enter the code")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Sent to")} <b dir="ltr" className="text-ink">{sentTo}</b>{tr(". Valid 5 minutes.")}</p>
                    <Countdown from={sentAt} />
                    {channel === "phone" && !preview && !sentTo.includes("@") && <SmsDelivery key={sentAt} target={target} sentAt={sentAt} onEmail={() => { setChannel("email"); setTarget(""); setCode(""); setErr(""); setStep("enter"); }} />}
                    {preview && <PreviewBubble p={preview} />}
                    <OtpInput value={code} onChange={(v) => { setCode(v); setErr(""); }} disabled={busy} />
                    {err && <ErrLine text={tr(err)} center />}
                    <button onClick={sendCode} disabled={busy} className="press mt-5 w-full text-center text-[14px] font-semibold text-majorelle-bright disabled:opacity-40">{tr("Send a new code")}</button>
                  </>
                )}

                {step === "profile" && (
                  <>
                    <h1 className="text-[28px] font-semibold tracking-[-0.045em]">{tr(kind === "elder" && elderToken ? "Create the elder's karné" : "Create your account")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Verified ✓ {v0}. Choose your name and a 4-digit PIN.", { v0: sentTo })}</p>
                    <input className={cn(inputCls, "mt-5")} placeholder={tr("Your full name")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                    {kind === "elder" && elderToken && <input className={cn(inputCls, "mt-3")} placeholder={tr("Your relationship to {v0} (optional, e.g. son)", { v0: elderName.trim() })} value={relationship} onChange={(e) => setRelationship(e.target.value)} maxLength={30} />}
                    {role === "customer" && kind === "personal" && waAvailable && <>
                      <p className="mt-5 text-[13px] font-medium text-ink-soft">{tr("How will you confirm purchases at the shop?")}</p>
                      <ConfirmChoice value={wantWa} onChange={setWantWa} waAvailable={waAvailable} off={{ title: tr("In the app"), sub: tr("You sign each line on your phone with your PIN or fingerprint.") }} />
                    </>}
                    <p className="mt-5 text-[13px] font-medium text-ink-soft">{tr("Your PIN (to sign in and approve receipts)")}</p>
                    <PinPad value={pin} onChange={(v) => { setPin(v); setErr(""); }} />
                    {err && <ErrLine text={tr(err)} center />}
                    <PrimaryButton className="mt-5" disabled={name.trim().length < 2 || pin.length !== 4 || busy} onClick={signup}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{tr("Create my account")}</PrimaryButton>
                  </>
                )}

                {step === "wa" && (
                  <>
                    <span className="grid size-14 place-items-center rounded-2xl bg-[#25d366] text-[#052e16] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><MessageCircle className="size-7" /></span>
                    <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.045em]">{tr("Your WhatsApp for purchases")}</h1>
                    <p className="mt-1 mb-4 text-[14px] text-ink-soft">{tr("For each purchase you get a photo of the items, the total and a 4-digit PIN. Read the PIN to the shop to approve it.")}</p>
                    <WhatsappPinSetup defaultPhone={channel === "phone" ? target : ""} onDone={signedIn} onCancel={signedIn} cancelLabel="Do it later" />
                  </>
                )}

                {step === "pin" && <>
                  <PinStep title={tr("Enter your PIN")} sub={target} pin={pin} setPin={(v) => { setPin(v); setErr(""); }} err={err} busy={busy} />
                  <button type="button" disabled={busy} onClick={forgotPin} className="press mx-auto mt-3 block rounded-xl px-3 py-2 text-[14px] font-semibold text-majorelle underline-offset-4 hover:underline disabled:opacity-40">{tr("Forgot your PIN?")}</button>
                </>}
                {step === "newpin" && <PinStep title={tr("Choose a new PIN")} sub={tr("4 digits. You'll use it to sign in and to sign your lines.")} pin={pin} setPin={(v) => { setPin(v); setErr(""); }} err={err} busy={busy} />}

                {step === "open-shop" && (
                  <>
                    <span className="hero-saffron grid size-14 place-items-center rounded-2xl text-[#2a1200] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><Store className="size-7" /></span>
                    <h1 className="mt-4 text-[28px] font-semibold tracking-[-0.045em]">{tr("Open your shop")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Your customers will see this name on their karné and receipts.")}</p>
                    <label className="mt-5 block"><span className="text-[13px] font-medium text-ink-soft">{tr("Shop name")}</span>
                      <input className={cn(inputCls, "mt-1.5")} placeholder={tr("e.g. Hanout Al Baraka")} value={shopName} onChange={(e) => setShopName(e.target.value)} maxLength={40} autoFocus /></label>
                    <label className="mt-3 block"><span className="text-[13px] font-medium text-ink-soft">{tr("City / neighbourhood")}</span>
                      <input className={cn(inputCls, "mt-1.5")} placeholder={tr("e.g. Fès · Bab Ftouh")} value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} /></label>
                    <label className="mt-3 block"><span className="text-[13px] font-medium text-ink-soft">{tr("Your name")}</span>
                      <input className={cn(inputCls, "mt-1.5")} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" /></label>
                    {err && <ErrLine text={tr(err)} center />}
                    <PrimaryButton className="mt-5" disabled={shopName.trim().length < 2 || busy} onClick={openShop}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Store className="size-4" />}{tr("Open my shop")}</PrimaryButton>
                  </>
                )}

                {step === "fp-offer" && fpDest && (
                  <div className="text-center">
                    <span className="mx-auto grid size-20 place-items-center rounded-[28px] bg-[#5cf0c8]/15 text-[#5cf0c8]"><Fingerprint className="size-11" /></span>
                    <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-[-0.04em]">{tr("Sign in with your fingerprint next time?")}</h1>
                    <p className="mx-auto mt-2 max-w-sm text-[15px] text-ink-soft">{tr("One touch instead of a code and your PIN. Your fingerprint never leaves this phone.")}</p>
                    {err && <p role="alert" className="mt-3 text-[13px] text-stamp">{tr(err)}</p>}
                    <PrimaryButton className="mt-6" disabled={busy} onClick={turnOnFingerprint}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Fingerprint className="size-4" />}{tr("Use my fingerprint")}</PrimaryButton>
                    <button type="button" onClick={() => { declineFp(fpDest.uid); done(fpDest.dest); }} disabled={busy} className="press mt-3 w-full rounded-2xl py-3 text-[15px] font-semibold text-ink-soft hover:text-ink">{tr("Not now")}</button>
                  </div>
                )}

                {step === "admin" && (
                  <>
                    <span className="hero-zellige grid size-14 place-items-center rounded-2xl text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><ShieldCheck className="size-7" /></span>
                    <h1 className="mt-4 text-[28px] font-semibold tracking-[-0.045em]">{tr("Admin console")}</h1>
                    <p className="mt-1 text-[14px] text-ink-soft">{tr("Shop owners only: sign in to your shop, then enter the console code you set in the shop app (Growth tab).")}</p>
                    <input type="password" className={cn(inputCls, "mt-5")} placeholder={tr("Admin code")} value={adminCode} onChange={(e) => { setAdminCode(e.target.value); setErr(""); }} autoComplete="current-password" autoFocus onKeyDown={(e) => e.key === "Enter" && adminCode.length >= 6 && adminLogin()} />
                    {err && <ErrLine text={tr(err)} center />}
                    <PrimaryButton className="mt-4" disabled={adminCode.length < 6 || busy} onClick={adminLogin}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4 rtl:rotate-180" />}{tr("Sign in")}</PrimaryButton>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
          {step === "roles" && <div className="mt-8 flex justify-center"><InstallApp /></div>}
        </main>
      </div>
    </div>
  );
}

function Speech({ text, big }: { text: string; big?: boolean }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.p key={text} aria-live="polite" initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease }}
        className={cn("glass relative rounded-[20px] px-4 py-3 font-medium leading-snug", big ? "max-w-[360px] text-[16px]" : "mb-3 min-w-0 flex-1 rounded-es-md text-[14px]")}>
        {text}
      </motion.p>
    </AnimatePresence>
  );
}

function ErrLine({ text, center }: { text: string; center?: boolean }) {
  return <motion.p role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -6, 6, -4, 0] }} transition={{ duration: 0.35 }} className={cn("mt-3 rounded-xl bg-stamp-soft px-3 py-2 text-[13px] font-medium text-stamp-deep", center && "text-center")}>{text}</motion.p>;
}

/** LED clock in the corner of the sign-in stage. */
function Clock() {
  const now = useNow(15000);
  const d = new Date(now);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return <DotMatrix text={`${hh}:${mm}`} dot={4} gap={1.2} color="#ffd28a" ariaLabel={`${hh}:${mm}`} className="text-[34px] font-semibold" />;
}

/**
 * Live delivery state of a sign-in SMS (textbee reports when the carrier confirms it). Some numbers never get our
 * SMS (a network or the phone blocks it), so after 20 s without a delivery report we offer the code by email.
 */
function SmsDelivery({ target, sentAt, onEmail }: { target: string; sentAt: number; onEmail: () => void }) {
  const tr = useT();
  const now = useNow(1000);
  const [state, setState] = useState<"delivered" | "sent" | "queued" | "failed" | "unknown">("unknown");
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const r = await api<{ state: typeof state }>("/api/auth/sms-status", { target });
      if (stop) return;
      if (r.ok && r.state) setState(r.state);
      if (!(r.ok && (r.state === "delivered" || r.state === "failed")) && Date.now() - sentAt < 90_000) setTimeout(tick, 3000);
    };
    const t = setTimeout(tick, 2000);
    return () => { stop = true; clearTimeout(t); };
  }, [target, sentAt]);
  const late = now - sentAt > 20_000;
  if (state === "delivered") return <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-mint"><CircleCheck className="size-4" />{tr("SMS delivered to your phone")}</p>;
  if (state !== "failed" && !late) return <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-ink-soft"><LoaderCircle className="size-4 animate-spin" />{tr("Sending the SMS…")}</p>;
  return (
    <div className="mt-3 rounded-2xl border border-saffron/30 bg-saffron/10 p-3 text-[13px]">
      <p className="font-medium">{tr(state === "failed" ? "The SMS couldn't be delivered to this number." : "No SMS yet? Some networks block our messages.")}</p>
      <button type="button" onClick={onEmail} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 font-semibold"><Mail className="size-4" />{tr("Get the code by email instead")}</button>
    </div>
  );
}

/** Time left on the one-time code, as LED digits. */
function Countdown({ from }: { from: number }) {
  const tr = useT();
  const now = useNow(1000);
  const left = Math.max(0, 300 - Math.floor((now - from) / 1000));
  const txt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <p className="mt-3 flex items-center gap-2 text-[12px] font-medium text-ink-soft">
      {tr("Code expires in")}
      <DotMatrix text={txt} dot={2} gap={1} color={left < 60 ? "#ff9a90" : "#5cf0c8"} ariaLabel={txt} className="text-[15px] font-semibold" />
    </p>
  );
}

function PinStep({ title, sub, pin, setPin, err, busy, avatar }: { title: string; sub: string; pin: string; setPin: (v: string) => void; err: string; busy: boolean; avatar?: ReactNode }) {
  const tr = useT();
  return (
    <div className="flex flex-col items-center text-center">
      {avatar ?? <span className="grid size-16 place-items-center rounded-2xl bg-majorelle-soft text-majorelle-bright"><KeyRound className="size-7" /></span>}
      <h1 className="mt-4 text-[24px] font-semibold tracking-[-0.04em]">{tr(title)}</h1>
      <p dir="auto" className="text-[14px] text-ink-soft">{tr(sub)}</p>
      <div className="w-full"><PinPad value={pin} onChange={setPin} disabled={busy} error={!!err} /></div>
      <AnimatePresence>{err && <motion.p role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -6, 6, -4, 0] }} exit={{ opacity: 0 }} className="mt-4 text-[13px] font-medium text-stamp-deep">{tr(err)}</motion.p>}</AnimatePresence>
    </div>
  );
}

/** Six LED cells, paste-friendly, numeric keyboard, auto-advance. */
export function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const tr = useT();
  const { lang } = useLang();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div dir="ltr" role="group" lang={lang} className="relative mt-5 grid w-full grid-cols-6 gap-2" aria-label={tr("Verification code")}>
      {Array.from({ length: 6 }).map((_, i) => (
        <span key={i} className={cn("grid h-16 place-items-center rounded-2xl border bg-white/[0.04] transition-[border-color,box-shadow] duration-200", value.length === i ? "border-majorelle-bright shadow-[0_0_0_4px_rgb(91_75_255/0.3)]" : value[i] ? "border-mint/50" : "border-white/10")}>
          {value[i] ? (
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", duration: 0.35, bounce: 0.4 }}>
              <DotMatrix text={value[i]} dot={3} gap={1} color="#5cf0c8" ariaLabel={value[i]} className="text-[26px] font-semibold" />
            </motion.span>
          ) : value.length === i ? <span className="h-6 w-0.5 animate-pulse rounded-full bg-majorelle-bright" /> : null}
        </span>
      ))}
      <input ref={ref} value={value} disabled={disabled} onChange={(e) => onChange(digitsOnly(e.target.value).slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="absolute inset-0 opacity-0" aria-label={tr("6-digit code")} />
    </div>
  );
}

/** Simulated delivery (SMS always; email only when no email service is configured). */
export function PreviewBubble({ p }: { p: Preview }) {
  const tr = useT();
  return (
    <motion.div initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 28 }} className="mt-4 rounded-2xl rounded-ss-md border border-mint/25 bg-mint-soft p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mint-deep">
        {p.channel === "sms" ? <MessageSquareText className="size-3.5" /> : <Mail className="size-3.5" />}
        {p.channel === "sms" ? tr("SMS to {v0} · simulated", { v0: p.to }) : tr("Email to {v0} · preview", { v0: p.to })}
      </p>
      <p className="mt-1.5 text-[14px] leading-snug">{tr(p.message)}</p>
    </motion.div>
  );
}

/** Two cards: the usual way (SMS code / in the app) or the WhatsApp photo receipt + 4-digit PIN. */
function ConfirmChoice({ value, onChange, waAvailable, off }: { value: boolean; onChange: (whatsapp: boolean) => void; waAvailable: boolean; off: { title: string; sub: string } }) {
  const tr = useT();
  const opts = [
    { wa: false, title: off.title, sub: off.sub, icon: <MessageSquareText className="size-5" /> },
    { wa: true, title: tr("WhatsApp photo receipt + 4-digit PIN"), sub: tr("Best for elders & visual confirmation: photos of the items, the total, and the PIN to read to the shop."), icon: <MessageCircle className="size-5" /> },
  ];
  return (
    <div role="radiogroup" aria-label={tr("How purchases are confirmed")} className="mt-2 grid gap-2">
      {opts.filter((o) => !o.wa || waAvailable).map((o) => (
        <button key={String(o.wa)} type="button" role="radio" aria-checked={value === o.wa} data-choice={o.wa ? "whatsapp" : "default"} onClick={() => onChange(o.wa)}
          className={cn("press flex items-start gap-3 rounded-2xl border p-3 text-start transition-colors", value === o.wa ? "border-mint/50 bg-mint/[0.08]" : "border-white/[0.08] bg-white/[0.03]")}>
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", o.wa ? "bg-[#25d366]/15 text-[#25d366]" : "bg-majorelle/20 text-majorelle-bright")}>{o.icon}</span>
          <span className="min-w-0 flex-1"><b className="block text-[14.5px] leading-snug">{o.title}</b><span className="block text-[12px] text-ink-soft">{o.sub}</span></span>
          {value === o.wa && <CircleCheck className="mt-1 size-5 shrink-0 text-mint" />}
        </button>
      ))}
    </div>
  );
}
