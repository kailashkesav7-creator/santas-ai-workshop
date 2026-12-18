// Run: node tests/test_frontend.js
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const fe = (f) => fs.readFileSync(path.join(__dirname, "..", "frontend", f), "utf8");
function load(file, extra = {}) { const ctx = { ...extra }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fe(file), ctx); return ctx; }

// --- exact greeting ---
const EXPECTED = (n) => `Hello, ${n}!

Wishing you a Merry Christmas! 🎄

I know we don't really know each other, but since you've been assigned as my Secret Santa, I've genuinely enjoyed the opportunity to put together this little surprise for you.

May you always spread kindness and love wherever you go. I hope life brings you endless happiness, beautiful memories, and countless reasons to smile.

Wishing you a wonderful Christmas and a Happy New Year! ❤️`;
const { Greeting } = load("greeting.js");
for (const n of ["Kesh", "Santa's Helper", "$&", "$1 \\n", "A".repeat(24), "😀 Mia"]) assert.strictEqual(Greeting.greetingText(n), EXPECTED(n), "greeting mismatch for " + n);
assert.strictEqual(Greeting.greetingParagraphs("X").length, 5);
assert.strictEqual(Greeting.ATTRIBUTION, "Made with ❤️ by your Secret Santa");
assert.ok(Object.isFrozen(Greeting));
// compare against the user's original brief when it is available
const brief = "/mnt/user-data/uploads/c6a69c4d-attachment.txt";
if (fs.existsSync(brief)) {
  const m = fs.readFileSync(brief, "utf8").match(/Display this message EXACTLY as written below:\s*\n\s*"([\s\S]*?)"\s*\n\s*###/);
  assert.ok(m, "could not locate greeting in brief");
  assert.strictEqual(Greeting.greetingText("[THE NAME THEY HAVE ENTERED]"), m[1].replace(/\r\n/g, "\n"), "differs from brief");
  console.log("ok  greeting identical to the brief");
}
console.log("ok  greeting exact + name substitution (incl. special chars)");

// --- greeting must never come from the network/AI: script.js has no greeting text or fetch to it ---
const script = fe("script.js");
assert.ok(!script.includes("Wishing you a Merry Christmas"), "greeting text must live only in greeting.js");
assert.ok(!/innerHTML\s*=\s*[^;]*(name|profile|text|reply)/i.test(script.replace(/AV\.render\([^)]*\)/g, "")), "innerHTML must not receive visitor/AI text");
console.log("ok  greeting is not in script.js; no innerHTML with visitor text");

// --- avatar layers ---
const ctx = load("avatar.js"); const A = ctx.Avatar; const C = load("catalog.js").CATALOG;
const base = A.render({});
for (const l of A.layerNames) assert.ok(base.includes(`data-layer="${l}"`), "missing layer " + l);
let count = 0;
for (const [cat, v] of Object.entries(C.categories)) for (const it of v.items) {
  const o = { accessories: [] }; if (cat === "accessories") o.accessories = [it.id]; else o[cat] = it.id;
  const svg = A.render(o); assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"), it.id);
  if (cat !== "backgrounds") assert.notStrictEqual(svg, base, it.id + " renders nothing"); count++;
}
// layers are independent: changing hat leaves other layers identical
const grp = (svg, n) => svg.split(`data-layer="${n}"`)[1].split("<g data-layer")[0];
const s1 = A.render({ headwear: "santa_hat", clothing: "elf_suit" }), s2 = A.render({ headwear: "antlers", clothing: "elf_suit" });
assert.strictEqual(grp(s1, "clothing"), grp(s2, "clothing")); assert.notStrictEqual(grp(s1, "headwear"), grp(s2, "headwear"));
// hostile ids never reach the markup
assert.ok(!A.render({ headwear: "<script>alert(1)</script>", accessories: ["<img onerror=x>"] }).includes("script"));
assert.ok(!A.render({ headwear: "__proto__", clothing: "constructor" }).includes("undefined"));
console.log(`ok  avatar: all ${count} catalogue items render as separate layers; hostile ids ignored`);
console.log("ALL FRONTEND TESTS PASSED");
