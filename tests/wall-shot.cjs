const { chromium } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const [w, h] of [[1440, 900], [1920, 1080]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://10.126.156.67:3210/live");
    await p.waitForTimeout(7000);
    await p.screenshot({ path: `tests/shots/wall-${w}.png`, fullPage: true });
    console.log(w, "frames:", await p.locator("iframe").count(), "errors:", errs.length);
    await p.close();
  }
  const m = await b.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto("http://10.126.156.67:3210/live"); await m.waitForTimeout(3000);
  console.log("phone frames:", await m.locator("iframe").count());
  await b.close();
})();
