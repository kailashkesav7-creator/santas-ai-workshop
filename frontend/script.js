/* Santa's AI Workshop - game state, character creator, screens, effects.
   All visitor text is inserted with textContent (never innerHTML). The avatar markup is built
   only from fixed strings keyed by catalogue ids. The Secret Santa greeting comes from greeting.js. */
(function () {
  "use strict";
  var C = window.CATALOG, CFG = window.CONFIG, G = window.Greeting, AV = window.Avatar;
  var $ = function (id) { return document.getElementById(id); };
  var ORDER = ["headwear", "clothing", "accessories", "footwear", "backgrounds"];
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function defaultOutfit() { return { headwear: null, clothing: null, footwear: null, backgrounds: "north_pole", accessories: [] }; }
  var state = { name: "", outfit: defaultOutfit(), cat: "headwear", session: null, frozen: false, recIdx: 0, busy: false, profile: null, welcomeTimer: null };

  // ---------- utils ----------
  function safeGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function safeDel(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  function pickRand(a) { return a[Math.floor(Math.random() * a.length)]; }
  function itemOf(cat, id) { var l = C.categories[cat].items; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function cleanName(raw) {
    var s = String(raw || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    return s;
  }
  var toastTimer;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200); }
  function show(id) {
    clearTimeout(state.welcomeTimer);
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    var el = $(id); el.classList.add("active"); window.scrollTo(0, 0);
  }
  function cloneOutfit(o) { return { headwear: o.headwear, clothing: o.clothing, footwear: o.footwear, backgrounds: o.backgrounds, accessories: o.accessories.slice() }; }
  function sanitizeOutfit(o) {
    var out = defaultOutfit(); if (!o || typeof o !== "object") return out;
    ["headwear", "clothing", "footwear", "backgrounds"].forEach(function (c) { if (o[c] && itemOf(c, o[c])) out[c] = o[c]; });
    (Array.isArray(o.accessories) ? o.accessories : []).forEach(function (a) { if (itemOf("accessories", a) && out.accessories.indexOf(a) < 0) out.accessories.push(a); });
    return out;
  }

  // ---------- snow & confetti ----------
  (function snow() {
    var cv = $("snow"), cx = cv.getContext("2d"), flakes = [], W = 0, H = 0;
    function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; var n = Math.min(120, Math.floor(W / 9)); while (flakes.length < n) flakes.push(mk(true)); flakes.length = n; }
    function mk(r) { return { x: Math.random() * W, y: r ? Math.random() * H : -8, r: 1 + Math.random() * 3, v: 0.5 + Math.random() * 1.4, d: Math.random() * Math.PI * 2 }; }
    function tick() {
      if (!document.hidden) {
        cx.clearRect(0, 0, W, H); cx.fillStyle = "rgba(255,255,255,.85)"; cx.beginPath();
        flakes.forEach(function (f) { f.y += f.v; f.d += 0.015; f.x += Math.sin(f.d) * 0.6; if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; } cx.moveTo(f.x + f.r, f.y); cx.arc(f.x, f.y, f.r, 0, 6.2832); });
        cx.fill();
      }
      requestAnimationFrame(tick);
    }
    addEventListener("resize", size); size(); if (!reduceMotion) tick();
  })();

  function confetti(ms) {
    if (reduceMotion) return;
    var cv = $("confetti"), cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
    var cols = ["#d62828", "#f4c430", "#2a9d4a", "#3a7bd5", "#fff", "#ff8fab"], ps = [];
    for (var i = 0; i < 170; i++) ps.push({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 14 - 3, s: 4 + Math.random() * 6, c: pickRand(cols), r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 });
    var end = performance.now() + (ms || 4000);
    (function f(t) {
      cx.clearRect(0, 0, cv.width, cv.height);
      ps.forEach(function (p) { p.vy += 0.28; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); });
      if (t < end) requestAnimationFrame(f); else cx.clearRect(0, 0, cv.width, cv.height);
    })(performance.now());
  }

  // ---------- music (tiny public-domain "Jingle Bells" chorus via WebAudio; starts muted) ----------
  var music = { on: false, ctx: null, timer: null };
  var TUNE = [[329.63, 1], [329.63, 1], [329.63, 2], [329.63, 1], [329.63, 1], [329.63, 2], [329.63, 1], [392, 1], [261.63, 1.5], [293.66, 0.5], [329.63, 4], [349.23, 1], [349.23, 1], [349.23, 1.5], [349.23, 0.5], [349.23, 1], [329.63, 1], [329.63, 1], [329.63, 0.5], [329.63, 0.5], [329.63, 1], [293.66, 1], [293.66, 1], [329.63, 1], [293.66, 2], [392, 2]];
  function playTune() {
    if (!music.on || !music.ctx) return;
    var t = music.ctx.currentTime + 0.05, beat = 0.3;
    TUNE.forEach(function (n) {
      var o = music.ctx.createOscillator(), g = music.ctx.createGain();
      o.type = "triangle"; o.frequency.value = n[0]; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] * beat - 0.03);
      o.connect(g); g.connect(music.ctx.destination); o.start(t); o.stop(t + n[1] * beat); t += n[1] * beat;
    });
    music.timer = setTimeout(playTune, (t - music.ctx.currentTime + 1.5) * 1000);
  }
  $("music-btn").addEventListener("click", function () {
    var b = this; music.on = !music.on;
    if (music.on) { try { music.ctx = music.ctx || new (window.AudioContext || window.webkitAudioContext)(); music.ctx.resume(); playTune(); } catch (e) { music.on = false; toast("Music isn't available in this browser."); } }
    else { clearTimeout(music.timer); if (music.ctx) music.ctx.suspend(); }
    b.textContent = music.on ? "🔊" : "🔇"; b.setAttribute("aria-pressed", String(music.on));
    b.setAttribute("aria-label", music.on ? "Turn festive music off" : "Turn festive music on");
  });

  // ---------- 1. name entry ----------
  var nameInput = $("name-input");
  var saved = safeGet("ws_name"); if (saved) nameInput.value = cleanName(saved).slice(0, CFG.NAME_MAX);
  $("name-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var n = cleanName(nameInput.value), err = $("name-error");
    if (!n) { err.textContent = "Please enter a name or nickname (any nickname is fine!)."; nameInput.focus(); return; }
    if (n.length > CFG.NAME_MAX) { err.textContent = "Names can be at most " + CFG.NAME_MAX + " characters."; return; }
    err.textContent = ""; state.name = n; safeSet("ws_name", n); state.session = null;
    $("welcome-text").textContent = "Ho Ho Ho, " + n + "! Santa has been expecting you!";
    show("screen-welcome");
    state.welcomeTimer = setTimeout(enterWorkshop, 4500);
  });
  $("enter-workshop").addEventListener("click", enterWorkshop);

  // ---------- 2/3. workshop ----------
  var LINES = {
    santa_hat: ["Ooh, the Santa hat! Bold. The North Pole HR department approves.", "Careful, that pom-pom has dreams of its own."],
    elf_hat: ["Pointy hat energy! Now you only need to be 3 feet shorter.", "That bell is going to give you away at every sneaky moment."],
    antlers: ["Absolutely. You're one red nose away from becoming Rudolph's competition.", "Antlers! Rudolph is sweating."],
    snowman_hat: ["Top hat! Very dapper. Please don't melt.", "Fancy! Frosty is taking notes."],
    christmas_crown: ["A crown! The elves will now have to bow. Slowly. Grumbling.", "Royalty has entered the workshop."],
    santa_suit: ["Red suit, white trim: classic. Just don't eat all the cookies.", "Santa might actually promote you to head of fashion this year."],
    elf_suit: ["Elf suit? Welcome to the team. Dental plan is just candy canes.", "Very on brand. Very green. Very mischievous."],
    reindeer_costume: ["That fluffy tummy patch is doing a LOT for you.", "Reindeer costume! Time to practise your hooves."],
    snowman_outfit: ["Three round snowballs of style. Respect.", "Please keep away from the fireplace."],
    christmas_sweater: ["Christmas sweater: the official uniform of cosiness.", "Snowflakes on knit. Chef's kiss."],
    winter_jacket: ["Practical! Boring? A little. Warm? Absolutely.", "Puffy jacket: because frostbite is not a good look."],
    glasses: ["Glasses: instantly 40% smarter. Scientifically unproven but I believe it.", "Very clever look. Wise elf energy."],
    scarf: ["The scarf! Cosy level: maximum.", "That scarf has more fringe than my cousin's tinsel."],
    bells: ["Jingle jingle! Everyone will hear you coming. Sneaking is now impossible.", "Bells! Stealth mode: deactivated."],
    gloves: ["Mittens! Hot-cocoa-holding skills: unlocked.", "Warm hands, warm heart."],
    ornaments: ["You're basically a walking Christmas tree. I love it.", "So sparkly! The reindeer are staring."],
    sunglasses: ["Sunglasses in the snow? That's either genius or chaos. Probably both.", "Too cool for snow. Elves are jealous."],
    santa_boots: ["Big boots! Perfect for stomping down chimneys.", "Black boots, white fur: timeless."],
    elf_shoes: ["Curly toes! Silly, and so right.", "Those shoes could start a trend. Or a mystery."],
    snow_boots: ["Snow boots: finally, someone with practical ideas.", "Toes stay toasty. Elf approved."],
    north_pole: ["The North Pole! Home sweet frozen home.", "Cold? A little. Festive? Extremely."],
    workshop: ["My workshop! Mind the glue, it's sticky.", "Careful, the toy shelves are judging you."],
    village: ["A snowy village: cosy lights, cocoa smells.", "Look at those tiny cottages!"],
    forest: ["Christmas forest: peaceful. Slightly spooky. Perfect.", "Pine trees as far as the elf can see."]
  };
  var GENERIC = ["Interesting choice. I'm not judging. (I'm judging a little.)", "Ooh, that's a look!", "Nice one! Keep going, you're on a roll."];
  var EMPTY_LINES = ["Bare! Pick something, I can't present THIS to Santa.", "Fresh start, I love it."];

  function say(text) { $("elf-bubble").textContent = text; }
  function react(cat, id, added) {
    if (!added) { say(pickRand(EMPTY_LINES)); return; }
    var o = state.outfit, themes = ["headwear", "clothing", "footwear"].map(function (c) { var it = o[c] && itemOf(c, o[c]); return it ? it.theme : null; });
    if (themes[0] && themes[0] === themes[1] && themes[1] === themes[2] && themes[0] !== "cozy") { say("Head to toe " + themes[0] + "! That is COMMITMENT. Santa is impressed."); return; }
    say(pickRand(LINES[id] || GENERIC));
  }
  function renderAvatar() { $("stage").innerHTML = AV.render(state.outfit); safeSet("ws_outfit", JSON.stringify(state.outfit)); }
  function renderTabs() {
    var t = $("tabs"); t.textContent = "";
    ORDER.forEach(function (c) {
      var b = document.createElement("button"); b.type = "button"; b.className = "tab"; b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(c === state.cat)); b.textContent = C.categories[c].label;
      b.addEventListener("click", function () { state.cat = c; renderTabs(); renderOptions(); }); t.appendChild(b);
    });
  }
  function isOn(cat, id) { return cat === "accessories" ? state.outfit.accessories.indexOf(id) >= 0 : state.outfit[cat] === id; }
  function renderOptions() {
    var box = $("options"); box.textContent = "";
    C.categories[state.cat].items.forEach(function (it) {
      var b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.setAttribute("aria-pressed", String(isOn(state.cat, it.id)));
      var e = document.createElement("span"); e.className = "e"; e.textContent = it.emoji; b.appendChild(e); b.appendChild(document.createTextNode(it.name));
      b.addEventListener("click", function () { choose(state.cat, it.id); }); box.appendChild(b);
    });
  }
  function choose(cat, id) {
    if (state.frozen) return;
    var o = state.outfit, added;
    if (cat === "accessories") {
      var i = o.accessories.indexOf(id);
      if (i >= 0) { o.accessories.splice(i, 1); added = false; }
      else { o.accessories.push(id); added = true; var pair = id === "glasses" ? "sunglasses" : id === "sunglasses" ? "glasses" : null; if (pair) o.accessories = o.accessories.filter(function (a) { return a !== pair; }); }
    } else if (o[cat] === id) { if (cat === "backgrounds") return; o[cat] = null; added = false; }
    else { o[cat] = id; added = true; }
    renderAvatar(); renderOptions(); react(cat, id, added);
  }
  function setOutfit(o, line) { state.outfit = sanitizeOutfit(o); renderAvatar(); renderOptions(); if (line) say(line); }
  function randomOutfit() {
    var o = defaultOutfit();
    ["headwear", "clothing", "footwear", "backgrounds"].forEach(function (c) { o[c] = pickRand(C.categories[c].items).id; });
    C.categories.accessories.items.forEach(function (a) { if (Math.random() < 0.3 && !(a.id === "sunglasses" && o.accessories.indexOf("glasses") >= 0) && !(a.id === "glasses" && o.accessories.indexOf("sunglasses") >= 0)) o.accessories.push(a.id); });
    return o;
  }
  $("btn-reset").addEventListener("click", function () { if (!state.frozen) setOutfit(defaultOutfit(), "All clean! A blank canvas. Terrifying and exciting."); });
  $("btn-random").addEventListener("click", function () { if (!state.frozen) setOutfit(randomOutfit(), pickRand(["Random outfit! May the tinsel be with you.", "Ta-da! I didn't choose this, the North Pole did.", "Wow. Just... wow. Santa needs to see this."])); });

  function enterWorkshop() {
    var restored = safeGet("ws_outfit"); if (restored) { try { state.outfit = sanitizeOutfit(JSON.parse(restored)); } catch (e) {} }
    state.frozen = false; state.cat = "headwear";
    $("ws-sub").textContent = "Dress up, " + state.name + "! Tap an item to wear it. Tap again to take it off.";
    if (!$("chat-log").childElementCount) addMsg("elf", "Hi " + state.name + "! I'm Jingles, head elf of fashion (self-appointed). Ask me anything Christmassy!");
    say("Welcome, " + state.name + "! Pick something fabulous.");
    show("screen-workshop"); renderTabs(); renderOptions(); renderAvatar(); setBusyUI(false);
  }

  // ---------- API ----------
  function api(path, method, body, headers) {
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, CFG.REQUEST_TIMEOUT_MS);
    var h = Object.assign({ "Content-Type": "application/json" }, headers || {});
    return fetch(CFG.API_BASE + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal, credentials: "omit" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.detail || "Request failed"); e.status = r.status; e.detail = typeof j.detail === "string" ? j.detail : ""; throw e; } return j; }); })
      .finally(function () { clearTimeout(timer); });
  }
  function ensureSession() {
    if (state.session) return Promise.resolve(state.session);
    return api("/api/session", "POST", { name: state.name }).then(function (j) { state.session = { id: j.session_id, token: j.token }; return state.session; });
  }
  function sessionHeaders() { return { "X-Session-Id": state.session.id, "X-Session-Token": state.session.token }; }

  // ---------- elf chat ----------
  function addMsg(who, text) {
    var d = document.createElement("div"); d.className = "msg " + who; d.textContent = text; var log = $("chat-log"); log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  var OFFLINE = ["My magic line to the North Pole is frosty right now, but your outfit is looking fabulous! ✨", "The reindeer chewed the Wi-Fi cable again. Keep dressing up, I'll be back soon!", "Brain freeze! Try the Random button while I thaw."];
  function sendChat(text) {
    return ensureSession().then(function () { return api("/api/chat", "POST", { message: text, outfit: state.outfit }, sessionHeaders()); })
      .catch(function (e) {
        if (e.status === 401) { state.session = null; return ensureSession().then(function () { return api("/api/chat", "POST", { message: text, outfit: state.outfit }, sessionHeaders()); }); }
        throw e;
      });
  }
  $("chat-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var inp = $("chat-input"), text = inp.value.replace(/\s+/g, " ").trim();
    if (!text || state.busy) return;
    if (text.length > 500) { toast("Messages can be at most 500 characters."); return; }
    inp.value = ""; addMsg("me", text); var pending = addMsg("elf", "…"); state.busy = true;
    sendChat(text).then(function (j) { pending.textContent = typeof j.reply === "string" ? j.reply.slice(0, 700) : pickRand(OFFLINE); })
      .catch(function (err) { pending.textContent = err.status === 429 && err.detail ? err.detail : pickRand(OFFLINE); })
      .finally(function () { state.busy = false; $("chat-log").scrollTop = $("chat-log").scrollHeight; });
  });
  $("chat-toggle").addEventListener("click", function () {
    var chat = document.querySelector(".chat"), c = chat.classList.toggle("collapsed"); this.textContent = c ? "show" : "hide"; this.setAttribute("aria-expanded", String(!c));
  });

  // ---------- suggestions ----------
  function localRecs() { var combos = C.combos.slice().sort(function () { return Math.random() - 0.5; }); return combos.slice(0, 3).map(function (c) { return { title: c.name, reason: c.text, outfit: c.items }; }); }
  $("btn-suggest").addEventListener("click", function () {
    if (state.frozen) return; var btn = this; btn.disabled = true;
    api("/api/recommend", "POST", { outfit: state.outfit }).then(function (j) { return j.recommendations; }).catch(function () { return localRecs(); })
      .then(function (recs) {
        if (!recs || !recs.length) recs = localRecs();
        var r = recs[state.recIdx++ % recs.length];
        setOutfit(r.outfit, "Try this: " + String(r.title).slice(0, 60) + ". " + String(r.reason).slice(0, 160));
      }).finally(function () { btn.disabled = false; });
  });

  // ---------- 4. finish -> reveal ----------
  function setBusyUI(b) { ["btn-reset", "btn-random", "btn-suggest", "btn-finish"].forEach(function (id) { $(id).disabled = b; }); }
  function localProfile() {
    var o = state.outfit, themes = ["headwear", "clothing", "footwear"].map(function (c) { var it = o[c] && itemOf(c, o[c]); return it ? it.theme : "cozy"; });
    var names = { santa: "Jolly", elf: "Jingle", reindeer: "Dash", snowman: "Frosty", cozy: "Cosy", royal: "Royal", chaos: "Rogue" };
    var titles = { santa: "The Cookie Inspector", elf: "The Workshop Menace", reindeer: "The Night Flyer", snowman: "The Frozen Philosopher", cozy: "The Cocoa Connoisseur", royal: "The Tinsel Monarch", chaos: "The North Pole Fashion Criminal" };
    var main = themes.sort(function (a, b) { return themes.filter(function (x) { return x === b; }).length - themes.filter(function (x) { return x === a; }).length; })[0];
    var distinct = {}; themes.forEach(function (t) { distinct[t] = 1; });
    return { character_name: (names[main] || "Merry") + " " + state.name, title: titles[main] || "The Christmas Legend", personality: "Mischievous, confident, and unpredictable.",
      description: state.name + " strolled into the workshop in a look nobody asked for but everybody needed. The elves are still talking about it.",
      special_ability: "Can steal Santa's cookies without being detected.", christmas_destiny: "Destined to become the most legendary character in the North Pole.",
      chaos_rating: Math.min(100, 20 + Object.keys(distinct).length * 18 + o.accessories.length * 6 + Math.floor(Math.random() * 15)) };
  }
  function validProfile(p) {
    if (!p || typeof p !== "object") return null; var out = {};
    var lim = { character_name: 40, title: 70, personality: 220, description: 450, special_ability: 220, christmas_destiny: 220 };
    for (var k in lim) { if (typeof p[k] !== "string" || !p[k].trim()) return null; out[k] = p[k].trim().slice(0, lim[k]); }
    var c = Number(p.chaos_rating); if (!isFinite(c)) return null; out.chaos_rating = Math.max(0, Math.min(100, Math.round(c))); return out;
  }
  $("btn-finish").addEventListener("click", function () {
    if (state.frozen) return; state.frozen = true; setBusyUI(true);
    var frozen = cloneOutfit(state.outfit); state.outfit = frozen;
    show("screen-loading");
    var minWait = new Promise(function (r) { setTimeout(r, 1800); });
    var req = api("/api/reveal", "POST", { name: state.name, outfit: frozen }).then(function (j) { return { p: validProfile(j.profile), src: j.source }; }).catch(function () { return { p: null, src: "fallback" }; });
    Promise.all([req, minWait]).then(function (r) {
      state.profile = r[0].p || localProfile(); showReveal(frozen, state.profile, !r[0].p || r[0].src === "fallback");
    });
  });
  function showReveal(outfit, p, usedFallback) {
    $("reveal-avatar").innerHTML = AV.render(outfit);
    $("r-name").textContent = p.character_name; $("r-title").textContent = p.title; $("r-personality").textContent = p.personality;
    $("r-description").textContent = p.description; $("r-ability").textContent = p.special_ability; $("r-destiny").textContent = p.christmas_destiny;
    $("r-chaos").textContent = p.chaos_rating + "/100"; $("r-bar").style.width = "0";
    $("r-note").textContent = usedFallback ? "The AI elves were busy, so the workshop wrote this one by hand. The outfit is exactly yours!" : "Profile written by AI. The outfit is exactly the one you chose.";
    show("screen-reveal"); setTimeout(function () { $("r-bar").style.width = p.chaos_rating + "%"; }, 100); setTimeout(function () { confetti(4500); }, 400);
  }

  // ---------- 6. final greeting (fixed text, no AI) ----------
  $("btn-to-greeting").addEventListener("click", showGreeting);
  function showGreeting() {
    var wrap = $("letter-text"); wrap.textContent = "";
    G.greetingParagraphs(state.name).forEach(function (para) { var p = document.createElement("p"); p.textContent = para; wrap.appendChild(p); });
    $("letter-attrib").textContent = G.ATTRIBUTION; $("letter-attrib").classList.remove("in");
    $("final-controls").classList.remove("in"); $("letter").classList.remove("show");
    var env = $("envelope"); env.classList.remove("open", "gone");
    show("screen-greeting");
    var step = reduceMotion ? 50 : 1500, t = reduceMotion ? 50 : 700;
    setTimeout(function () { env.classList.add("open"); }, t);
    setTimeout(function () { env.classList.add("gone"); $("letter").classList.add("show"); }, t + (reduceMotion ? 50 : 1100));
    var ps = wrap.querySelectorAll("p"), start = t + (reduceMotion ? 100 : 1500);
    ps.forEach(function (p, i) { setTimeout(function () { p.classList.add("in"); }, start + i * step); });
    setTimeout(function () { $("letter-attrib").classList.add("in"); $("final-controls").classList.add("in"); confetti(2500); }, start + ps.length * step + 400);
  }
  $("btn-another").addEventListener("click", function () { state.outfit = defaultOutfit(); safeDel("ws_outfit"); state.profile = null; enterWorkshop(); });
  $("btn-again").addEventListener("click", function () {
    state.name = ""; state.session = null; state.outfit = defaultOutfit(); state.profile = null; safeDel("ws_outfit"); safeDel("ws_name");
    $("chat-log").textContent = ""; nameInput.value = ""; $("name-error").textContent = ""; show("screen-name"); nameInput.focus();
  });

  // ---------- download card (canvas, offline) ----------
  function wrapLines(ctx, text, maxW) {
    var words = text.split(" "), lines = [], cur = "";
    words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur); return lines;
  }
  $("btn-download").addEventListener("click", function () {
    var W = 900, pad = 70, paras = G.greetingParagraphs(state.name), c = document.createElement("canvas"), ctx = c.getContext("2d");
    ctx.font = "30px Georgia, serif"; var blocks = paras.map(function (p) { return wrapLines(ctx, p, W - pad * 2); });
    var lineH = 44, textH = blocks.reduce(function (a, b) { return a + b.length * lineH + 26; }, 0), top = 330, H = top + textH + 150;
    c.width = W; c.height = H; ctx = c.getContext("2d");
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#16307a"); g.addColorStop(1, "#0b1d4d"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 90; i++) { ctx.fillStyle = "rgba(255,255,255," + (0.3 + Math.random() * 0.6) + ")"; ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, 1 + Math.random() * 2.5, 0, 6.3); ctx.fill(); }
    ctx.strokeStyle = "#f4c430"; ctx.lineWidth = 6; ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.fillStyle = "#fffaf0"; ctx.fillRect(48, top - 60, W - 96, textH + 100);
    ctx.textAlign = "center"; ctx.font = "90px serif"; ctx.fillStyle = "#fff"; ctx.fillText("🎄", W / 2, 150);
    ctx.font = "bold 40px Georgia, serif"; ctx.fillStyle = "#f4c430"; ctx.fillText("Merry Christmas!", W / 2, 230);
    ctx.textAlign = "left"; ctx.font = "30px Georgia, serif"; ctx.fillStyle = "#3b2a1a"; var y = top;
    blocks.forEach(function (lines) { lines.forEach(function (l) { ctx.fillText(l, pad, y); y += lineH; }); y += 26; });
    ctx.textAlign = "center"; ctx.font = "italic 28px Georgia, serif"; ctx.fillStyle = "#f4c430"; ctx.fillText(G.ATTRIBUTION, W / 2, H - 70);
    function save() { var a = document.createElement("a"); a.download = "my-christmas-card.png"; a.href = c.toDataURL("image/png"); document.body.appendChild(a); a.click(); a.remove(); }
    try { save(); } catch (e) { toast("Sorry, the card couldn't be downloaded in this browser."); }
  });

  // expose a tiny hook for automated tests (read-only helpers, no secrets)
  window.__workshop = { cleanName: cleanName, sanitizeOutfit: sanitizeOutfit, state: state };
})();
