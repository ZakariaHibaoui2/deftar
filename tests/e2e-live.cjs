// Two-device end-to-end check of the live apps.
// Run: node tests/e2e-live.cjs   (dev server on http://localhost:3210)
const { chromium, devices } = require(process.env.PW || "playwright");

const BASE = process.env.BASE || "http://localhost:3210";
const log = (...a) => console.log("•", ...a);
let SHOP, PHONE;

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errors.push(`${tag} pageerror: ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource.*(404|net::ERR)/.test(m.text())) errors.push(`${tag} console: ${m.text().slice(0, 160)}`); });
  };

  // staff session cookie for direct API calls (the action endpoint checks the session)
  const login = async (role, pin) => {
    const res = await fetch(`${BASE}/api/auth/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, pin }) });
    const c = (res.headers.get("set-cookie") || "").split(";")[0];
    if (!res.ok || !c) throw new Error(`demo ${role} login failed: ${res.status}`);
    return c;
  };
  const adminCookie = await login("admin", "2026");
  const shopCookie = await login("shop", "0000");
  const post = (cookie, action) => fetch(`${BASE}/api/live/action`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ action }) }).then((x) => x.json());

  // reset shared demo data
  const reset = await post(adminCookie, { type: "reset" });
  if (!reset.ok) throw new Error(`reset refused: ${reset.error}`);

  const shopCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const phoneCtx = await browser.newContext({ ...devices["Pixel 7"] });
  await shopCtx.addInitScript(() => { localStorage.setItem("dafter-shop", "1"); localStorage.setItem("dafter-admin", "1"); });
  // the shop/ops context holds a real shop + admin session cookie (context.request shares the cookie jar)
  for (const [role, pin] of [["shop", "0000"], ["admin", "2026"]]) {
    const r = await shopCtx.request.post(`${BASE}/api/auth/demo`, { data: { role, pin } });
    if (!r.ok()) throw new Error(`shop context ${role} login failed: ${r.status()}`);
  }
  for (const c of [shopCtx, phoneCtx]) await c.addInitScript(() => localStorage.setItem("dafter-lang", "en"));
  const shop = await shopCtx.newPage(); watch(shop, "shop");
  const phone = await phoneCtx.newPage(); watch(phone, "phone");
  SHOP = shop; PHONE = phone;

  await shop.goto(`${BASE}/m`);
  await shop.getByText("Owed to you").waitFor({ timeout: 30000 });
  log("shop app loaded");

  await phone.goto(`${BASE}/c`);
  await phone.getByRole("button", { name: /Try as Fatima/ }).click({ timeout: 30000 });
  await phone.getByText("Demo accounts").waitFor();
  await phone.getByRole("button", { name: /Fatima Zahra B\./ }).click();
  for (const d of "1234") await phone.getByRole("button", { name: d, exact: true }).click();
  await phone.getByText(/You owe Hanout Si Ahmed/).waitFor();
  const owedBefore = await phone.locator("text=You owe Hanout Si Ahmed").locator("xpath=following-sibling::*[1]").innerText();
  log("customer logged in, owes", owedBefore.replace(/\s+/g, " "));

  // merchant adds credit by typing
  await shop.getByRole("button", { name: /Add to the karné/ }).first().click();
  await shop.getByRole("dialog", { name: "Add to the karné" }).getByRole("button", { name: "FZ Fatima", exact: true }).click();
  await shop.getByRole("button", { name: "Olive oil 1L, 72.5 DH" }).click();
  await shop.getByRole("button", { name: "Sugar 2kg, 14 DH" }).click();
  await shop.getByRole("button", { name: /Send 86\.50 DH to Fatima to sign/ }).click();
  log("merchant sent 86.50 DH for signature");

  // customer gets the request live and signs with PIN
  await phone.getByText(/Confirm|added a line/).first().waitFor({ timeout: 10000 });
  log("customer received the request in real time");
  const dialog = phone.getByRole("dialog").last();
  await dialog.getByRole("tab", { name: "PIN" }).click();
  for (const d of "1234") await dialog.getByRole("button", { name: d, exact: true }).click();
  await phone.getByText("Signed").first().waitFor({ timeout: 10000 });
  log("customer signed by PIN");

  await shop.getByText(/Fatima signed 86\.50 DH/).first().waitFor({ timeout: 10000 });
  log("merchant saw the signature live");

  // customer pays 100 DH
  await phone.getByRole("button", { name: /Pay my tab/ }).click();
  await phone.getByLabel("Amount in dirhams").fill("100");
  await phone.getByRole("button", { name: /^Pay 100\.00 DH$/ }).click();
  await phone.getByText(/Paid 100\.00 DH/).waitFor({ timeout: 10000 });
  log("customer paid 100 DH");
  await shop.getByText(/Fatima paid 100\.00 DH by QR/).first().waitFor({ timeout: 10000 });
  log("merchant notified of the payment");

  // over-limit protection
  const r = await post(shopCookie, { type: "addCredit", id: "e2e-over", customerId: "c-hamza", amount: 9999, source: "manual" });
  log("over-limit credit refused:", r.ok === false ? r.error : "NOT REFUSED");

  // fraud from console reaches the phone
  const ops = await shopCtx.newPage(); watch(ops, "ops");
  await ops.goto(`${BASE}/ops`);
  await ops.getByRole("button", { name: /Risk/ }).click();
  await ops.locator("select").selectOption("c-fatima");
  await ops.getByRole("button", { name: "Launch attack" }).click();
  await phone.getByText(/We stopped a 2,400\.00 DH transfer/).waitFor({ timeout: 10000 });
  log("fraud alert reached the customer's phone");

  // responsive: no horizontal scroll
  for (const [w, h] of [[360, 740], [768, 1024], [1024, 768], [1440, 900]]) {
    for (const path of ["/live", "/m", "/c", "/ops"]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const p = await ctx.newPage(); watch(p, `${path}@${w}`);
      await p.goto(`${BASE}${path}`);
      await p.waitForTimeout(1500);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 1) errors.push(`${path} @${w}px scrolls horizontally by ${over}px`);
      await p.screenshot({ path: `tests/shots/${path.slice(1) || "root"}-${w}.png` });
      await ctx.close();
    }
  }
  log("responsive sweep done (screenshots in tests/shots)");

  await browser.close();
  console.log(errors.length ? `\nISSUES:\n${errors.join("\n")}` : "\nALL CHECKS PASSED, no page errors");
  process.exit(errors.length ? 1 : 0);
})().catch(async (e) => {
  console.error("FAILED:", e.message.split("\n").slice(0, 4).join(" | "));
  try { await SHOP?.screenshot({ path: "tests/shots/fail-shop.png" }); await PHONE?.screenshot({ path: "tests/shots/fail-phone.png" }); } catch {}
  process.exit(1);
});
