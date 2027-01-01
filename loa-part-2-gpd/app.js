/**
 * app.js — the page around model.js and planner.js. It reads a character
 * (looked up, fresh, or edited by hand), walks it up the Combat Power ladder
 * at the chosen prices and fills the plan and every table from that walk.
 * Nothing here knows a game number: those are data/game.json.
 */
(function () {
  "use strict";
  var P2 = window.Part2Model, PL = window.Part2Planner, fmt = P2.fmt, GROUPS = P2.GROUPS;
  var DATA_V = "3", SIM_V = "1";
  var LK_WORKER = "https://astrogem-bible.shizukaziye.workers.dev";
  var BC_WORKER = "https://bracelet-bible.shizukaziye.workers.dev";
  var COLORS = {
    "Slot honing": "var(--s1)", "Refining": "var(--s2)", "Refine lines": "var(--s3)", "Infusion": "var(--s4)",
    "Skill gems": "var(--s5)", "Relic books": "var(--s6)", "Ark Grid": "var(--s7)", "Gear drops": "var(--muted)"
  };
  var ANCHOR = { "Slot honing": "honing", "Refining": "refining", "Refine lines": "lines", "Infusion": "infusion", "Skill gems": "gems", "Relic books": "engravings", "Ark Grid": "grid", "Gear drops": "refining" };
  var HONE_TABS = [["weapon", "hone:weapon", "Weapon"], ["vambrace", "hone:vambrace", "Vambrace"], ["armor", "hone:helmet", "Armour slot or belt"]];
  var INF_TABS = [["halidom", "Halidom"], ["sigil", "Sigil"], ["bracelet", "Bracelet"], ["necklace", "Necklace"], ["earring1", "Earring 1"], ["ring1", "Ring 1"]];
  var LINE_KIND = { weaponPowerPct: "Weapon power %", flatAttack: "Flat attack", mainStat: "Main stat", special: "Maximization or Proficiency" };
  var INF_KIND = { skillPower: "Skill Power", skillDamage: "Skill Damage", flatAttack: "Flat attack", mainStat: "Main stat", none: "Nothing" };
  var GRADE_NAME = { uncommon: "Uncommon", rare: "Rare", epic: "Epic", legendary: "Legendary", relic: "Relic", ancient: "Ancient" };

  var GAME, SETS, SIM, M, pl;
  var S = {
    set: "kr-2026-12-27", prices: null,
    char: null, ledger: null, today: null, source: "fresh", pulledAt: null,
    refine: true, drops: true, cpActual: null,
    honeKind: "weapon", infSlot: "halidom", ctl: "few", openTier: {}, openRow: {}
  };
  var C = {};          // what the character, prices and settings work out to

  // ───────────────────────── small things ─────────────────────────

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      if (attrs[k] == null) continue;
      if (k === "class") e.className = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else if (k === "style") e.style.cssText = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function put(id, node) { var n = clear($(id)); if (node) n.appendChild(node); }
  function full(x) { return Math.round(x).toLocaleString("en-US"); }
  function dec(x, d) { return x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function trim(x, d) { return String(+x.toFixed(d)); }
  function gLabel(G) { return G >= 1e6 ? trim(G / 1e6, 2) + "M" : Math.round(G / 1e3) + "k"; }
  function rate(gold, d) { return d > 1e-9 ? fmt(gold / d) : "—"; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function tag(text, here) { return el("span", { class: "tag" + (here ? " here" : ""), text: text }); }
  /** A row's name that stays on one line, with a tag after it when `mark` is set. */
  function nm(text, mark, markText) {
    var n = el("span", { class: "nw" }, [text]);
    if (mark) n.appendChild(tag(markText || "your stop", true));
    return n;
  }

  /**
   * A table. head: ["text" | {t, cls}], rows: [{cells: [...], cls, head}] where
   * a cell is a string, a number, a Node, or {t | node, cls}. The first cell of
   * a row is its header.
   */
  function table(head, rows, caption, cls) {
    var t = el("table", { class: cls });
    if (caption) t.appendChild(el("caption", { text: caption }));
    var tr = el("tr");
    head.forEach(function (h) {
      var o = typeof h === "object" ? h : { t: h };
      tr.appendChild(el("th", { scope: "col", class: o.cls, text: o.t }));
    });
    t.appendChild(el("thead", null, [tr]));
    var tb = el("tbody");
    rows.forEach(function (r) {
      var row = el("tr", { class: r.cls });
      if (r.head) { row.className = "head"; row.appendChild(el("td", { colspan: head.length, text: r.head })); tb.appendChild(row); return; }
      r.cells.forEach(function (c, i) {
        var o = c != null && typeof c === "object" && !(c instanceof Node) ? c : { t: c };
        var cell = el(i ? "td" : "th", { class: o.cls, scope: i ? null : "row" });
        if (o.node) cell.appendChild(o.node);
        else if (o.t instanceof Node) cell.appendChild(o.t);
        else cell.textContent = o.t == null ? "" : String(o.t);
        if (o.extra) cell.appendChild(o.extra);
        row.appendChild(cell);
      });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    return t;
  }

  function pct(d, digits) { var v = 100 * (Math.exp(d / 100) - 1); return "+" + dec(v, digits == null ? (v >= 10 ? 1 : 2) : digits) + "%"; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function plural(n, one, many) { return full(n) + " " + (n === 1 ? one : (many || one + "s")); }
  function cpRound(cp) { return full(Math.round(cp)); }
  function p(text, cls) { return el("p", { class: cls, text: text }); }

  /** What `v` more of one thing adds to a character whose formula terms are `p`, in D. */
  function worth(p, kind, v) {
    var CPg = GAME.combatPower, base = p.raw + p.flat;
    function row(bp) { return 100 * Math.log((1e4 + bp + v) / (1e4 + bp)); }
    switch (kind) {
      case "flatAttack": return 100 * Math.log((base + v) / base);
      case "weaponPowerPct": return 100 * Math.log((p.raw * Math.sqrt((100 + p.wpPct + v) / (100 + p.wpPct)) + p.flat) / base);
      case "mainStat": return 100 * Math.log((p.raw * Math.sqrt((p.ms + v) / p.ms) + p.flat) / base);
      case "special": return 100 * Math.log((1e4 + (p.special + v) * CPg.specialLinePointBp) / (1e4 + p.special * CPg.specialLinePointBp));
      case "amp": return 100 * Math.log((CPg.ampPerUnit + p.amp + v) / (CPg.ampPerUnit + p.amp));
      case "atk": return 100 * Math.log((100 + p.atkPct + v) / (100 + p.atkPct));
      case "gemBp": return row(p.gemBp);
      case "lineBp": return row(p.lineBp);
      case "engBp": return row(p.rows.filter(function (r) { return r.engraving; })[0].bp);
    }
    return 0;
  }

  // ───────────────────────── working it out ─────────────────────────

  function opts() { return { refine: S.refine, drops: S.drops, scale: C.scale }; }

  function compute() {
    var P = S.prices, o = { refine: S.refine, drops: S.drops };
    C = { byId: {}, scale: 1 };
    C.systems = pl.systemsOf(S.char, P, o);
    C.systems.forEach(function (s) { C.byId[s.id] = s; });
    var st = pl.stateOf(S.char, C.systems), pick = {};
    C.systems.forEach(function (s) { pick[s.id] = s.start; });
    C.sol = { pick: pick, state: st, ln: M.lnCP(st) };
    C.cpModel = pl.cpK() * Math.exp(C.sol.ln);
    if (S.cpActual > 0) C.scale = S.cpActual / C.cpModel;
    C.cp = C.cpModel * C.scale;
    C.parts = M.cpParts(st);
    C.plan = pl.path(S.char, P, opts());
    var prev = C.plan.start.cp;
    C.plan.steps.forEach(function (s, i) { s.i = i; s.cpGain = s.cp - prev; prev = s.cp; });
    C.T = pl.tiers(C.plan);
    C.next = null;
    for (var i = 0; i < C.plan.steps.length; i++) if (C.plan.steps[i].gold > 0) { C.next = C.plan.steps[i]; break; }
    // the same character with refining always on offer, for the reference tables
    C.refSys = {};
    (S.refine ? C.systems : pl.systemsOf(S.char, P, { refine: true })).forEach(function (s) { if (s.group === "Refining") C.refSys[s.slot] = s; });
  }

  function edited() {
    var base = copy(SETS[S.set]); base.arkGridScale = 1;
    return JSON.stringify(pricePart(base)) !== JSON.stringify(pricePart(S.prices));
  }
  function pricePart(P) { return [P.stone, P.fusion, P.juice, P.core, P.pheon, P.gem, P.scroll, P.book, P.arkGridScale, P.estherEnergy]; }
  function priceWords() { return (edited() ? "yours, edited from " : "") + SETS[S.set].label; }

  var timer = null;
  function later(ms) { clearTimeout(timer); timer = setTimeout(rebuild, ms || 200); }
  function rebuild() {
    clearTimeout(timer);
    compute();
    render();
  }

  // ───────────────────────── the lookup ─────────────────────────

  var seq = 0, polls = [];
  function status(text, cls) { var n = $("lk-status"); n.textContent = text; n.className = "find-status" + (cls ? " " + cls : ""); }
  function authHeaders() {
    var B = window.BibleOAuth, h = {};
    try { if (B && B.accessToken && B.accessToken()) h.Authorization = "Bearer " + B.accessToken(); } catch (e) {}
    return h;
  }
  function getAstro(region, name, since) {
    var url = LK_WORKER + "/?region=" + encodeURIComponent(region) + "&name=" + encodeURIComponent(name) + "&queue=1" + (since ? "&wait=1&since=" + since : "");
    return fetch(url, { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (j) {
      var d = j && j.data ? j.data : j;
      if (d && j && j.queued) d.queued = true;
      return d;
    });
  }
  function getBracelet(region, name) {
    var url = BC_WORKER + "/character?region=" + (region === "EU" ? "CE" : "NA") + "&name=" + encodeURIComponent(name) + "&queue=1&pos=1";
    return fetch(url, { headers: authHeaders() }).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function hasAstro(d) { return !!(d && (d.equipment || d.accessories || d.itemLevel)); }
  function hasBracelet(d) { return !!(d && d.profile); }

  function lookup(region, name) {
    name = (name || "").trim();
    if (!name) { status("Enter a character name.", "err"); return; }
    polls.forEach(clearTimeout); polls = [];
    var mine = ++seq, pull = { astro: null, bracelet: null }, done = { astro: false, bracelet: false }, why = "";
    status("Looking up " + name + "…");
    $("lk-go").disabled = true;
    try { localStorage.setItem("p2gpd_last", JSON.stringify({ r: region, n: name })); } catch (e) {}

    function land() {
      if (mine !== seq) return;
      if (pull.astro || pull.bracelet) {
        applyPull(pull, region, name);
        var missing = !pull.astro ? "its accessories, gems, stone and astrogems" : !pull.bracelet ? "its bracelet" : "";
        var wait = (!pull.astro && !done.astro) || (!pull.bracelet && !done.bracelet);
        status(missing ? (wait ? "Read part of " + name + "; still waiting on " + missing + "…" : "Read " + name + " without " + missing + ": set what is missing under Edit this character.")
          : "Read " + (S.today.name || name) + " from lostark.bible" + (S.pulledAt ? ", as it was on " + new Date(S.pulledAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "") + ".", missing && !wait ? "warn" : "");
      } else if (done.astro && done.bracelet) status(why || "No character called " + name + " was found on " + region + ".", "err");
      if (done.astro && done.bracelet) $("lk-go").disabled = false;
    }

    var tries = 0;
    (function step(since) {
      getAstro(region, name, since).then(function (d) {
        if (mine !== seq) return;
        if (hasAstro(d)) { pull.astro = d; done.astro = true; land(); return; }
        if (d && d.queued && ++tries <= 40) {
          status("lostark.bible is reading " + name + ": in the queue (" + tries + ")…");
          polls.push(setTimeout(function () { step(d.pulledAt || since || 1); }, 5000));
          return;
        }
        if (d && d.needSignIn) why = name + " is not cached yet. Open it once in the Astrogem calculator on this site, then look it up again.";
        else if (d && (d.error || d.message)) why = "lostark.bible lookup: " + String(d.error || d.message) + ".";
        done.astro = true; land();
      }).catch(function () { if (mine !== seq) return; why = "The lookup did not answer. Try again in a minute."; done.astro = true; land(); });
    })(0);

    var btries = 0;
    (function bstep() {
      getBracelet(region, name).then(function (d) {
        if (mine !== seq) return;
        if (hasBracelet(d)) { pull.bracelet = d; done.bracelet = true; land(); return; }
        if (d && d.queued && ++btries <= 12) { polls.push(setTimeout(bstep, 10000)); land(); return; }
        done.bracelet = true; land();
      });
    })();
  }

  function applyPull(pull, region, name) {
    if (S.source === "edited" && S.today && S.today.name === name) return;   // a late half must not undo edits
    var t = pl.translate(pull);
    S.char = t.char; S.ledger = t.rows; S.today = t.today; S.source = "lookup";
    if (!S.today.name) S.today.name = name;
    S.today.region = region;
    S.pulledAt = (pull.astro && pull.astro.pulledAt) || (pull.bracelet && pull.bracelet.pulledAt) || null;
    S.cpActual = null; $("cp-actual").value = "";
    S.openTier = {}; S.openRow = {};
    try { history.replaceState(null, "", "?region=" + encodeURIComponent(region) + "&name=" + encodeURIComponent(name)); } catch (e) {}
    buildEditor();
    rebuild();
  }

  function startFresh() {
    polls.forEach(clearTimeout); polls = []; seq++;
    $("lk-go").disabled = false;
    S.char = pl.fresh("rare"); S.ledger = null; S.today = null; S.source = "fresh"; S.pulledAt = null;
    S.cpActual = null; $("cp-actual").value = "";
    S.openTier = {}; S.openRow = {};
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    status("A fresh character: Rare gear, nothing honed, no gems. Change anything under Edit this character.");
    buildEditor();
    rebuild();
  }

  // ───────────────────────── the character ─────────────────────────

  function who() { return S.today && S.today.name ? S.today.name : (S.source === "fresh" ? "A fresh character" : "Your character"); }
  function cleared() { var raids = C.T.cleared.filter(function (g) { return g.raid; }); return raids.length ? raids[raids.length - 1] : null; }
  function firstTier() { return C.T.tiers[0] || null; }

  function renderHero() {
    $("hero-k").textContent = who() + (S.source === "edited" ? ", edited" : "") + " in Part 2";
    var v = clear($("hero-v"));
    v.appendChild(document.createTextNode(cpRound(C.cp)));
    v.appendChild(el("small", { text: "Combat Power" }));
    var c = cleared(), t = firstTier(), words = c ? "Clears " + c.label + " (" + full(c.cp) + ")." : "Below the first raid's " + full(pl.gates()[0].cp) + ".";
    if (t) words += " " + full(t.gate.cp) + (t.gate.label ? ", " + t.gate.label + "," : "") + (t.reached ? " is " + (t.gold > 0 ? fmt(t.gold) + " gold" : "no gold") + " away." : " is past what gold alone reaches.");
    $("hero-s").textContent = words + " Prices: " + priceWords() + ".";
  }

  function renderCharacter() {
    var fresh = S.source === "fresh", t = S.today;
    $("char-title").textContent = fresh ? "A fresh character" : who() + " in Part 2";
    $("char-lede").textContent = fresh
      ? "Nothing built yet: sixteen Rare pieces, no honing, no gems, no engravings. Look a character up above, or set any part of this one under Edit this character."
      : "Everything a character has built transfers. This is what each piece becomes, by the official transfer tables, with every scroll it is handed already used." +
        (t && t.cls ? " Read as a " + t.cls + (t.itemLevel ? " at item level " + trim(t.itemLevel, 2) : "") + "." : "");
    var tiles = clear($("tiles")), c = cleared(), n = firstTier(), parts = C.parts;
    function tile(k, v, s) { tiles.appendChild(el("div", { class: "tile" }, [el("p", { class: "k", text: k }), el("p", { class: "v", text: v }), el("p", { class: "s", text: s })])); }
    tile("Combat Power", cpRound(C.cp), S.cpActual > 0 ? "yours; the page's own sum is " + cpRound(C.cpModel) : (t && t.cp ? "was " + full(t.cp) + " on the old scale" : "the page's estimate"));
    tile("Item level", trim(parts.itemLevel, 1), "average of sixteen pieces");
    tile("Clears", c ? c.raid.raid : "—", c ? c.raid.difficulty + " · " + full(c.cp) : "under " + full(pl.gates()[0].cp));
    tile("Next", n ? full(n.gate.cp) : "—", n ? (n.gate.label || "milestone") + " · " + (n.reached ? fmt(n.gold) + " gold" : "past gold alone") : "nothing left to buy");

    var panel = $("ledger-panel");
    if (!S.ledger) { panel.style.display = "none"; return; }
    panel.style.display = "";
    var rows = [], last = null, flags = {};
    S.ledger.forEach(function (r) {
      if (r.group !== last) { rows.push({ head: r.group }); last = r.group; }
      var now = el("span", null, [r.now]);
      if (r.flag) { now.appendChild(tag(r.flag === "missing" ? "not read" : r.flag)); flags[r.flag] = 1; }
      rows.push({ cells: [r.was, { node: now, cls: "l" }] });
    });
    put("ledger", table(["Today", { t: "In Part 2", cls: "l" }], rows, null, "ledger"));
    var notes = [];
    if (flags.estimate) notes.push("Estimates: Smilegate published which lines a sigil scroll can carry and not which bracelet earns which grade, so the grade is read off the bracelet's rolled lines.");
    if (flags.assumed) notes.push("Assumed: lostark.bible does not list relic books, so 20 of each is taken for a character past 1720.");
    if (flags.missing) notes.push("Not read: the lookup did not carry it. Set it under Edit this character.");
    if (S.source === "edited") notes.push("You have edited this character since; the plan follows your edits, not this table.");
    notes.push("Cards, combat stats and the six Ark Grid cores are taken as a finished dealer's. Supports are not modelled.");
    $("ledger-note").textContent = notes.join(" ");
  }

  // ---- the editor ----

  function numInput(value, min, max, on, cls, label) {
    var i = el("input", { type: "number", min: String(min), max: String(max), step: "1", inputmode: "numeric", class: cls || "sm", "aria-label": label });
    i.value = value;
    i.addEventListener("input", function () {
      var v = Math.round(parseFloat(i.value));
      if (!(v >= min)) return;
      on(Math.min(max, v)); touched();
    });
    return i;
  }
  function pickInput(value, options, on, label) {
    var s = el("select", { class: "sm", "aria-label": label });
    options.forEach(function (o) { s.appendChild(el("option", { value: String(o[0]), text: o[1] })); });
    s.value = String(value);
    s.addEventListener("change", function () { on(s.value); touched(); });
    return s;
  }
  function touched() { S.source = "edited"; later(250); }

  function buildEditor() {
    var c = S.char, host = clear($("editor")), INF = GAME.infusion;
    var grades = PL.GRADES.map(function (g) { return [g, GRADE_NAME[g]]; }), refines = [0, 1, 2, 3, 4, 5].map(function (r) { return [r, String(r)]; });
    var rows = PL.SLOTS.map(function (slot) {
      var name = PL.SLOT_NAME[slot], cells = [name];
      cells.push({ node: pickInput(c.gear[slot].grade, grades, function (v) { c.gear[slot].grade = v; }, name + " grade") });
      cells.push({ node: pickInput(c.gear[slot].refine, refines, function (v) { c.gear[slot].refine = +v; }, name + " refine") });
      cells.push(PL.HONE.indexOf(slot) >= 0 ? { node: numInput(c.hone[slot], 0, 25, function (v) { c.hone[slot] = v; }, null, name + " slot honing") } : { t: "", cls: "dim" });
      if (PL.INFUSE.indexOf(slot) >= 0) {
        var n = slot === "sigil" ? 21 : (slot === "halidom" || slot === "bracelet" ? 0 : 6), so = [[0, "none"]];
        for (var g = 1; g <= n; g++) so.push([g, "grade " + g]);
        cells.push(n ? { node: pickInput(c.inf[slot].scroll, so, function (v) { c.inf[slot].scroll = +v; }, name + " scroll") } : { t: "no scrolls", cls: "dim" });
        cells.push({ node: numInput(c.inf[slot].n, 0, 3000, function (v) { c.inf[slot].n = v; }, "sm wide", name + " infusions") });
      } else { cells.push({ t: "", cls: "dim" }); cells.push({ t: "", cls: "dim" }); }
      return { cells: cells };
    });
    host.appendChild(el("h4", { text: "Gear" }));
    host.appendChild(el("div", { class: "scroll" }, [table(["Piece", "Grade", "Refine", "Slot honing", "Scroll used", "Infusions since"], rows, null, "edit-t")]));
    host.appendChild(p("Honing belongs to the slot and stays when the piece changes. \"Scroll used\" is the scroll already applied to the slot, 1 being the best; \"infusions since\" is how many times it has been infused after that.", "note"));

    host.appendChild(el("h4", { text: "Skill gems" }));
    var gems = el("div", { class: "ed-row" });
    c.gems.forEach(function (lv, i) { gems.appendChild(numInput(lv, 0, 12, function (v) { c.gems[i] = v; }, "sm", "Gem " + (i + 1) + " level")); });
    var all = el("button", { class: "btn", type: "button", text: "Set all to the first" });
    all.addEventListener("click", function () { for (var i = 1; i < c.gems.length; i++) c.gems[i] = c.gems[0]; buildEditor(); touched(); });
    gems.appendChild(all);
    host.appendChild(gems);

    host.appendChild(el("h4", { text: "Engravings" }));
    var books = [0, 1, 2, 3, 4].map(function (s) { return [s, String(s * GAME.engravings.booksPerStep)]; }), lvls = [];
    for (var L = 0; L <= GAME.engravings.slotLevels; L++) lvls.push([L, String(L)]);
    host.appendChild(el("div", { class: "scroll" }, [table(["Engraving", "Relic books read", "Slot level"], M.given.engravings.map(function (e, i) {
      return { cells: [e, { node: pickInput(c.books[e], books, function (v) { c.books[e] = +v; }, e + " relic books") }, { node: pickInput(c.slotLevels[i], lvls, function (v) { c.slotLevels[i] = +v; }, e + " slot level") }] };
    }), null, "edit-t")]));
    host.appendChild(p("Every damage engraving scores the same in Combat Power, so these five stand for whichever five you run.", "note"));

    host.appendChild(el("h4", { text: "Ark Grid side nodes" }));
    var nodes = el("div", { class: "ed-row" });
    [["attack", "Attack"], ["additional", "Additional damage"], ["boss", "Boss damage"]].forEach(function (k) {
      nodes.appendChild(el("label", { class: "ed-lab" }, [k[1] + " ", numInput(c.nodes[k[0]], 0, 120, function (v) { c.nodes[k[0]] = v; }, "sm", k[1] + " node level")]));
    });
    host.appendChild(nodes);
  }

  // ───────────────────────── the plan ─────────────────────────

  function lineName(s) { return s.name; }
  function infChange(s, from, to) {
    var a = s.options[from], b = s.options[to], words = [];
    if (a.si !== b.si) words.push("buy a grade " + b.scroll + " scroll");
    var n = a.si === b.si ? b.infusions - a.infusions : b.infusions;
    if (n) words.push(plural(n, "infusion"));
    return words.join(" + ") + " · rank " + dec(a.meanRank, 1) + " → " + dec(b.meanRank, 1);
  }

  /** A tier's steps as rows: one a system, then like slots that made the same move read as one. */
  function rowsOf(tier) {
    var per = {}, order = [];
    tier.steps.forEach(function (s) {
      if (s.event) { order.push({ event: s.event, slots: s.slots, group: "Gear drops", gold: 0, d: s.d, cp: s.cpGain, first: s.i, key: "drop:" + s.i, n: 1 }); return; }
      var r = per[s.id];
      if (!r) { r = per[s.id] = { sys: s.sys, group: s.group, from: s.from, to: s.to, gold: 0, d: 0, cp: 0, first: s.i }; order.push(r); }
      r.to = s.to; r.gold += s.gold; r.d += s.d; r.cp += s.cpGain;
    });
    var merged = {}, out = [];
    order.forEach(function (r) {
      if (r.event) { out.push(r); return; }
      var s = r.sys, like = s.group === "Slot honing" || s.group === "Refining" || s.group === "Skill gems" || s.group === "Infusion";
      var key = like ? s.group + "|" + s.kind + "|" + s.options[r.from].label + "|" + s.options[r.to].label : s.id;
      var m = merged[key];
      if (!m) { m = merged[key] = { key: key, group: s.group, parts: [], gold: 0, d: 0, cp: 0, first: r.first }; out.push(m); }
      m.parts.push(r); m.gold += r.gold; m.d += r.d; m.cp += r.cp;
    });
    out.forEach(function (m) {
      if (m.event) {
        m.name = "Gear from " + m.event.label; m.change = plural(m.slots.length, "piece") + " to " + GRADE_NAME[m.event.grade] + ", unrefined";
        return;
      }
      var r = m.parts[0], s = r.sys, n = m.parts.length, a = s.options[r.from], b = s.options[r.to];
      m.n = n;
      switch (s.group) {
        case "Slot honing":
          m.name = n === 1 ? s.name + " honing" : (s.kind === "armor" ? "Armour honing" : "Honing") + " × " + n;
          m.change = a.label + " → " + b.label; break;
        case "Refining":
          m.name = n === 1 ? "Refine the " + s.name.toLowerCase() : "Refine " + n + " pieces";
          m.change = GRADE_NAME[s.grade] + ", " + a.label + " → " + b.level; break;
        case "Refine lines":
          m.name = "Reroll refine lines"; m.change = s.name + ": " + a.label + " → " + b.label; break;
        case "Infusion":
          m.name = (n === 1 ? s.name : s.name.replace(/ \d$/, "") + " × " + n) + " infusion"; m.change = infChange(s, r.from, r.to); break;
        case "Skill gems":
          m.name = n === 1 ? "One skill gem" : n + " skill gems"; m.change = a.label + " → " + b.label; break;
        case "Relic books":
          m.name = s.name + " relic books"; m.change = a.label.replace(" books", "") + " → " + b.label; break;
        default:
          m.name = "Ark Grid side nodes"; m.change = (a.yours ? "yours" : a.label) + " → " + b.label;
      }
    });
    return out.sort(function (x, y) { return x.first - y.first; });
  }

  function renderPlan() {
    var T = C.T, host = clear($("tiers"));
    // the ladder at a glance
    var run = 0, runD = 0, rows = [];
    T.cleared.slice(-2).forEach(function (g) { rows.push({ cls: "dim", cells: [full(g.cp), { t: g.label || "milestone", cls: "l" }, "cleared", "", ""] }); });
    T.tiers.forEach(function (t, i) {
      run += t.gold; runD += t.d;
      var a = el("a", { href: "#tier-" + i, text: full(t.gate.cp) });
      rows.push({ cells: [{ node: a }, { t: (t.gate.label || "milestone") + (t.reached ? "" : " · not reached"), cls: "l" }, t.reached ? fmt(t.gold) : "—", t.reached ? fmt(run) : "—", t.reached ? pct(runD, 0) : "—"] });
    });
    put("gates", el("div", { class: "panel" }, [el("div", { class: "scroll" }, [table(["Combat Power", { t: "Opens", cls: "l" }, "Gold for this step", "Gold from today", "Damage over today"], rows,
      who() + " at " + cpRound(C.cp) + " Combat Power. Prices: " + priceWords() + ".")])]));

    if (!T.tiers.length) host.appendChild(p("Nothing left that gold buys under " + fmt(pl.RATE_CAP) + " a percent. What remains is rolling for better lines.", "loading"));
    T.tiers.forEach(function (t, i) { host.appendChild(tierBlock(t, i)); });
    if (T.beyond) host.appendChild(tierBlock(T.beyond, T.tiers.length));

    var notes = [];
    notes.push("The walk stops when the next percent costs over " + fmt(pl.RATE_CAP) + " gold" + (C.plan.steps.length ? ", at about " + cpRound(C.plan.end.cp) + " Combat Power for this character" : "") + ".");
    if (S.drops) notes.push("Gear drops are read as the most likely grade of each raid's bonus loot arriving when the raid opens, on the slots it drops. In game that is weeks of clears and luck.");
    if (S.refine) notes.push("Refining is priced at its fee; each refine also needs an unrefined spare of the same slot and grade.");
    notes.push("Combat Power is the gate; the damage column is the same number read as damage, which holds for everything here except engravings and gems your class does not use.");
    $("plan-note").textContent = notes.join(" ");
  }

  function tierBlock(t, i) {
    var gate = t.gate, key = gate ? gate.cp : "beyond", open = S.openTier[key] != null ? S.openTier[key] : i === 0;
    var head = el("summary", null, [
      el("span", { class: "t-cp" }, [gate ? full(gate.cp) : "Past the last figure"]),
      el("span", { class: "t-name", text: gate ? (gate.label || "Combat Power milestone") + (t.reached ? "" : " · gold alone stops at " + cpRound(t.cpTo)) : "what is left under " + fmt(pl.RATE_CAP) + " a percent" }),
      el("span", { class: "t-num" }, [el("b", { text: fmt(t.gold) }), " gold"]),
      el("span", { class: "t-num" }, [el("b", { text: pct(t.d, 1) }), " damage"]),
      el("span", { class: "t-num wide" }, [cpRound(t.cpFrom) + " → ", el("b", { text: cpRound(t.cpTo) })])
    ]);
    var body = el("div", { class: "t-body" });
    var det = el("details", { class: "tier" + (t.reached || !gate ? "" : " short"), id: "tier-" + i }, [head, body]);
    function fill() {
      if (body.firstChild) return;
      if (gate && gate.raid) {
        var r = gate.raid, loot = Object.keys(r.loot).map(function (g) { return GRADE_NAME[g] + " " + r.loot[g] + "%"; }).join(", ");
        body.appendChild(p("Opens " + r.raid + " " + r.difficulty + ": " + full(r.gold) + " gold a week" + (r.tradable ? ", " + full(r.tradable) + " of it tradable in Party Mode" : ", character-bound") +
          ". It drops " + (r.drops === "both" ? "gear and accessories" : r.drops === "gear" ? "weapons and armour" : "accessories") + "; its bonus loot is " + loot + ".", "t-raid"));
      }
      body.appendChild(el("div", { class: "up-head", "aria-hidden": "true" }, [el("span", { text: "Upgrade" }), el("span", { text: "Gold" }), el("span", { text: "Damage" }), el("span", { class: "wide", text: "Combat Power" }), el("span", { class: "wide", text: "Gold per 1%" })]));
      rowsOf(t).forEach(function (m) { body.appendChild(rowBlock(m, key)); });
    }
    if (open) { det.open = true; fill(); }
    det.addEventListener("toggle", function () { S.openTier[key] = det.open; if (det.open) fill(); });
    return det;
  }

  function rowBlock(m, tierKey) {
    var key = tierKey + "|" + m.key;
    var head = el("summary", null, [
      el("span", { class: "up-name" }, [el("span", { class: "key", style: "--c:" + COLORS[m.group], title: m.group }), el("span", null, [el("b", { text: m.name }), " ", el("span", { class: "chg", text: m.change })])]),
      el("span", { class: "num", text: m.gold > 0 ? fmt(m.gold) : "no gold" }),
      el("span", { class: "num", text: pct(m.d) }),
      el("span", { class: "num wide", text: "+" + full(Math.round(m.cp)) }),
      el("span", { class: "num wide", text: m.gold > 0 ? rate(m.gold, m.d) : "—" })
    ]);
    var body = el("div", { class: "up-body" });
    var det = el("details", { class: "up" }, [head, body]);
    function fill() { if (!body.firstChild) body.appendChild(detail(m)); }
    if (S.openRow[key]) { det.open = true; fill(); }
    det.addEventListener("toggle", function () { S.openRow[key] = det.open; if (det.open) fill(); });
    return det;
  }

  // ---- what one upgrade is, in full ----

  function facts(list) {
    var d = el("dl", { class: "facts" });
    list.forEach(function (f) { if (f) d.appendChild(el("div", null, [el("dt", { text: f[0] }), el("dd", { text: f[1] })])); });
    return d;
  }
  function block(title, kids) { return el("div", { class: "d-block" }, [el("h5", { text: title })].concat(kids)); }
  function bullets(items) { return el("ul", null, items.filter(Boolean).map(function (t) { return el("li", { text: t }); })); }
  /** Materials: [name, quantity, gold each or null, gold or null]. */
  function mats(list, caption) {
    var sum = 0, rows = list.map(function (x) {
      if (x[3] != null) sum += x[3];
      return { cells: [x[0], x[1] == null ? "" : (x[1] >= 100 ? full(x[1]) : trim(x[1], 1)), x[2] == null ? "" : (Math.abs(x[2]) >= 1e5 ? fmt(x[2]) : Math.abs(x[2]) >= 100 ? full(x[2]) : trim(x[2], 1)), x[3] == null ? "—" : fmt(x[3])] };
    });
    rows.push({ cls: "total", cells: ["All of it", "", "", fmt(sum)] });
    return el("div", { class: "scroll" }, [table(["You need", "How many", "Gold each", "Gold"], rows, caption, "dense")]);
  }
  /** What is left of a system past where this upgrade ends: the gold and damage of taking it to its last option. */
  function restOf(s, from) {
    var st = M.cloneState(C.plan.end.state), last = s.options.length - 1;
    if (s.group === "Infusion" || from >= last) return null;
    return { gold: s.options[last].cost - s.options[from].cost, d: M.gainOf(s, st, from, last), label: s.options[last].label };
  }

  function detail(m) {
    var kids = [], P = S.prices;
    kids.push(facts([
      ["This upgrade", m.change],
      ["Gold", m.gold > 0 ? full(m.gold) : "none"],
      ["Damage", pct(m.d) + (m.n > 1 ? " in all" : "")],
      ["Combat Power", "+" + full(Math.round(m.cp))],
      m.gold > 0 ? ["Gold per 1%", rate(m.gold, m.d)] : null
    ]));
    var f = DETAIL[m.group](m, P);
    if (f.need) kids.push(block("What it takes", f.need));
    kids.push(block("Where it comes from", [bullets(f.where)]));
    kids.push(block("How it works", f.how.map(function (t) { return p(t); }).concat([el("p", null, [el("a", { href: "#" + ANCHOR[m.group], text: "The math behind " + (m.group === "Gear drops" ? "gear grades and refining" : m.group.toLowerCase()) + " ↓" })])])));
    if (f.rest) kids.push(block("The rest of this system", f.rest));
    return el("div", { class: "detail" }, kids);
  }

  var DETAIL = {
    "Slot honing": function (m, P) {
      var need = {}, tries = 0, levels = 0, names = [], tab = null;
      m.parts.forEach(function (r) {
        var s = r.sys; tab = M.honeTable(s.kind); names.push(s.name);
        for (var i = r.from; i < r.to; i++) {
          var d = s.detail[i];
          need.stones = (need.stones || 0) + d.stones; need.fusion = (need.fusion || 0) + d.fusion; need.fee = (need.fee || 0) + d.gold;
          need.juice = (need.juice || 0) + tab.juiceQty[i] * d.juiced; tries += d.tries; levels++;
        }
      });
      var stone = tab.stone === "destruction" ? "Destruction Stone of Life" : "Guardian Stone of Life", juice = tab.juice === "ember" ? "Great Ember" : "Great Needle";
      var list = [[stone, need.stones, P.stone[tab.stone], need.stones * P.stone[tab.stone]], ["Lumenter fusion material", need.fusion, P.fusion, need.fusion * P.fusion]];
      if (need.juice > 0.05) list.push([juice + " (booster)", need.juice, P.juice[tab.juice], need.juice * P.juice[tab.juice]]);
      list.push(["Honing fee, gold", null, null, need.fee]);
      var s0 = m.parts[0].sys, rest = restOf(s0, m.parts[0].to);
      return {
        need: [mats(list, "On average: " + plural(levels, "level") + (m.n > 1 ? " across " + names.join(", ") : "") + ", about " + dec(tries, 1) + " tries. Luck moves it either way; the pity bar caps the worst case."),
          p("The booster is counted on the tries where its dose costs less than the try it saves" + (need.juice > 0.05 ? "." : ": at these prices that is none of them."), "note")],
        where: [
          "Stones of Life, fusion material and boosters are all sold on the Market; that is the price used here.",
          "Bound Stones of Life come from Adventurer Requests (five a day) and raid clears, and spend before any gold does.",
          "The fee is paid in gold on every try, successful or not."
        ],
        how: [
          "Honing now belongs to the slot, not the piece: it stays when the gear in the slot changes. Eight slots take it, each to +25.",
          "A level does not add to the piece. It adds amplification to one shared pool, and the pool multiplies your whole base attack by 1 + amplification ÷ 14,000. That is why a level on armour is worth nearly what the same level on the weapon is.",
          "Each try has the listed chance; failed tries fill a pity bar and the next try is certain once it is full."
        ],
        rest: rest && rest.d > 0.01 ? [p(s0.name + " from " + s0.options[m.parts[0].to].label + " to +25 is " + fmt(rest.gold) + " more gold for " + pct(rest.d) + ", " + rate(rest.gold, rest.d) + " a percent on average. The last levels carry most of that.")] : null
      };
    },

    "Refining": function (m, P) {
      var s = m.parts[0].sys, steps = 0, names = [];
      m.parts.forEach(function (r) { steps += r.to - r.from; names.push(r.sys.name); });
      var list = [["Unrefined spare, same slot, " + GRADE_NAME[s.grade], steps, null, null], ["Refining fee, gold", steps, s.fee, steps * s.fee]];
      var from = GAME.raids.list.filter(function (r) { return r.loot[s.grade]; }).map(function (r) { return r.raid + " " + r.difficulty + " (" + r.loot[s.grade] + "%)"; });
      return {
        need: [mats(list, plural(steps, "refine") + (m.n > 1 ? " across " + names.join(", ") : "") + ". Each one feeds the piece an unrefined copy of itself."),
          s.fee ? null : p(GAME.gear.refineFee.silverNote, "note")].filter(Boolean),
        where: [
          "The spare cannot be bought: it has to drop. " + (from.length ? GRADE_NAME[s.grade] + " pieces are in the bonus loot of " + from.join(", ") + "." : "No raid lists " + GRADE_NAME[s.grade] + " pieces in its bonus loot: they come from the transfer only."),
          "Belgardin drops weapons and armour, Serca drops accessories, Horizon Cathedral drops both.",
          "Keep every unrefined duplicate of a slot you wear until that slot is at refine 5."
        ],
        how: [
          "Every piece refines five times. A refine is +5 item level on that piece, which multiplies its weapon power or main stat by 1.02834.",
          "On Ancient gear each refine also opens one refine line on the piece, five in all, which is where tuning stones go.",
          "A grade is 25 item levels, the same as five refines: a fully refined piece equals an unrefined piece one grade up."
        ],
        rest: null
      };
    },

    "Refine lines": function (m, P) {
      var r = m.parts[0], s = r.sys, a = s.options[r.from], b = s.options[r.to], LN = GAME.gear.lines;
      var n = s.count * (b.rerolls - a.rerolls), w = s.pieceClass === "weaponTypes", fee = LN.rerollGold[s.pieceClass], shop = LN.stoneShop.stonesOfLifeEach * (w ? P.stone.destruction : P.stone.guardian);
      var cap = LN.stoneShop.weeklyCap, week = w ? cap.weapon + cap.treasure : cap.armor + cap.accessory;
      return {
        need: [mats([
          [(w ? "Weapon and treasure" : "Armour and accessory") + " tuning stones", n, shop, n * shop],
          ["Reroll fee, gold", n, fee, n * fee]
        ], "On average, over the " + s.count + " lines of this kind your Ancient pieces hold once refined: reroll each until it shows " + b.label + ", " + dec(b.rerolls, 1) + " rerolls a line."),
          p("With stones you already hold, only the fee is gold: " + fmt(n * fee) + ", " + rate(n * fee, m.d) + " a percent. The shop sells " + week + " of these stones a week, so this is about " + plural(Math.ceil(n / week), "week") + " of shop stones.", "note")],
        where: [
          "Tuning stones cannot be traded. Free ones come from Adventurer Requests, the weekly Guardian Frontier reward and raid clears.",
          "The growth material shop sells them for 1,000 Stones of Life each: 5 weapon and 5 treasure stones a week for Destruction Stones, 15 armour and 15 accessory stones for Guardian Stones. That is the gold price used here.",
          "Tier 5 accessories arrive with the Charnier raid and start their lines from nothing: hold accessory stones if that is close."
        ],
        how: [
          "An Ancient piece opens one line per refine, five a piece. Lines 1, 2 and 4 roll from one table and lines 3 and 5 from another.",
          "A tuning stone rerolls one line; you keep the old roll or take the new one. Rolling until a line meets a floor costs (1 − chance) ÷ chance rerolls on average.",
          "Weapon power, flat attack and main stat go into base attack; Maximization and Proficiency go into their own row of the formula."
        ],
        rest: null
      };
    },

    "Infusion": function (m, P) {
      var INF = GAME.infusion, list = [], names = [], s = m.parts[0].sys, r0 = m.parts[0], a = s.options[r0.from], b = s.options[r0.to];
      var n = a.si === b.si ? b.infusions - a.infusions : b.infusions, k = m.parts.length, treasure = s.infKind === "treasure";
      m.parts.forEach(function (r) { names.push(r.sys.name); });
      if (a.si !== b.si) {
        var market = s.slot.replace(/\d$/, "");
        list.push([cap(market) + " scroll, grade " + b.scroll, k, P.scroll[market][b.scroll], k * P.scroll[market][b.scroll]]);
        list.push(["Pheons, " + INF.scrolls.pheonFee + " a scroll", k * INF.scrolls.pheonFee, P.pheon, k * INF.scrolls.pheonFee * P.pheon]);
      }
      if (n) {
        list.push([(treasure ? "Treasure" : "Accessory") + " cores, " + INF.coresPerInfusion + " an infusion", k * n * INF.coresPerInfusion, P.core[s.infKind], k * n * INF.coresPerInfusion * P.core[s.infKind]]);
        list.push(["Infusion fee, gold", k * n, INF.goldPerInfusion[s.infKind], k * n * INF.goldPerInfusion[s.infKind]]);
      }
      var def = a.si !== b.si ? INF.scrolls.accessory[b.scroll] : null;
      return {
        need: [mats(list, (k > 1 ? names.join(", ") + ": " : "") + (a.si !== b.si ? "the scroll sets the slot to rank " + def.rank + " with its three lines" + (n ? ", then " + plural(n, "infusion") + " each" : "") : plural(n, "infusion") + (k > 1 ? " each" : "")) +
          ". Average rank " + dec(a.meanRank, 1) + " → " + dec(b.meanRank, 1) + "."),
          a.si !== b.si && a.scroll ? p("The scroll replaces what the slot holds now (your grade " + a.scroll + " scroll" + (a.infusions ? " and " + plural(a.infusions, "infusion") : "") + "). Nothing of that comes back, and the plan has counted it.", "note") : null,
          n ? p("The infusion count is where the next rank's average falls. Rank and lines are both luck: stop early if you land it, and save a set the moment it beats what you hold.", "note") : null].filter(Boolean),
        where: [
          treasure ? "Treasure cores are sold on the Market and come from Adventurer Requests and raids." : "Accessory cores are sold on the Market and come from Adventurer Requests and raids.",
          s.slot === "halidom" || s.slot === "bracelet" ? "No scrolls exist for this slot: rolling is the only way." :
            s.slot === "sigil" ? "A sigil scroll only comes from an old bracelet in the transfer and cannot be traded." :
            "Scrolls are made from Tier 4 accessories and sold on the Market; using one costs " + INF.scrolls.pheonFee + " Pheons. Grade 1 is the best.",
          "Progress belongs to the slot and stays when the item in it changes."
        ],
        how: [
          "Eight slots take infusion. One infusion costs " + INF.coresPerInfusion + " cores and a fee and does two things: it adds experience toward the slot's rank, 1 to 11, with a small chance to jump a rank, and it rolls three new lines that you may save over the old three.",
          "Rank multiplies whatever the saved lines give, by 0.85 + 0.15 × rank. Lines are Skill Power, Skill Damage, flat attack or main stat, each in five grades.",
          "A scroll skips the rolling: it sets a rank and three fixed lines at once. Up to about grade 4 it costs less than the infusions it replaces."
        ],
        rest: null
      };
    },

    "Skill gems": function (m, P) {
      var s = m.parts[0].sys, r = m.parts[0], a = s.options[r.from], b = s.options[r.to], n = m.parts.length;
      var list = [["Level " + b.level + " gem", n, P.gem[b.level], n * P.gem[b.level]]];
      if (a.level) list.push(["Sell back: level " + a.level + " gem", n, -P.gem[a.level], -n * P.gem[a.level]]);
      var rest = restOf(s, r.to);
      return {
        need: [mats(list, "Bought at the level and the old gem sold. Fusing your own instead takes three of a level for one of the next."),
          p("Selling pays a market fee the plan does not count; fusing spare gems you hold avoids it.", "note")],
        where: [
          "Gems are tradable: the Market, or fuse three of a level into one of the next (two level 11 make a level 12).",
          "Tier 4 gems kept their level in the transfer and became Luminous gems.",
          "Gems are the only purchase here that sells back."
        ],
        how: [
          "Eleven gems. Each adds attack percent to base attack and its own share of the gem row in the formula, so a gem counts whatever skill it sits on.",
          "A level is worth about the same half percent every time and costs three times the last, so gold per 1% triples each level."
        ],
        rest: rest && rest.d > 0.01 ? [p("One gem from level " + b.level + " to 12 is " + fmt(rest.gold) + " more gold for " + pct(rest.d) + ".")] : null
      };
    },

    "Relic books": function (m, P) {
      var r = m.parts[0], s = r.sys, per = GAME.engravings.booksPerStep, n = (r.to - r.from) * per, rest = restOf(s, r.to);
      return {
        need: [mats([[s.name + " relic engraving book", n, P.book[s.name], n * P.book[s.name]]], "Five books a step, twenty to finish an engraving.")],
        where: [
          "Relic engraving books are tradable and sold on the Market.",
          "Every damage engraving gains the same per step, so the cheapest book is always the best buy: " + M.given.engravings.slice().sort(function (x, y) { return P.book[x] - P.book[y]; })[0] + " at these prices."
        ],
        how: [
          "Each engraving is its own row in the Combat Power formula: 1,500 bp, plus 75 bp for every five relic books, plus 75 bp for every level of its slot.",
          "Slot levels come from Engraving Manuals, which are not tradable. They are in the no-gold list below."
        ],
        rest: rest && rest.d > 0.01 ? [p("The remaining " + (GAME.engravings.steps - r.to) * per + " books are " + fmt(rest.gold) + " for " + pct(rest.d) + ".")] : null
      };
    },

    "Ark Grid": function (m, P) {
      var r = m.parts[0], s = r.sys, a = s.options[r.from], b = s.options[r.to], rest = restOf(s, r.to);
      function nodes(o) { return o.nodes.attack + " / " + o.nodes.additional + " / " + o.nodes.boss; }
      return {
        need: [facts([["Side-node levels", nodes(a) + " → " + nodes(b) + " (attack / additional damage / boss damage)"], ["Astrogems, gold", fmt(m.gold) + " on average"]]),
          p("Ark Grid costs are the site's NA astrogem figures for reaching each band from nothing, scaled by the Ark Grid setting under Other. Your own nodes are placed between bands by what they are worth, so read this one as a rough figure.", "note")],
        where: [
          "Astrogems are tradable: the Market, or cut your own from Ark Grid gems (Adventurer Requests hand those out).",
          "Cores drop and are not bought; the page takes six Relic cores as given."
        ],
        how: [
          "Astrogems set in the grid add points to three side nodes: attack power, additional damage and boss damage, each to level 120.",
          "Each node is its own row in the formula, so the three multiply. The bands (B, B+, A- and on) are the grades the site's astrogem calculator gives a grid."
        ],
        rest: rest && rest.d > 0.01 ? [p("From " + b.label + " to S is " + fmt(rest.gold) + " more for " + pct(rest.d) + ".")] : null
      };
    },

    "Gear drops": function (m) {
      var ev = m.event, r = ev.raid, names = m.slots.map(function (s) { return PL.SLOT_NAME[s]; });
      var loot = Object.keys(r.loot).map(function (g) { return GRADE_NAME[g] + " " + r.loot[g] + "%"; }).join(", ");
      return {
        need: [facts([["Pieces replaced", names.join(", ")], ["New grade", GRADE_NAME[ev.grade] + ", unrefined (item level " + GAME.gear.gradeItemLevel[ev.grade] + ")"], ["Gold", "none: clears and time"]]),
          p("This is the plan's guess at what " + ev.label + " hands you: its bonus loot is " + loot + ", and " + GRADE_NAME[ev.grade] + (ev.late ? " is counted one step after the raid opens, as the less likely grade." : " is the most likely.") + " Which slots a raid fills is published only as \"gear\" and \"accessories\". Turn \"Gear from the raids you open\" off to plan without it.", "note")],
        where: [
          r.raid + " " + r.difficulty + ", entry " + full(r.cp) + " Combat Power, " + full(r.gold) + " gold a week.",
          "The clear drops pieces; the paid bonus loot rolls a grade at the odds above. Odds of the clear's own drops are not published.",
          "A new piece arrives unrefined. The slot keeps its honing and its infusion."
        ],
        how: [
          "Gear has six grades, 25 item levels apart: Uncommon 1675, Rare 1700, Epic 1725, Legendary 1750, Relic 1775, Ancient 1800. Each 5 item levels multiplies the piece's stat by 1.02834.",
          "Only Ancient pieces open refine lines.",
          "Gear cannot be bought, which is why a character's Combat Power is capped by the raids it can enter."
        ],
        rest: null
      };
    }
  };

  // ---- what costs no gold ----

  function renderFree() {
    var st = C.sol.state, base = C.sol.ln, rows = [];
    function gain(f) { var c = M.cloneState(st); f(c); return 100 * (M.lnCP(c) - base); }
    var E = GAME.engravings, top = E.slotLevels;
    var dSlots = gain(function (c) { c.slotLevels = c.slotLevels.map(function () { return top; }); });
    var manuals = 0; S.char.slotLevels.forEach(function (L) { for (var i = L; i < top; i++) manuals += E.manualsPerSlotLevel[i]; });
    rows.push({ cells: ["Engraving slots to level " + top, dSlots > 0.005 ? pct(dSlots, 1) : "done", { t: dSlots > 0.005 ? "About " + full(manuals) + " Engraving Manuals and silver. Manuals are untradable: 15 to 25 a week from Adventurer Requests. Put every one into a slot." : "All five slots are at level " + top + ".", cls: "l" }] });

    var LN = GAME.gear.lines, fee = 0, stones = 0, lst = M.cloneState(st);
    P2.LINE_CLASSES.forEach(function (lc) {
      var s = C.byId["line:" + lc.id]; if (!s || s.options.length < 2 || s.start >= 1) return;
      var n = M.lineCounts(st.gear)[lc.id], o = s.options[1];
      s.apply(lst, o); stones += n * o.rerolls; fee += n * o.rerolls * LN.rerollGold[lc.pieceClass];
    });
    var dLines = 100 * (M.lnCP(lst) - base);
    rows.push({ cells: ["Free tuning stones on open refine lines", dLines > 0.005 ? pct(dLines, 1) : "—", { t: dLines > 0.005 ? "Reroll every open line to any damage line: about " + full(stones) + " stones and " + fmt(fee) + " gold in fees. Stones come from Adventurer Requests, the Guardian Frontier and raids." : "Refine lines open on Ancient pieces as they are refined. This character has none open that still sit as rolled.", cls: "l" }] });

    var dRef = gain(function (c) { for (var s in c.gear) c.gear[s] = { grade: c.gear[s].grade, refine: GAME.gear.maxRefine }; });
    var todo = 0; PL.SLOTS.forEach(function (s) { todo += GAME.gear.maxRefine - S.char.gear[s].refine; });
    rows.push({ cells: ["Refine every piece to 5", dRef > 0.005 ? pct(dRef, 1) : "done", { t: dRef > 0.005 ? plural(todo, "spare piece") + " of the right slot and grade, which only drop. " + (S.refine ? "The plan counts these at their fee." : "Left out of the plan: you turned refining off.") : "Every piece is at refine 5.", cls: "l" }] });

    var empty = PL.INFUSE.filter(function (s) { return !S.char.inf[s].scroll && !S.char.inf[s].n; });
    rows.push({ cells: ["Scrolls from the transfer", S.ledger ? "counted" : "—", { t: S.ledger ? "Every accessory and the best bracelet became a scroll in the mail. The page has already applied them; in game, use them before buying anything." + (empty.length ? " Empty: " + empty.map(function (s) { return PL.SLOT_NAME[s].toLowerCase(); }).join(", ") + "." : "") : "A fresh character has none.", cls: "l" }] });
    rows.push({ cells: ["Bound materials", "—", { t: "Adventurer Requests (five a day) hand out Stones of Life, cores, tuning stones, gems and bound gold. They cover much of the first tiers, so read those tiers' gold as a ceiling.", cls: "l" }] });
    put("free-table", table(["What", "Worth", { t: "What it takes", cls: "l" }], rows, "On " + who().replace(/^A /, "a ") + " as it stands."));
  }

  // ───────────────────────── the math sections ─────────────────────────

  // ---- combat power ----

  function renderCP() {
    var q = C.parts, CPg = GAME.combatPower;
    $("cp-sub").textContent = who() + ", term by term. Average item level " + trim(q.itemLevel, 1) + ".";
    function x(v) { return "×" + dec(v, 3); }
    var rows = [
      { cells: ["Main stat", full(q.ms), ""] },
      { cells: ["Weapon power" + (q.wpPct ? ", +" + dec(q.wpPct, 1) + "% from lines" : ""), full(q.wp * (1 + q.wpPct / 100)), ""] },
      { cells: ["√(main stat × weapon power ÷ 6)", full(q.raw), ""] },
      { cells: ["Flat attack", full(q.flat), ""] },
      { cells: ["Amplification", full(q.amp), x(1 + q.amp / CPg.ampPerUnit)] },
      { cells: ["Attack %", dec(q.atkPct, 2) + "%", x(1 + q.atkPct / 100)] },
      { cls: "total", cells: ["Base attack", full(q.baseAttack), ""] }
    ];
    q.rows.forEach(function (r, i) { rows.push({ cls: i ? null : "sep", cells: [r.name, full(r.bp) + " bp", x(1 + r.bp / 1e4)] }); });
    rows.push({ cls: "dim", cells: ["Given: stats, cards, six cores", "", x(M.givenFactor())] });
    if (S.cpActual > 0) {
      rows.push({ cls: "total", cells: ["The page's sum", full(q.cp), ""] });
      rows.push({ cls: "dim", cells: ["Scaled to the figure you entered", "", x(C.scale)] });
    }
    rows.push({ cls: "total", cells: ["Combat Power", full(q.cp * C.scale), ""] });
    put("cp-parts", table(["Term", "Value", "Factor"], rows));

    var more = [
      ["+100 amplification", worth(q, "amp", 100)],
      ["+1% attack", worth(q, "atk", 1)],
      ["+1,000 flat attack", worth(q, "flatAttack", 1000)],
      ["+1% weapon power", worth(q, "weaponPowerPct", (100 + q.wpPct) * 0.01)],
      ["+1% main stat", worth(q, "mainStat", q.ms * 0.01)],
      ["+100 bp in the gem row", worth(q, "gemBp", 100)],
      ["+100 bp in the infusion row", worth(q, "lineBp", 100)],
      ["+75 bp on one engraving", worth(q, "engBp", 75)]
    ];
    put("cp-next", table(["One more of", "Worth, D"], more.map(function (m) { return { cells: [m[0], dec(m[1], 3)] }; })));
  }

  // ---- slot honing ----

  function honeSeries() {
    return HONE_TABS.map(function (t, i) {
      var s = C.byId[t[1]];
      return { name: t[2], color: "var(--s" + (i + 1) + ")", pick: C.sol.pick[t[1]], steps: M.steps(s, C.sol), sys: s, kind: t[0] };
    });
  }

  function renderHoning() {
    var series = honeSeries(), ref = C.next ? C.next.rate : null;
    var leg = clear($("hone-legend"));
    series.forEach(function (s) { leg.appendChild(el("li", null, [el("i", { class: "line-key", style: "--c:" + s.color }), s.name])); });
    if (ref) leg.appendChild(el("li", null, [el("i", { class: "line-key", style: "--c:var(--muted);border-top-style:dashed;width:22px" }), "your next purchase, " + fmt(ref) + " a percent"]));
    lineChart($("hone-chart"), series, ref);

    Array.prototype.forEach.call($("hone-tabs").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === S.honeKind)); });
    var cur = series.filter(function (s) { return s.kind === S.honeKind; })[0], tab = M.honeTable(cur.kind), prev = 0;
    var rows = cur.steps.map(function (st, i) {
      var d = cur.sys.detail[i], plain = M.honeLevel(tab, i, S.prices, 0), amp = tab.ampTotal[i] - prev;
      prev = tab.ampTotal[i];
      var share = d.juiced / d.tries;
      return {
        cls: i + 1 === cur.pick ? "here" : (i + 1 < cur.pick ? "dim" : null),
        cells: [{ node: nm("+" + (i + 1), i + 1 === cur.pick, "you are here") }, trim(tab.ratePct[i], 1) + "%", full(d.perTry) + " + " + full(d.juice), dec(plain.tries, 2) + " → " + dec(d.tries, 2),
          share > 0.995 ? "every try" : share < 0.005 ? "none" : Math.round(share * 100) + "%", fmt(d.cost), "+" + amp, dec(st.damage, 2), rate(st.gold, st.damage)]
      };
    });
    put("hone-table", table(["Level", "Rate", "Try + dose", "Tries", "Boosted", "Level", "Amp.", "D", "Gold per 1%"], rows,
      cur.name + (cur.kind === "armor" ? " (your helmet slot shown)" : "") + ": stones are " + (tab.stone === "destruction" ? "Destruction" : "Guardian") + " Stones of Life, the booster is the Great " + (tab.juice === "ember" ? "Ember" : "Needle") +
      ". Try, dose and level are gold; tries are without the booster → as bought.", "dense"));
  }

  /** Gold per 1% by level, one line a slot kind, log scale, with a crosshair that reads all three; `ref` draws a dashed line at that rate. */
  function lineChart(host, series, ref) {
    var NS = "http://www.w3.org/2000/svg", W = 760, H = 300, L = 54, R = 14, T = 12, B = 36;
    function sv(tag2, attrs) { var e = document.createElementNS(NS, tag2); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
    var lo = Infinity, hi = 0;
    series.forEach(function (s) { s.steps.forEach(function (st) { var r = st.gold / st.damage; if (isFinite(r)) { lo = Math.min(lo, r); hi = Math.max(hi, r); } }); });
    if (ref) { lo = Math.min(lo, ref); hi = Math.max(hi, ref); }
    var a = Math.log10(lo) - 0.15, z = Math.log10(hi) + 0.15;
    function X(i) { return L + (W - L - R) * i / 24; }
    function Y(v) { return T + (H - T - B) * (1 - (Math.log10(v) - a) / (z - a)); }
    clear(host);
    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img", tabindex: "0", "aria-label": "Gold per 1% for each honing level, by slot kind. The table below has every value." });
    svg.appendChild(sv("line", { class: "axisline", x1: L, x2: W - R, y1: H - B, y2: H - B }));
    for (var e = Math.ceil(a); e <= Math.floor(z); e++) {
      svg.appendChild(sv("line", { class: "gridline", x1: L, x2: W - R, y1: Y(Math.pow(10, e)), y2: Y(Math.pow(10, e)) }));
      var t = sv("text", { class: "ax-t", x: L - 8, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end" }); t.textContent = gLabel(Math.pow(10, e)); svg.appendChild(t);
    }
    [1, 5, 10, 15, 20, 25].forEach(function (lv) {
      var tx = sv("text", { class: "ax-t", x: X(lv - 1), y: H - B + 16, "text-anchor": "middle" }); tx.textContent = "+" + lv; svg.appendChild(tx);
    });
    var ttl = sv("text", { class: "ax-title", x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle" }); ttl.textContent = "Honing level"; svg.appendChild(ttl);
    if (ref) svg.appendChild(sv("line", { class: "refline", x1: L, x2: W - R, y1: Y(ref), y2: Y(ref) }));
    series.forEach(function (s) {
      var d = s.steps.map(function (st, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(st.gold / st.damage).toFixed(1); }).join(" ");
      var path = sv("path", { class: "series", d: d }); path.style.stroke = s.color; svg.appendChild(path);
    });
    var cross = sv("line", { class: "cross", y1: T, y2: H - B, x1: 0, x2: 0, visibility: "hidden" });
    svg.appendChild(cross);
    var dots = series.map(function (s) { var c = sv("circle", { r: 4.5, visibility: "hidden", stroke: "var(--surface)", "stroke-width": 2 }); c.style.fill = s.color; svg.appendChild(c); return c; });
    host.appendChild(svg);
    var tip = el("div", { class: "tip", style: "display:none" });
    host.appendChild(tip);
    var at = -1;
    function show(i) {
      at = Math.max(0, Math.min(24, i));
      cross.setAttribute("x1", X(at)); cross.setAttribute("x2", X(at)); cross.setAttribute("visibility", "visible");
      clear(tip).appendChild(el("p", { class: "t", text: "+" + at + " → +" + (at + 1) }));
      series.forEach(function (s, k) {
        var st = s.steps[at], r = st.gold / st.damage;
        dots[k].setAttribute("cx", X(at)); dots[k].setAttribute("cy", Y(r)); dots[k].setAttribute("visibility", "visible");
        tip.appendChild(el("div", { class: "r" }, [el("i", { style: "--c:" + s.color }), el("b", { text: fmt(r) }), el("span", { text: s.name })]));
      });
      tip.style.display = "block";
      var box = svg.getBoundingClientRect(), px = X(at) / W * box.width;
      tip.style.left = Math.min(Math.max(px + 12, 0), Math.max(0, box.width - tip.offsetWidth)) + "px";
      if (px + 12 + tip.offsetWidth > box.width) tip.style.left = Math.max(0, px - 12 - tip.offsetWidth) + "px";
      tip.style.top = "8px";
    }
    function hide() { at = -1; tip.style.display = "none"; cross.setAttribute("visibility", "hidden"); dots.forEach(function (c) { c.setAttribute("visibility", "hidden"); }); }
    svg.addEventListener("pointermove", function (ev) {
      var box = svg.getBoundingClientRect(), vx = (ev.clientX - box.left) / box.width * W;
      show(Math.round((vx - L) / (W - L - R) * 24));
    });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowRight") { show(at < 0 ? 0 : at + 1); ev.preventDefault(); }
      else if (ev.key === "ArrowLeft") { show(at < 0 ? 24 : at - 1); ev.preventDefault(); }
      else if (ev.key === "Escape") hide();
    });
  }

  // ---- refining ----

  function renderRefining() {
    var st = C.sol.state, rows = PL.SLOTS.map(function (slot) {
      var s = C.refSys[slot], pc = S.char.gear[slot], cur = s.start, last = s.options.length - 1;
      var next = cur < last ? M.gainOf(s, M.cloneState(st), cur, cur + 1) : 0, all = cur < last ? M.gainOf(s, M.cloneState(st), cur, last) : 0;
      return { cells: [PL.SLOT_NAME[slot], { t: GRADE_NAME[pc.grade], cls: "l" }, pc.refine, M.pieceLevel(pc), s.fee ? full(s.fee) : "silver", cur < last ? dec(next, 2) : "—", cur < last && s.fee ? rate(s.fee, next) : "—", cur < last ? dec(all, 2) : "done"] };
    });
    put("refine-table", table(["Piece", { t: "Grade", cls: "l" }, "Refine", "Item level", "Fee a refine", "Next refine, D", "Gold per 1%", "To refine 5, D"], rows,
      "Your sixteen pieces as they stand. A weapon-type piece carries weapon power and an armour or accessory piece main stat, so one refine is worth different amounts on each.", "dense"));
  }

  // ---- refine lines ----

  function renderLines() {
    var q = C.parts, LN = GAME.gear.lines, rows = [];
    [["weaponTypes", "Weapon, vambrace, halidom, sigil"], ["others", "Armour, belt, accessories, bracelet"]].forEach(function (pc) {
      ["A", "B"].forEach(function (pos) {
        rows.push({ head: pc[1] + " · lines " + LN.positions[pos].join(", ") });
        var junk = 100;
        Object.keys(LN[pos]).forEach(function (kind) {
          var v = LN[pos][kind][pc[0]], isPct = kind === "weaponPowerPct";
          function show(x) { return isPct ? trim(x, 2) + "%" : full(x); }
          junk -= LN[pos][kind].chancePct;
          rows.push({ cells: [LINE_KIND[kind], LN[pos][kind].chancePct + "%", show(v[0]) + " to " + show(v[1]), show(v[2]),
            dec(worth(q, kind, v[0]), 3) + " to " + dec(worth(q, kind, v[1]), 3), dec(worth(q, kind, v[2]), 3)] });
        });
        rows.push({ cls: "dim", cells: ["No damage", junk + "%", "", "", "0", ""] });
      });
    });
    put("line-odds", table(["Line", "Chance", "Range", "Flash", "Worth, D", "Flash, D"], rows));

    var total = 0; P2.LINE_CLASSES.forEach(function (lc) { total += C.byId["line:" + lc.id].count; });
    if (!total) { put("line-floors", el("p", { class: "loading", text: "Refine lines open on Ancient gear only, and this character wears none yet. The table fills in once a piece is Ancient." })); return; }
    // priced beside the character with every Ancient piece refined, so each line counted is open
    var st = M.cloneState(C.sol.state);
    if (S.refine) for (var slot in st.gear) if (st.gear[slot].grade === "ancient") st.gear[slot].refine = GAME.gear.maxRefine;
    var fr = [];
    P2.LINE_CLASSES.forEach(function (lc) {
      var s = C.byId["line:" + lc.id], fee = LN.rerollGold[lc.pieceClass], pick = C.sol.pick[s.id];
      if (!s.count) return;
      fr.push({ head: lc.id + " · " + s.count + " lines" });
      s.options.forEach(function (o, i) {
        if (i > 1 && i !== pick && i !== s.options.length - 1) return;
        var name = el("span", null, [o.label]); if (i === pick) name.appendChild(tag("you are here", true));
        if (!i) { fr.push({ cls: i === pick ? "here" : null, cells: [{ node: name }, "100%", "0", "0", "—", "—", "—"] }); return; }
        var d = M.gainOf(s, M.cloneState(st), 0, i), n = s.count * o.rerolls;
        fr.push({ cls: i === pick ? "here" : null, cells: [{ node: name }, dec(o.pKeep * 100, 1) + "%", dec(o.rerolls, 1), full(n), dec(d, 2), rate(n * fee, d), rate(o.cost, d)] });
      });
    });
    var shop = LN.stoneShop.stonesOfLifeEach;
    put("line-floors", table(["Reroll until", "Passes", "Rerolls a line", "Stones", "D", "Per 1%, stones in hand", "Per 1%, shop stones"], fr,
      "A reroll is one stone and " + full(LN.rerollGold.weaponTypes) + " gold on weapon-type pieces, " + full(LN.rerollGold.others) + " on the rest. A shop stone is " +
      full(shop * S.prices.stone.destruction) + " gold for weapon and treasure stones and " + full(shop * S.prices.stone.guardian) + " for armour and accessory stones at your prices."));
  }

  // ---- infusion ----

  function infText(o) {
    var a = [o.label.replace(/ \+ .*$/, "")];
    if (o.infusions) a.push(full(o.infusions) + " infusion" + (o.infusions === 1 ? "" : "s"));
    return a.join(" + ");
  }
  /** From what the slot holds: every way on from here that no cheaper way beats, cheapest first. */
  function waysFrom(s) {
    var st = M.cloneState(C.sol.state), cur = s.start, pts = [{ j: cur, gold: 0, d: 0 }];
    s.options.forEach(function (o, j) {
      if (j === cur) return;
      var gold = s.move(cur, j); if (!(gold >= 0)) return;
      pts.push({ j: j, gold: gold, d: M.gainOf(s, st, cur, j) });
    });
    pts.sort(function (a, b) { return a.gold - b.gold || b.d - a.d; });
    var hull = [];
    pts.forEach(function (q) {
      if (hull.length && q.d <= hull[hull.length - 1].d + 0.005) return;
      while (hull.length > 1) {
        var a = hull[hull.length - 2], b = hull[hull.length - 1];
        if ((b.gold - a.gold) * (q.d - b.d) >= (q.gold - b.gold) * (b.d - a.d)) hull.pop(); else break;
      }
      hull.push(q);
    });
    return hull;
  }

  function renderInfusion() {
    var INF = GAME.infusion, P = S.prices;
    function five(a, f) { return a.map(f).join(" / "); }
    var rows = ["skillPower", "skillDamage", "flatAttack", "mainStat"].map(function (k) {
      function vals(kind) {
        if (k === "flatAttack" || k === "mainStat") return five(INF.rank1[kind][k], full);
        return five(INF.lineBp[kind][k], function (g) { return trim(g[0] / 100, 2); }) + "%";
      }
      return { cells: [INF_KIND[k] + (k === "skillPower" || k === "skillDamage" ? ", as Combat Power" : ""), INF.kindPct[k] + "%", vals("treasure"), vals("accessory")] };
    });
    rows.push({ cls: "dim", cells: [INF_KIND.none, INF.kindPct.none + "%", "", ""] });
    put("inf-lines", table(["One line rolls", "Chance", "Halidom or sigil, by grade", "Accessory or bracelet, by grade"], rows,
      "Grades lowest to highest roll at " + INF.gradePct.join(" / ") + "%. Three lines a roll: " + dec(Math.pow(INF.kindPct.none / 100, 3) * 100, 1) + "% of rolls are three blanks."));

    var per = { treasure: INF.coresPerInfusion * P.core.treasure + INF.goldPerInfusion.treasure, accessory: INF.coresPerInfusion * P.core.accessory + INF.goldPerInfusion.accessory };
    var run = 0;
    var rr = M.rankSteps().map(function (r) {
      run += r.mean;
      return { cells: [{ node: nm(r.rank + " → " + (r.rank + 1)) }, full(r.xp) + " / " + r.perInfusion, trim(r.jumpPct, 1) + "%", r.most, dec(r.mean, 1), dec(run, 0), fmt(run * per.treasure), fmt(run * per.accessory)] };
    });
    put("inf-rank", table(["Rank", "XP / an infusion", "Jump", "At most", "Average", "From rank 1", "Gold, halidom", "Gold, accessory"], rr,
      "Infusions a rank takes at most and on average, then the running average from rank 1 and its gold. One infusion is " + full(per.treasure) + " gold on the halidom and sigil and " + full(per.accessory) + " on an accessory or the bracelet at your prices.", "dense"));

    Array.prototype.forEach.call($("inf-tabs").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === S.infSlot)); });
    var s = C.byId["inf:" + S.infSlot], hull = waysFrom(s);
    var ways = hull.map(function (pt, i) {
      var o = s.options[pt.j], prev = hull[i - 1];
      return { cls: i ? null : "here", cells: [{ node: nm(infText(o), !i, "you are here") }, i ? fmt(pt.gold) : "—", dec(o.meanRank, 1), i ? dec(pt.d, 2) : "—", i ? rate(pt.gold - prev.gold, pt.d - prev.d) : "—"] };
    });
    put("inf-ways", table(["Way", "Gold from here", "Rank", "D over today", "Gold per 1% over the row above"], ways,
      "Your " + s.name.toLowerCase() + " slot from what it holds: each row is the best use of that much gold. A bought scroll replaces the one in the slot."));

    var market = S.infSlot.replace(/\d$/, "");
    if (!P.scroll[market]) {
      put("inf-scrolls", el("p", { class: "note", text: S.infSlot === "sigil" ? "Sigil scrolls come only from an old bracelet and cannot be traded: past the one you were handed, rolling is the only way." : "No scrolls exist for this slot: rolling is the only way." }));
      return;
    }
    var short = { skillPower: "SP", skillDamage: "SD" }, st = M.cloneState(C.sol.state);
    var sc = Object.keys(INF.scrolls.accessory).sort().map(function (g) {
      var def = INF.scrolls.accessory[g], idx = -1;
      s.options.forEach(function (o, i) { if (o.bought && o.scroll === +g && o.infusions === 0) idx = i; });
      var o = s.options[idx], d = M.gainOf(s, st, s.start, idx), mine = s.options[s.start].scroll === +g && !s.options[s.start].bought;
      return { cls: mine ? "here" : null, cells: [{ node: nm("Grade " + g, mine, "yours") }, def.rank, { t: def.lines.map(function (l) { return short[l[0]] + " " + (l[1] + 1); }).join(" · "), cls: "l" }, fmt(P.scroll[market][g]), fmt(o.cost),
        d > 0.005 ? dec(d, 2) : "no gain", d > 0.005 ? rate(o.cost, d) : "—"] };
    });
    put("inf-scrolls", table(["Scroll", "Rank", { t: "Lines", cls: "l" }, "Price", "With Pheons", "D over what you hold", "Gold per 1%"], sc,
      "Every scroll of a grade holds the same. Lines are Skill Power (SP) or Skill Damage (SD) at line grade 1 (lowest) to 5."));
  }

  // ---- what a scroll is worth, with controllers ----

  var WORTH_RATES = [500e3, 1e6, 2.5e6, 5e6, 10e6];
  /**
   * data/scrolls.json holds an empty accessory slot lived many times from each
   * start. A plan is a start and a stop; at G gold per 1% it nets G × D less
   * its infusions, and a scroll is worth what its best plan nets over the best
   * plan without one.
   */
  function renderScrollWorth() {
    var INF = GAME.infusion, P = S.prices, stops = SIM.stops[S.ctl];
    var per = INF.coresPerInfusion * P.core.accessory + INF.goldPerInfusion.accessory;
    Array.prototype.forEach.call($("sw-tabs").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === S.ctl)); });
    function net(g, G) { var b = -Infinity; stops[g].forEach(function (r) { b = Math.max(b, G * r[2] - r[1] * per); }); return b; }
    function worth(g, G) { return net(g, G) - net(0, G); }
    function at(g, key) { return stops[g].filter(function (r) { return r[0] === key; })[0]; }
    function gold(x) { return x < 1e5 ? full(x) : fmt(x); }
    var own = at(0, "r11"), grades = Object.keys(INF.scrolls.accessory).sort();

    var rows = grades.map(function (g) {
      var r = at(g, "r11"), ahead = r[2] - own[2];
      return { cells: [{ node: nm("Grade " + g) }, INF.scrolls.accessory[g].rank, full(Math.max(0, own[1] - r[1])),
        Math.abs(ahead) < 0.05 ? "level" : (ahead > 0 ? "+" : "−") + dec(Math.abs(ahead), 2)].concat(WORTH_RATES.map(function (G) {
          var w = worth(g, G);
          return w < 5000 ? { t: "nothing", cls: "dim" } : gold(w);
        })) };
    });
    put("sw-worth", table(["Scroll", "Sets rank", "Infusions it saves", "D ahead at rank 11"].concat(WORTH_RATES.map(function (G) { return "At " + P2.gName(G); })), rows,
      "On an empty accessory slot, against rolling it yourself. Rolling reaches rank 11 in " + full(own[1]) + " infusions" + (own[3] >= 0.5 ? " and " + full(own[3]) + " controllers" : "") +
      "; one infusion is " + full(per) + " gold at these prices. The last columns are the most the scroll is worth paying, by what 1% of damage is worth to you."));

    var GRID = []; for (var i = 0; i <= 50; i++) GRID.push(1e5 * Math.pow(10, i / 20));
    function pays(g, price) {
      var ok = GRID.map(function (G) { return worth(g, G) >= price; }), a = ok.indexOf(true), b = ok.lastIndexOf(true);
      if (a < 0) return { t: "not at this price", cls: "dim" };
      // past about 10M a 1% the best plan either way rolls on long after rank 11: the top of a band up there is not a limit worth printing
      var open = GRID[b] >= 9.9e6;
      if (a === 0) return open ? "at any budget" : "up to " + fmt(GRID[b]);
      if (!open && GRID[b] < 2.5 * GRID[a]) return "barely, near " + fmt(Math.sqrt(GRID[a] * GRID[b]));
      return open ? "from " + fmt(GRID[a]) : fmt(GRID[a]) + " to " + fmt(GRID[b]);
    }
    var MARKETS = [["necklace", "Necklace"], ["earring", "Earring"], ["ring", "Ring"]];
    var buy = grades.map(function (g) {
      var cells = [{ node: nm("Grade " + g) }];
      MARKETS.forEach(function (m) {
        var price = P.scroll[m[0]][g] + INF.scrolls.pheonFee * P.pheon;
        var v = pays(g, price);
        cells.push(gold(price), typeof v === "string" ? { node: el("span", { class: "nw", text: v }) } : v);
      });
      return { cells: cells };
    });
    var head = ["Scroll"]; MARKETS.forEach(function (m) { head.push(m[1], "Pays off"); });
    put("sw-buy", table(head, buy,
      "Against the prices set on this page, each with its " + INF.scrolls.pheonFee + " Pheons. \u201cFrom 1M\u201d means the scroll pays off once 1% of damage is worth 1M gold to you."));
  }

  // ---- gems ----

  function renderGems() {
    var low = 0; S.char.gems.forEach(function (l, i) { if (l < S.char.gems[low]) low = i; });
    var s = C.byId["gem:" + low], pick = C.sol.pick[s.id], steps = M.steps(s, C.sol), CPg = GAME.combatPower;
    var rows = steps.map(function (st, i) {
      var lv = i + 1;
      return { cls: lv === pick ? "here" : (lv < pick ? "dim" : null), cells: [{ node: nm("Level " + lv, lv === pick, "your lowest") }, CPg.gemBp[lv] + " bp", trim(GAME.gems.attackPct[lv], 2) + "%", fmt(S.prices.gem[lv]), fmt(st.gold), dec(st.damage, 2), rate(st.gold, st.damage)] };
    });
    put("gem-table", table(["Gem", "In the gem row", "Attack %", "Price", "Over the level below", "D", "Gold per 1%"], rows));
  }

  // ---- engravings ----

  function renderEngravings() {
    var E = GAME.engravings;
    var rows = M.given.engravings.map(function (e) {
      var s = C.byId["book:" + e], pick = C.sol.pick[s.id], st = pick < E.steps ? M.steps(s, C.sol)[pick] : null;
      return { cells: [{ node: nm(e) }, pick * E.booksPerStep + " of 20", st ? fmt(st.gold) : "—", st ? dec(st.damage, 2) : "done", st ? rate(st.gold, st.damage) : "—"] };
    });
    put("book-table", table(["Engraving", "Read", "Next five books", "D", "Gold per 1%"], rows, null, "dense"));

    var st0 = M.cloneState(C.sol.state), lv = [], same = S.char.slotLevels.every(function (x) { return x === S.char.slotLevels[0]; });
    function at(L) { st0.slotLevels = st0.slotLevels.map(function () { return L; }); return M.lnCP(st0); }
    var base = at(0);
    for (var L = 0; L <= E.slotLevels; L++) {
      var here = same && S.char.slotLevels[0] === L, ln = at(L);
      lv.push({ cls: here ? "here" : null, cells: [{ node: nm("Level " + L, here, "yours") }, L ? dec(100 * (ln - base), 1) : "—", full(Math.round(pl.cpK(C.scale) * Math.exp(ln) / 10) * 10)] });
    }
    put("slot-table", table(["Slots at", "D over 0", "Combat Power"], lv, same ? null : "Your slots are at " + S.char.slotLevels.join(", ") + ".", "dense"));
  }

  // ---- ark grid ----

  function renderGrid() {
    var s = C.byId.grid, pick = C.sol.pick.grid, CPg = GAME.combatPower;
    var rows = M.ladder(s, C.sol).map(function (g) {
      var b = s.options[g.toIndex].nodes;
      return { cls: g.toIndex === pick ? "here" : (g.toIndex < pick ? "dim" : null), cells: [{ node: nm(g.from + " → " + g.to, g.toIndex === pick, "you are here") }, b.attack + " / " + b.additional + " / " + b.boss,
        M.nodeBp(b.attack, CPg.nodeBp.attackAt120) + " / " + M.nodeBp(b.additional, CPg.nodeBp.additionalAt120) + " / " + M.nodeBp(b.boss, CPg.nodeBp.bossAt120),
        fmt(s.options[g.toIndex].cost), fmt(g.gold), dec(g.damage, 2), rate(g.gold, g.damage)] };
    });
    put("grid-table", table(["Band", "Node levels", "Rows, bp", "Gold from nothing", "This stretch", "D", "Gold per 1%"], rows,
      "Node levels and their rows are attack / additional damage / boss damage." + (s.options[pick].yours ? " Your own nodes sit between two bands and are priced by what they are worth." : "")));
  }

  // ---- esther ----

  function renderEsther() {
    var E = GAME.esther.tierCost, price = S.prices.estherEnergy;
    var all = E["1to2"].energy + E["2to3"].energy + E["3to4"].energy;
    function row(name, energy, kits, pct, how) {
      var d = 100 * Math.log(1 + pct / 100), gold = energy * price;
      return { cells: [name, energy, full(kits), fmt(gold), "+" + pct + "% (" + dec(d, 1) + " D), " + how, fmt(gold / d) + " and up"] };
    }
    put("esther-table", table(["Upgrade", "Esther's Energy", "Romantic kits", "Energy, gold", "Combat Power", "Gold per 1%"], [
      row("Tier 3 → tier 4", E["3to4"].energy, E["3to4"].kits, 14.4, "measured"),
      row("Nothing → tier 4", all, E["1to2"].kits + E["2to3"].kits + E["3to4"].kits, 17, "estimated")
    ], "Esther's Energy at " + full(price) + " gold. Each tier 4 refine after that is " + GAME.esther.tier4Refine.energy + " Energy and " + full(GAME.esther.tier4Refine.gold) + " gold."));
  }

  // ───────────────────────── the rail ─────────────────────────

  function priceGroups() {
    var scrolls = [], gems = [], books = [];
    ["necklace", "earring", "ring"].forEach(function (m) {
      for (var g = 1; g <= 6; g++) scrolls.push([m[0].toUpperCase() + m.slice(1) + ", grade " + g, ["scroll", m, String(g)]]);
    });
    for (var lv = 5; lv <= 12; lv++) gems.push(["Level " + lv, ["gem", lv]]);
    P2.DEFAULT_GIVEN.engravings.forEach(function (e) { books.push([e, ["book", e]]); });
    return [
      { name: "Honing materials", open: true, fields: [["Destruction Stone of Life", ["stone", "destruction"]], ["Guardian Stone of Life", ["stone", "guardian"]], ["Lumenter fusion material", ["fusion"]], ["Great Ember", ["juice", "ember"]], ["Great Needle", ["juice", "needle"]]] },
      { name: "Infusion", fields: [["Treasure core", ["core", "treasure"]], ["Accessory core", ["core", "accessory"]], ["Pheon", ["pheon"]]], hint: "An infusion takes 10 cores; a scroll takes 35 Pheons." },
      { name: "Accessory scrolls", fields: scrolls },
      { name: "Skill gems", fields: gems },
      { name: "Relic books", fields: books, hint: "One book. The five engravings priced are the usual dealer's." },
      { name: "Other", fields: [["Ark Grid cost, × the site's", ["arkGridScale"], 0.05], ["Esther's Energy", ["estherEnergy"]]], hint: "Ark Grid costs are NA figures; scale them here. Esther's Energy only feeds the estimate at the end." }
    ];
  }
  function getP(path) { var o = S.prices; path.forEach(function (k) { o = o[k]; }); return o; }
  function setP(path, v) { var o = S.prices; for (var i = 0; i < path.length - 1; i++) o = o[path[i]]; o[path[path.length - 1]] = v; }
  function baseP(path) { var o = SETS[S.set]; for (var i = 0; i < path.length; i++) { if (o == null) return path[0] === "arkGridScale" ? 1 : undefined; o = o[path[i]]; } return o == null && path[0] === "arkGridScale" ? 1 : o; }

  var priceTimer = null;
  function buildPrices() {
    var host = clear($("prices"));
    priceGroups().forEach(function (g, gi) {
      var body = el("div", { class: "grp-body" });
      if (g.hint) body.appendChild(el("p", { class: "grp-hint", text: g.hint }));
      g.fields.forEach(function (f, fi) {
        var id = "p-" + gi + "-" + fi;
        var inp = el("input", { type: "number", id: id, min: "0", step: f[2] ? String(f[2]) : "any", inputmode: "decimal" });
        inp.value = getP(f[1]);
        inp.dataset.path = JSON.stringify(f[1]);
        inp.addEventListener("input", function () {
          var v = parseFloat(inp.value);
          if (!(v >= 0)) return;
          setP(f[1], v);
          inp.classList.toggle("edited", v !== baseP(f[1]));
          clearTimeout(priceTimer);
          priceTimer = setTimeout(rebuild, 180);
        });
        body.appendChild(el("div", { class: "fld" }, [el("label", { for: id, text: f[0] }), inp]));
      });
      var det = el("details", { class: "grp" }, [el("summary", { text: g.name }), body]);
      if (g.open && window.innerWidth > 1180) det.open = true;   // folded on a phone, where the rail sits above the answer
      host.appendChild(det);
    });
  }
  function loadSet(name) {
    S.set = name;
    S.prices = copy(SETS[name]);
    S.prices.arkGridScale = 1;
    Array.prototype.forEach.call($("prices").querySelectorAll("input"), function (inp) {
      inp.value = getP(JSON.parse(inp.dataset.path));
      inp.classList.remove("edited");
    });
  }

  // ───────────────────────── render and start ─────────────────────────

  function render() {
    var ed = edited();
    $("reset").disabled = !ed;
    $("set-note").textContent = (ed ? "Edited from: " : "") + (SETS[S.set].source || SETS[S.set].basis || "");
    renderHero();
    renderCharacter();
    renderPlan();
    renderFree();
    renderCP();
    renderHoning();
    renderRefining();
    renderLines();
    renderInfusion();
    renderScrollWorth();
    renderGems();
    renderEngravings();
    renderGrid();
    renderEsther();
  }

  function init() {
    M = P2.create(GAME);
    pl = PL.create(P2, M);
    var sel = $("set");
    Object.keys(SETS).forEach(function (n) { sel.appendChild(el("option", { value: n, text: SETS[n].label })); });
    sel.value = S.set;
    sel.addEventListener("change", function () { loadSet(sel.value); rebuild(); });
    $("reset").addEventListener("click", function () { loadSet(S.set); rebuild(); });
    $("opt-refine").addEventListener("change", function () { S.refine = $("opt-refine").checked; rebuild(); });
    $("opt-drops").addEventListener("change", function () { S.drops = $("opt-drops").checked; rebuild(); });
    $("cp-actual").addEventListener("input", function () { var v = parseFloat($("cp-actual").value); S.cpActual = v > 0 ? v : null; later(300); });
    HONE_TABS.forEach(function (t) {
      var b = el("button", { class: "chipbtn", type: "button", "data-k": t[0], text: t[2] });
      b.addEventListener("click", function () { S.honeKind = t[0]; renderHoning(); });
      $("hone-tabs").appendChild(b);
    });
    INF_TABS.forEach(function (t) {
      var b = el("button", { class: "chipbtn", type: "button", "data-k": t[0], text: t[1] });
      b.addEventListener("click", function () { S.infSlot = t[0]; renderInfusion(); });
      $("inf-tabs").appendChild(b);
    });
    SIM.cases.forEach(function (cs) {
      var b = el("button", { class: "chipbtn", type: "button", "data-k": cs.id, text: cs.name });
      b.addEventListener("click", function () { S.ctl = cs.id; renderScrollWorth(); });
      $("sw-tabs").appendChild(b);
    });
    $("find").addEventListener("submit", function (ev) { ev.preventDefault(); lookup($("lk-region").value, $("lk-name").value); });
    $("lk-fresh").addEventListener("click", startFresh);
    S.prices = copy(SETS[S.set]); S.prices.arkGridScale = 1;
    buildPrices();

    S.char = pl.fresh("rare");
    buildEditor();
    rebuild();

    var q = new URLSearchParams(location.search), name = (q.get("name") || "").trim(), region = (q.get("region") || "").toUpperCase();
    if (name) {
      if (region === "EU" || region === "CE") $("lk-region").value = "EU";
      $("lk-name").value = name;
      lookup($("lk-region").value, name);
    } else {
      try {
        var last = JSON.parse(localStorage.getItem("p2gpd_last") || "null");
        if (last && last.n) { $("lk-name").value = last.n; if (last.r === "EU") $("lk-region").value = "EU"; }
      } catch (e) {}
    }
  }

  function fail(err) {
    $("hero-v").textContent = "—";
    $("hero-s").textContent = "The game tables did not load. Reload the page to try again.";
    if (window.console) console.error(err);
  }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }

  Promise.all([getJSON("data/game.json?v=" + DATA_V), getJSON("data/prices.json?v=" + DATA_V), getJSON("data/scrolls.json?v=" + SIM_V)]).then(function (d) {
    GAME = d[0]; SETS = d[1].sets; SIM = d[2];
    init();
  }).catch(fail);
})();
