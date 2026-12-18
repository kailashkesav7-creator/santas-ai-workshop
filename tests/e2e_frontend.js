// Browser E2E with Playwright. Serves ./frontend statically; every /api/* call is aborted, which proves the
// creator, reveal and the exact greeting all work with the backend DOWN.
// Run: PW=$(npm root -g)/@playwright/mcp/node_modules/playwright-core node tests/e2e_frontend.js
const { chromium } = require(process.env.PW || "playwright-core");
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..", "frontend"), types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((q, r) => { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); r.end(d); } }); });
const EXPECTED = (n) => `Hello, ${n}!\n\nWishing you a Merry Christmas! 🎄\n\nI know we don't really know each other, but since you've been assigned as my Secret Santa, I've genuinely enjoyed the opportunity to put together this little surprise for you.\n\nMay you always spread kindness and love wherever you go. I hope life brings you endless happiness, beautiful memories, and countless reasons to smile.\n\nWishing you a wonderful Christmas and a Happy New Year! ❤️`;
const ok = (m) => console.log("ok  " + m);

(async () => {
  await new Promise((r) => server.listen(0, r)); const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const [label, vp] of [["desktop", { width: 1280, height: 800 }], ["mobile", { width: 375, height: 700 }]]) {
    const ctx = await browser.newContext({ viewport: vp, acceptDownloads: true }), page = await ctx.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text()) && errors.push(m.text()));
    await page.route("**/api/**", (r) => r.abort());
    await page.goto(url);
    // 1. opening screen text + validation
    assert.match(await page.textContent("h1"), /Welcome to Santa's AI Workshop!/); assert.strictEqual(await page.getAttribute("#name-input", "placeholder"), "Enter your name...");
    assert.match(await page.textContent("#screen-name .btn"), /LET'S GO! 🎅/);
    await page.click("#screen-name .btn"); assert.match(await page.textContent("#name-error"), /Please enter a name/);
    await page.fill("#name-input", "   "); await page.click("#screen-name .btn"); assert.match(await page.textContent("#name-error"), /Please enter/);
    assert.strictEqual(await page.getAttribute("#name-input", "maxlength"), "24"); ok(label + ": name validation (empty / whitespace / maxlength 24)");
    // 2. hostile name: escaped, trimmed
    const hostile = `  <img src=x onerror=__pwned=1>Kesh  `; await page.fill("#name-input", hostile); await page.click("#screen-name .btn");
    const welcome = await page.textContent("#welcome-text"); assert.match(welcome, /^Ho Ho Ho, .+! Santa has been expecting you!$/); assert.ok(!welcome.includes("<") && !welcome.includes(">"));
    assert.strictEqual(await page.evaluate(() => window.__pwned), undefined); assert.strictEqual(await page.locator("#welcome-text img").count(), 0); ok(label + ": personalised welcome; HTML in name not executed");
    // clean name for the rest
    await page.goto(url); await page.fill("#name-input", "Kesh"); await page.click("#screen-name .btn");
    assert.strictEqual(await page.textContent("#welcome-text"), "Ho Ho Ho, Kesh! Santa has been expecting you!");
    await page.click("#enter-workshop"); await page.waitForSelector("#screen-workshop.active"); ok(label + ": enter workshop");
    // 3. layered outfit changes (no network needed)
    const layer = (n) => page.innerHTML(`#stage [data-layer="${n}"]`);
    const before = { cl: await layer("clothing"), hw: await layer("headwear") };
    await page.click('.opt:has-text("Santa hat")'); const afterHat = await layer("headwear"); assert.notStrictEqual(afterHat, before.hw); assert.strictEqual(await layer("clothing"), before.cl);
    await page.click(".tab:has-text('Clothing')"); await page.click('.opt:has-text("Elf suit")'); assert.notStrictEqual(await layer("clothing"), before.cl); assert.strictEqual(await layer("headwear"), afterHat);
    await page.click(".tab:has-text('Accessories')"); await page.click('.opt:has-text("Glasses")'); await page.click('.opt:has-text("Sunglasses")');
    assert.strictEqual(await page.locator('.opt[aria-pressed="true"]').count(), 1); ok(label + ": layers swap independently; glasses/sunglasses exclusive");
    // reset / random
    await page.click("#btn-reset"); assert.strictEqual(await layer("headwear"), ""); assert.strictEqual(await layer("clothing"), before.cl); await page.click("#btn-random");
    assert.notStrictEqual(await layer("headwear"), ""); ok(label + ": reset and random work");
    // 4. elf chat with backend down => friendly in-character message, no stack trace
    await page.fill("#chat-input", "What do you think of my outfit?"); await page.click("#chat-form button"); await page.waitForFunction(() => document.querySelectorAll(".msg.elf").length >= 2 && !document.querySelector(".msg.elf:last-child").textContent.includes("…"));
    const reply = await page.textContent(".msg.elf:last-child"); assert.ok(reply.length > 10 && !/Error|undefined|TypeError|fetch/i.test(reply)); ok(label + ": elf chat degrades gracefully when backend is down");
    // set a known outfit, finish -> fallback reveal
    await page.click("#btn-reset"); await page.click(".tab:has-text('Headwear')"); await page.click('.opt:has-text("Reindeer antlers")');
    await page.click("#btn-finish"); await page.waitForSelector("#screen-reveal.active", { timeout: 10000 });
    for (const id of ["r-name", "r-title", "r-personality", "r-ability", "r-destiny"]) assert.ok((await page.textContent("#" + id)).length > 3);
    assert.match(await page.textContent("#r-chaos"), /^\d{1,3}\/100$/); assert.ok((await page.innerHTML("#reveal-avatar")).includes('data-layer="headwear"')); ok(label + ": reveal works with Gemini/back-end unavailable (fallback profile)");
    // 5. final greeting, exact
    await page.click("#btn-to-greeting"); await page.waitForSelector("#final-controls.in", { timeout: 15000 });
    const paras = await page.$$eval("#letter-text p", (ps) => ps.map((p) => p.textContent)); assert.strictEqual(paras.join("\n\n"), EXPECTED("Kesh"));
    assert.strictEqual(await page.textContent("#letter-attrib"), "Made with ❤️ by your Secret Santa");
    assert.strictEqual(await page.$$eval("#letter-text p", (ps) => ps.every((p) => p.classList.contains("in"))), true); ok(label + ": final greeting EXACT, name substituted, fully visible, attribution present");
    // download
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#btn-download")]); assert.match(dl.suggestedFilename(), /\.png$/);
    const p = await dl.path(); assert.ok(fs.statSync(p).size > 5000); ok(label + ": card download produces a PNG");
    // mobile overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2); assert.ok(!overflow, "horizontal overflow"); ok(label + ": no horizontal overflow");
    // replay flows
    await page.click("#btn-another"); await page.waitForSelector("#screen-workshop.active"); assert.strictEqual(await layer("headwear"), ""); ok(label + ": create another character");
    await page.click("#btn-finish"); await page.waitForSelector("#screen-reveal.active", { timeout: 10000 }); await page.click("#btn-to-greeting"); await page.waitForSelector("#final-controls.in", { timeout: 15000 });
    await page.click("#btn-again"); await page.waitForSelector("#screen-name.active"); assert.strictEqual(await page.inputValue("#name-input"), ""); ok(label + ": play again clears name");
    if (label === "mobile") await page.screenshot({ path: "/tmp/mobile-name.png" });
    assert.deepStrictEqual(errors, [], "console/page errors: " + errors.join(" | ")); ok(label + ": no JS errors");
    await ctx.close();
  }
  await browser.close(); server.close(); console.log("E2E PASSED");
})().catch((e) => { console.error("E2E FAILED:", e.message); process.exit(1); });
