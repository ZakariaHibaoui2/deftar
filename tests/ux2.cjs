const { chromium, devices } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ ...devices["iPhone 14"] });
  const p = await ctx.newPage();
  await p.goto("http://localhost:3210/m"); await p.waitForTimeout(2500);
  await p.getByRole("button", { name: /Karné/ }).last().click(); await p.waitForTimeout(900);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500);
  await p.screenshot({ path: "tests/shots/ux2-book.png" });
  const c = await ctx.newPage();
  await c.goto("http://localhost:3210/c?as=c-omar"); await c.waitForTimeout(2500);
  await c.screenshot({ path: "tests/shots/ux2-settled.png" });
  await b.close();
})();
