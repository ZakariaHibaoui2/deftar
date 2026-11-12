const { chromium } = require(process.env.PW);
(async () => {
  const b = await chromium.launch({ channel: "chrome", args: ["--disable-webgl", "--disable-3d-apis", "--disable-gpu"] });
  const p = await b.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://10.126.156.67:3210/live");
  await p.waitForTimeout(4000);
  const links = await p.getByRole("link", { name: /Open here/ }).count();
  console.log("no-WebGL /live: app links =", links, "| uncaught errors =", errs.length);
  await b.close();
})();
