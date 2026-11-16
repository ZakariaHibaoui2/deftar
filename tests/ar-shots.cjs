const { chromium, devices } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const B = "http://localhost:3210";
  const ph = await b.newContext({ ...devices["iPhone 14"] });
  await ph.addInitScript(() => localStorage.setItem("dafter-lang", "ar"));
  const p = await ph.newPage();
  await p.goto(B + "/m?demo=1"); await p.waitForTimeout(4000); await p.screenshot({ path: "tests/shots/ar-m.png" });
  await p.goto(B + "/c?as=c-fatima"); await p.waitForTimeout(4000); await p.screenshot({ path: "tests/shots/ar-c.png" });
  await p.goto(B + "/login"); await p.waitForTimeout(3000); await p.screenshot({ path: "tests/shots/ar-login.png" });
  const d = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await d.addInitScript(() => localStorage.setItem("dafter-lang", "ar"));
  await d.goto(B + "/live"); await d.waitForTimeout(7000); await d.screenshot({ path: "tests/shots/ar-live.png" });
  await b.close();
})();
