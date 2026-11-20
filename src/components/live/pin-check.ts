"use client";

/**
 * "Confirm with your PIN": shown when the server answers needPin (a money-moving or account-changing action after a
 * fingerprint or code sign-in). The PIN is checked by /api/auth/step-up; the caller then retries its action once.
 * Plain DOM (like the log-out dialog) so every API call gets it without wiring.
 */
const COPY = {
  ar: { title: "أكّد بالكود السري", body: "هاد العملية كتحرّك الفلوس ولا كتبدّل الحساب. دخّل الكود السري ديالك (4 أرقام).", cancel: "لغي", ok: "أكّد", wrong: "الكود غالط" },
  fr: { title: "Confirmez avec votre PIN", body: "Cette action déplace de l'argent ou modifie le compte. Entrez votre PIN à 4 chiffres.", cancel: "Annuler", ok: "Confirmer", wrong: "PIN incorrect" },
  en: { title: "Confirm with your PIN", body: "This moves money or changes your account. Enter your 4-digit PIN.", cancel: "Cancel", ok: "Confirm", wrong: "Wrong PIN" },
} as const;

let pending: Promise<boolean> | null = null;

/** Asks for the PIN and confirms it with the server. Resolves true once confirmed, false if cancelled. */
export function confirmPin(): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  if (pending) return pending;
  const langAttr = document.documentElement.lang;
  const lang = langAttr === "fr" || langAttr === "en" ? langAttr : "ar";
  const t = COPY[lang];
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  pending = new Promise<boolean>((resolve) => {
    const back = document.createElement("div");
    back.setAttribute("style", "position:fixed;inset:0;z-index:2147483001;pointer-events:auto;display:flex;align-items:flex-end;justify-content:center;padding:12px;background:rgb(3 4 18 / .62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);" + (reduce ? "" : "animation:dfFade .18s ease-out;"));
    const box = document.createElement("form");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "df-pin-t");
    box.dir = lang === "ar" ? "rtl" : "ltr";
    box.setAttribute("style", "width:100%;max-width:380px;border-radius:28px;border:1px solid rgb(255 255 255 / .1);background:#11123a;color:#f6f1e6;padding:22px 20px 18px;box-shadow:0 30px 80px -30px rgb(0 0 0 / .8);font-family:inherit;" + (reduce ? "" : "animation:dfUp .28s cubic-bezier(.16,1,.3,1);"));
    box.innerHTML = `<style>@keyframes dfFade{from{opacity:0}}@keyframes dfUp{from{transform:translateY(24px);opacity:0}}@keyframes dfShake{20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
      .df-b{flex:1;border:0;border-radius:16px;padding:14px 12px;font:600 15px/1.2 inherit;cursor:pointer;transition:filter .15s}
      .df-b:hover{filter:brightness(1.12)}.df-b:focus-visible,.df-pin:focus-visible{outline:3px solid #5cf0c8;outline-offset:2px}.df-b:disabled{opacity:.5}</style>
      <p id="df-pin-t" style="margin:0;font-size:19px;font-weight:650"></p>
      <p id="df-pin-b" style="margin:6px 0 14px;font-size:14px;line-height:1.5;color:rgb(246 241 230 / .7)"></p>
      <input class="df-pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="4" dir="ltr" aria-labelledby="df-pin-t"
        style="display:block;width:100%;box-sizing:border-box;border-radius:16px;border:1px solid rgb(255 255 255 / .15);background:rgb(255 255 255 / .06);color:#f6f1e6;padding:14px;text-align:center;font:600 24px/1 inherit;letter-spacing:.6em" />
      <p id="df-pin-e" role="alert" style="margin:8px 0 0;min-height:18px;font-size:13px;color:#ff8a80"></p>
      <div style="display:flex;gap:10px;margin-top:10px"><button type="button" class="df-b" data-k="cancel" style="background:rgb(255 255 255 / .1);color:#f6f1e6"></button>
      <button type="submit" class="df-b" data-k="ok" style="background:linear-gradient(#7d6dff,#4a39f2);color:#fff"></button></div>`;
    (box.querySelector("#df-pin-t") as HTMLElement).textContent = t.title;
    (box.querySelector("#df-pin-b") as HTMLElement).textContent = t.body;
    const input = box.querySelector(".df-pin") as HTMLInputElement;
    const err = box.querySelector("#df-pin-e") as HTMLElement;
    const cancel = box.querySelector('[data-k="cancel"]') as HTMLButtonElement;
    const ok = box.querySelector('[data-k="ok"]') as HTMLButtonElement;
    cancel.textContent = t.cancel; ok.textContent = t.ok; ok.disabled = true;
    back.appendChild(box);
    for (const ev of ["pointerdown", "mousedown", "touchstart", "focusin"]) back.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(back);
    const prev = document.activeElement as HTMLElement | null;
    input.focus();

    const done = (v: boolean) => {
      document.removeEventListener("keydown", onKey, true);
      back.remove(); prev?.focus?.(); pending = null; resolve(v);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
    document.addEventListener("keydown", onKey, true);
    input.addEventListener("input", () => {
      input.value = input.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "").slice(0, 4);
      ok.disabled = input.value.length !== 4; err.textContent = "";
    });
    cancel.addEventListener("click", () => done(false));
    back.addEventListener("click", (e) => { if (e.target === back) done(false); });
    box.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (input.value.length !== 4) return;
      ok.disabled = true;
      try {
        const r = await fetch("/api/auth/step-up", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ pin: input.value }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) return done(true);
        err.textContent = j.error && r.status === 429 ? j.error : t.wrong;
      } catch { err.textContent = t.wrong; }
      input.value = ""; ok.disabled = true; input.focus();
      if (!reduce) { box.style.animation = "none"; void box.offsetWidth; box.style.animation = "dfShake .35s"; }
    });
  });
  return pending;
}
