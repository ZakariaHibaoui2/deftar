const { chromium, devices } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const B = "http://localhost:3210";
  const phone = await b.newContext({ ...devices["iPhone 14"] });
  const desk = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const shot = async (ctx, path, file, fn) => { const p = await ctx.newPage(); await p.goto(B + path); await p.waitForTimeout(2500); if (fn) await fn(p); await p.screenshot({ path: `tests/shots/ux-${file}.png` }); await p.close(); };
  await phone.addInitScript(() => localStorage.setItem("dafter-me", "c-fatima"));
  await shot(phone, "/m", "m-phone");
  await shot(phone, "/m", "m-phone-book", (p) => p.getByRole("button", { name: /Karné/ }).last().click().then(() => p.waitForTimeout(800)));
  await shot(phone, "/c", "c-phone");
  await shot(phone, "/m", "m-phone-add", (p) => p.getByRole("button", { name: /Add to the karné/ }).first().click().then(() => p.waitForTimeout(900)));
  await shot(desk, "/m", "m-desk");
  await shot(desk, "/m", "m-desk-collect", (p) => p.getByRole("button", { name: /Collect/ }).first().click().then(() => p.waitForTimeout(900)));
  await b.close();
})();
