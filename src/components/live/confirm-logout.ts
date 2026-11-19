"use client";

/**
 * "Log out of Deftar?" before any sign-out, so a mistaken tap on the header's log-out button
 * (it looks like a back arrow on phones) never signs anyone out. Plain DOM so every log-out button
 * gets it without wiring: Escape, a tap outside and "Stay" cancel; focus starts on "Stay".
 */
const COPY = {
  ar: { title: "متأكد بغيتي تخرج؟", body: "باش ترجع، غادي تحتاج البصمة ولا النمرة والكود السري.", stay: "لا", out: "إيه، خروج" },
  fr: { title: "Voulez-vous vraiment vous déconnecter ?", body: "Pour revenir, il faudra votre empreinte, ou votre téléphone et votre PIN.", stay: "Non", out: "Oui, se déconnecter" },
  en: { title: "Are you sure you want to log out?", body: "To come back, you'll need your fingerprint, or your phone and PIN.", stay: "No", out: "Yes, log out" },
} as const;

let open: Promise<boolean> | null = null;

type Copy = { title: string; body: string; stay: string; out: string };

export function confirmLogout(): Promise<boolean> {
  return confirmDialog(COPY);
}

/** The same Yes / No dialog for any serious step (e.g. deleting an account), in the page's language. */
export function confirmDialog(copy: Record<"ar" | "fr" | "en", Copy>): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(true);
  if (open) return open;
  const langAttr = document.documentElement.lang;
  const lang = langAttr === "fr" || langAttr === "en" ? langAttr : "ar";
  const t = copy[lang];
  const rtl = lang === "ar";
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  open = new Promise<boolean>((resolve) => {
    const back = document.createElement("div");
    back.setAttribute("style", "position:fixed;inset:0;z-index:2147483000;pointer-events:auto;display:flex;align-items:flex-end;justify-content:center;padding:12px;background:rgb(3 4 18 / .62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);" + (reduce ? "" : "animation:dfFade .18s ease-out;"));
    const box = document.createElement("div");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "df-lo-t");
    box.setAttribute("aria-describedby", "df-lo-b");
    box.dir = rtl ? "rtl" : "ltr";
    box.setAttribute("style", "width:100%;max-width:380px;border-radius:28px;border:1px solid rgb(255 255 255 / .1);background:#11123a;color:#f6f1e6;padding:22px 20px 18px;box-shadow:0 30px 80px -30px rgb(0 0 0 / .8);font-family:inherit;" + (reduce ? "" : "animation:dfUp .28s cubic-bezier(.16,1,.3,1);"));
    box.innerHTML = `<style>@keyframes dfFade{from{opacity:0}}@keyframes dfUp{from{transform:translateY(24px);opacity:0}}
      .df-b{flex:1;border:0;border-radius:16px;padding:14px 12px;font:600 15px/1.2 inherit;cursor:pointer;transition:filter .15s}
      .df-b:hover{filter:brightness(1.12)}.df-b:focus-visible{outline:3px solid #5cf0c8;outline-offset:2px}</style>
      <p id="df-lo-t" style="margin:0;font-size:19px;font-weight:650;letter-spacing:-0.01em"></p>
      <p id="df-lo-b" style="margin:6px 0 18px;font-size:14px;line-height:1.5;color:rgb(246 241 230 / .7)"></p>
      <div style="display:flex;gap:10px"><button type="button" class="df-b" data-k="stay" style="background:rgb(255 255 255 / .1);color:#f6f1e6"></button>
      <button type="button" class="df-b" data-k="out" style="background:#ff5a4e;color:#fff"></button></div>`;
    (box.querySelector("#df-lo-t") as HTMLElement).textContent = t.title;
    (box.querySelector("#df-lo-b") as HTMLElement).textContent = t.body;
    const stay = box.querySelector('[data-k="stay"]') as HTMLButtonElement;
    const out = box.querySelector('[data-k="out"]') as HTMLButtonElement;
    stay.textContent = t.stay;
    out.textContent = t.out;
    back.appendChild(box);
    // opened over a sheet (Radix/vaul): that sheet makes the page unclickable and closes on outside taps, so this
    // dialog takes pointer events back and keeps its own taps and focus from reaching the sheet underneath
    for (const ev of ["pointerdown", "mousedown", "touchstart", "focusin"]) back.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(back);
    const prev = document.activeElement as HTMLElement | null;
    stay.focus();

    const done = (v: boolean) => {
      document.removeEventListener("keydown", onKey, true);
      back.remove();
      prev?.focus?.();
      open = null;
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); done(false); }
      if (e.key === "Tab") { e.preventDefault(); (document.activeElement === stay ? out : stay).focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("click", (e) => { if (e.target === back) done(false); });
    stay.addEventListener("click", () => done(false));
    out.addEventListener("click", () => done(true));
  });
  return open;
}
