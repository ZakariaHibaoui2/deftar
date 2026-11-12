const { chromium } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const path of ["/m", "/c", "/ops", "/live"]) {
    const p = await b.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`http://10.126.156.67:3210${path}`);
    const ok = await p.waitForFunction(() => !document.querySelector(".animate-spin") && document.body.innerText.length > 200, null, { timeout: 15000 }).then(() => true).catch(() => false);
    console.log(path, ok ? "LOADED" : "STILL LOADING", errs.length ? errs[0] : "");
    await p.close();
  }
  await b.close();
})();
