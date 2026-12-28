/**
 * app.js — the page around model.js. It reads the game tables and the price
 * sets, solves the build at the chosen bracket and fills every table on the
 * page from it. Nothing here knows a game number: those are data/game.json.
 */
(function () {
  "use strict";
  var P2 = window.Part2Model, fmt = P2.fmt, BR = P2.BRACKETS, GROUPS = P2.GROUPS;
  var DATA_V = "1";
  var COLORS = {
    "Slot honing": "var(--s1)", "Refining": "var(--s2)", "Refine lines": "var(--s3)", "Infusion": "var(--s4)",
    "Skill gems": "var(--s5)", "Relic books": "var(--s6)", "Ark Grid": "var(--s7)"
  };
  var GATES = [["Cathedral Master", 3900], ["Serca Master", 4400], ["Belgardin Master", 5700], ["Serca Nightmare", 6900], ["Belgardin Nightmare", 8800]];
  var G_MIN = 50e3, G_MAX = 30e6;
  var ARMOUR = ["helmet", "pauldrons", "chest", "pants", "gloves", "belt"];
  var HONE_TABS = [["weapon", "hone:weapon", "Weapon"], ["vambrace", "hone:vambrace", "Vambrace"], ["armor", "hone:helmet", "Armour slot or belt"]];
  var INF_TABS = [["halidom", "Halidom or sigil"], ["bracelet", "Bracelet"], ["necklace", "Necklace"], ["earring1", "Earring"], ["ring1", "Ring"]];
  var LINE_KIND = { weaponPowerPct: "Weapon power %", flatAttack: "Flat attack", mainStat: "Main stat", special: "Maximization or Proficiency" };
  var INF_KIND = { skillPower: "Skill Power", skillDamage: "Skill Damage", flatAttack: "Flat attack", mainStat: "Main stat", none: "Nothing" };

  var GAME, SETS, M;
  var S = { set: "kr-2026-12-27", prices: null, G: 1e6, grade: "ancient", slots: 0, honeKind: "weapon", infSlot: "halidom", hidden: {}, orderAll: false };
  var C = {};          // what the current prices and settings work out to
  var SETROWS = {};    // whole-character rows of the stock price sets, by settings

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

  function gToPos(G) { return Math.round(1000 * Math.log(G / G_MIN) / Math.log(G_MAX / G_MIN)); }
  function posToG(pos) {
    var g = G_MIN * Math.pow(G_MAX / G_MIN, pos / 1000);
    var mag = Math.pow(10, Math.floor(Math.log10(g)) - 1);
    g = Math.round(g / mag) * mag;                                  // two figures: 1.2M, 850k
    for (var i = 0; i < BR.length; i++) if (Math.abs(Math.log(g / BR[i])) < 0.045) return BR[i];
    return g;
  }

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

  function systemsFor(P) {
    var s = M.buildSystems(P);
    return S.grade === "ancient" ? s : s.filter(function (x) { return x.group !== "Refine lines"; });
  }
  function wholeRow(P) {
    var sys = systemsFor(P);
    var cells = BR.map(function (G) { return M.costOf(sys, M.solve(sys, G)); });
    cells.push(M.costOf(sys, M.evaluate(sys, M.maxPick(sys))));
    return cells;
  }

  function rebuild() {
    M = P2.create(GAME, { gearGrade: S.grade, engravingSlotLevel: S.slots });
    C = { systems: systemsFor(S.prices), byId: {}, sols: {} };
    C.systems.forEach(function (s) { C.byId[s.id] = s; });
    C.zero = M.solve(C.systems, 0);
    C.top = M.evaluate(C.systems, M.maxPick(C.systems));
    render();
    queueSetRows();
  }
  function solAt(G) { return C.sols[G] || (C.sols[G] = M.solve(C.systems, G)); }

  function edited() {
    var base = copy(SETS[S.set]); base.arkGridScale = 1;
    return JSON.stringify(pricePart(base)) !== JSON.stringify(pricePart(S.prices));
  }
  function pricePart(P) { return [P.stone, P.fusion, P.juice, P.core, P.pheon, P.gem, P.scroll, P.book, P.arkGridScale, P.estherEnergy]; }

  // ───────────────────────── render ─────────────────────────

  function render() {
    C.sol = solAt(S.G);
    C.parts = M.cpParts(C.sol.state);
    C.total = M.costOf(C.systems, C.sol);
    C.damage = 100 * (C.sol.ln - C.zero.ln);
    renderRail();
    renderHero();
    renderBuild();
    renderBrackets();
    renderSetTable();
    renderOrder();
    renderCP();
    renderHoning();
    renderRefining();
    renderLines();
    renderInfusion();
    renderGems();
    renderEngravings();
    renderGrid();
    renderEsther();
  }

  function renderRail() {
    $("g-read").textContent = gLabel(S.G);
    $("g-range").value = gToPos(S.G);
    $("g-range").setAttribute("aria-valuetext", gLabel(S.G) + " gold per 1%");
    Array.prototype.forEach.call($("g-chips").children, function (b) { b.setAttribute("aria-pressed", String(+b.dataset.g === S.G)); });
    var ed = edited();
    $("reset").disabled = !ed;
    $("set-note").textContent = (ed ? "Edited from: " : "") + (SETS[S.set].source || SETS[S.set].basis || "");
  }

  function cpNow(st) { return M.combatPower(st, S.slots); }
  function gateText(cp) {
    var hit = null;
    GATES.forEach(function (g) { if (cp >= g[1]) hit = g; });
    return hit ? "clears " + hit[0] + " (" + full(hit[1]) + ")" : "below " + GATES[0][0] + " (" + full(GATES[0][1]) + ")";
  }

  function renderHero() {
    $("hero-k").textContent = "A whole character at " + gLabel(S.G) + " gold per 1%";
    var v = clear($("hero-v"));
    v.appendChild(document.createTextNode(fmt(C.total)));
    v.appendChild(el("small", { text: "gold" }));
    $("hero-s").textContent = "Combat Power about " + full(Math.round(cpNow(C.sol.state) / 100) * 100) + ", ×" + dec(Math.exp(C.damage / 100), 1) +
      " the bare character. Prices: " + (edited() ? "yours, edited from " : "") + SETS[S.set].label + ".";
  }

  // ---- the build ----

  function stopRows() {
    var b = C.byId, rows = [
      { name: "Weapon honing", ids: ["hone:weapon"] },
      { name: "Vambrace honing", ids: ["hone:vambrace"] },
      { name: "Armour and belt honing", ids: ARMOUR.map(function (k) { return "hone:" + k; }), each: "each of 6" },
      { name: "Refining", ids: ["refine"] }
    ];
    P2.LINE_CLASSES.forEach(function (lc) { if (b["line:" + lc.id]) rows.push({ name: "Refine lines, " + lc.id, ids: ["line:" + lc.id], each: lc.count + " lines" }); });
    rows.push({ name: "Halidom and sigil infusion", ids: ["inf:halidom", "inf:sigil"], each: "each" });
    rows.push({ name: "Bracelet infusion", ids: ["inf:bracelet"] });
    rows.push({ name: "Necklace infusion", ids: ["inf:necklace"] });
    rows.push({ name: "Earring infusion", ids: ["inf:earring1", "inf:earring2"], each: "each" });
    rows.push({ name: "Ring infusion", ids: ["inf:ring1", "inf:ring2"], each: "each" });
    var gems = []; for (var i = 0; i < GAME.gems.count; i++) gems.push("gem:" + i);
    rows.push({ name: "Skill gems", ids: gems });
    rows.push({ name: "Relic books", ids: M.given.engravings.map(function (e) { return "book:" + e; }) });
    rows.push({ name: "Ark Grid side nodes", ids: ["grid"] });
    return rows;
  }

  function infText(o) {
    var a = [];
    if (o.scroll) a.push("grade " + o.scroll + " scroll");
    if (o.infusions) a.push(full(o.infusions) + " infusion" + (o.infusions === 1 ? "" : "s"));
    return (a.length ? a.join(" + ") : "untouched") + (o.infusions || o.scroll ? " · rank " + dec(o.meanRank, 1) : "");
  }
  function stopText(row, sol) {
    var first = C.byId[row.ids[0]], o = first.options[sol.pick[first.id]];
    switch (first.group) {
      case "Slot honing":
        var lv = row.ids.map(function (id) { return sol.pick[id]; }), lo = Math.min.apply(null, lv), hi = Math.max.apply(null, lv);
        return lo === hi ? "+" + lo : "+" + lo + " to +" + hi;
      case "Refining": return o.label;
      case "Refine lines": return o.floor ? o.label + " · " + dec(o.rerolls, 1) + " rerolls a line" : "as rolled";
      case "Infusion": return infText(o);
      case "Skill gems":
        var n = {}; sol.state.gems.forEach(function (l) { n[l] = (n[l] || 0) + 1; });
        return Object.keys(n).sort(function (a, b2) { return b2 - a; }).map(function (l) { return n[l] + " × " + (+l ? "level " + l : "none"); }).join(", ");
      case "Relic books":
        var done = M.given.engravings.filter(function (e) { return sol.state.books[e] === GAME.engravings.steps; });
        var books = 0; M.given.engravings.forEach(function (e) { books += sol.state.books[e] * GAME.engravings.booksPerStep; });
        if (!books) return "none";
        return books + " of 100 books" + (done.length && done.length < 5 ? " · " + done.join(", ") + " at 20" : "");
      default: return o.label;
    }
  }

  /** The next thing a system would buy past its stop, and that stretch's gold per 1%. */
  function nextStep(s, sol) {
    var cur = sol.pick[s.id], st = M.cloneState(sol.state);
    if (s.group === "Infusion") {
      var fr = M.frontier(s, sol), curGold = s.options[cur].cost, curD = M.gainOf(s, st, 0, cur);
      for (var i = 0; i < fr.length; i++) {
        if (fr[i].gold > curGold + 1 && fr[i].damage > curD + 0.005) {
          return { label: infText(fr[i].option).split(" · ")[0], rate: (fr[i].gold - curGold) / (fr[i].damage - curD), sys: s };
        }
      }
      return null;
    }
    var lad = M.ladder(s, sol);
    for (var j = 0; j < lad.length; j++) {
      var g = lad[j];
      if (g.toIndex <= cur) continue;
      var from = Math.max(g.fromIndex, cur);
      var gold = s.options[g.toIndex].cost - s.options[from].cost, d = M.gainOf(s, M.cloneState(sol.state), from, g.toIndex);
      if (d <= 1e-9) continue;
      return { label: (s.group === "Relic books" ? s.name + ", " : "") + s.options[g.toIndex].label, rate: gold / d, sys: s };
    }
    return null;
  }

  function renderBuild() {
    var sol = C.sol, cp = cpNow(sol.state);
    var tiles = clear($("tiles"));
    function tile(k, v, s) { tiles.appendChild(el("div", { class: "tile" }, [el("p", { class: "k", text: k }), el("p", { class: "v", text: v }), el("p", { class: "s", text: s })])); }
    tile("Whole character", fmt(C.total), "gold from nothing, all bought");
    tile("Damage over bare", "×" + dec(Math.exp(C.damage / 100), 2), dec(C.damage, 0) + " D");
    tile("Combat Power, about", full(Math.round(cp / 100) * 100), gateText(cp));
    tile("Average gold per 1%", C.damage > 0 ? fmt(C.total / C.damage) : "—", "the last percent cost up to " + gLabel(S.G));

    // where the gold goes
    var seg = clear($("seg")), leg = clear($("seg-legend")), words = [];
    GROUPS.forEach(function (g) {
      var gold = M.costOf(C.systems, sol, function (s) { return s.group === g; });
      if (!C.systems.some(function (s) { return s.group === g; })) return;
      var share = C.total > 0 ? gold / C.total : 0;
      if (gold > 0) {
        var part = el("span", { style: "--c:" + COLORS[g] + ";flex:" + Math.max(share, 0.004) + " 1 0", title: g + ": " + fmt(gold) + " gold, " + Math.round(share * 100) + "%" });
        if (share >= 0.07) part.textContent = Math.round(share * 100) + "%"; else part.className = "tiny";
        seg.appendChild(part);
      }
      leg.appendChild(el("li", null, [el("i", { style: "--c:" + COLORS[g] }), g + " ", el("b", { text: fmt(gold) })]));
      words.push(g + " " + fmt(gold));
    });
    $("seg").setAttribute("aria-label", "Gold by system: " + words.join(", "));
    $("seg-sub").textContent = "Gold from nothing by system, " + fmt(C.total) + " in all at " + gLabel(S.G) + " per 1%.";

    // the stops
    var rows = stopRows().map(function (r) {
      var gold = M.costOf(C.systems, sol, function (s) { return r.ids.indexOf(s.id) >= 0; });
      var d = M.gainOfGroup(C.systems, sol, function (s) { return r.ids.indexOf(s.id) >= 0; });
      var next = null;
      r.ids.forEach(function (id) { var n = nextStep(C.byId[id], sol); if (n && (!next || n.rate < next.rate)) next = n; });
      var name = el("span", null, [r.name]);
      if (r.each) name.appendChild(tag(r.each));
      return { cells: [{ node: name }, { t: stopText(r, sol), cls: "l" }, fmt(gold), dec(d, 1), { t: next ? "to " + next.label : "finished", cls: "l" + (next ? "" : " dim") }, next ? fmt(next.rate) : "—"] };
    });
    rows.push({ cls: "total", cells: ["Whole character", { t: "", cls: "l" }, fmt(C.total), dec(C.damage, 1), { t: "", cls: "l" }, ""] });
    put("stops", table(["System", { t: "Stops at", cls: "l" }, "Gold", "Gives, D", { t: "Next step", cls: "l" }, "Gold per 1%"], rows));
  }

  // ---- every bracket ----

  function renderBrackets() {
    var Gs = BR.slice();
    if (Gs.indexOf(S.G) < 0) { Gs.push(S.G); Gs.sort(function (a, b) { return a - b; }); }
    var cols = Gs.map(solAt).concat([C.top]);
    var head = ["System"].concat(Gs.map(function (G) { return { t: gLabel(G), cls: G === S.G ? "on" : null }; })).concat(["At the caps"]);
    function on(i) { return i < Gs.length && Gs[i] === S.G ? "on" : null; }
    function row(name, f, cls) { return { cls: cls, cells: [name].concat(cols.map(function (c, i) { return { t: f(c), cls: on(i) }; })) }; }
    var rows = GROUPS.filter(function (g) { return C.systems.some(function (s) { return s.group === g; }); }).map(function (g) {
      return row(g, function (c) { return fmt(M.costOf(C.systems, c, function (s) { return s.group === g; })); });
    });
    rows.push(row("Whole character", function (c) { return fmt(M.costOf(C.systems, c)); }, "total"));
    rows.push(row("Damage over bare, D", function (c) { return dec(100 * (c.ln - C.zero.ln), 0); }, "sep"));
    rows.push(row("…as a multiplier", function (c) { return "×" + dec(Math.exp(c.ln - C.zero.ln), 2); }));
    rows.push(row("Average gold per 1%", function (c) { var d = 100 * (c.ln - C.zero.ln); return d > 0 ? fmt(M.costOf(C.systems, c) / d) : "—"; }));
    rows.push(row("Combat Power, engraving slots at 0", function (c) { return full(Math.round(M.combatPower(c.state, 0) / 100) * 100); }, "sep"));
    rows.push(row("Combat Power, all slots at 7", function (c) { return full(Math.round(M.combatPower(c.state, 7) / 100) * 100); }));
    put("bracket-table", table(head, rows, "Gold per 1% bracket. Prices: " + (edited() ? "yours, edited from " : "") + SETS[S.set].label + "."));
  }

  function setKey() { return S.grade + "|" + S.slots; }
  var setTimer = null;
  function queueSetRows() {
    var key = setKey();
    if (!SETROWS[key]) SETROWS[key] = {};
    clearTimeout(setTimer);
    var todo = Object.keys(SETS).filter(function (n) { return !SETROWS[key][n]; });
    if (!todo.length) return;
    setTimer = setTimeout(function () {
      if (key !== setKey()) return;
      var P = copy(SETS[todo[0]]); P.arkGridScale = 1;
      SETROWS[key][todo[0]] = wholeRow(P);
      renderSetTable();
      queueSetRows();
    }, 30);
  }
  function renderSetTable() {
    var key = setKey(), have = SETROWS[key] || {};
    var head = ["Prices"].concat(BR.map(function (G) { return { t: gLabel(G), cls: G === S.G ? "on" : null }; })).concat(["At the caps"]);
    function cells(name, vals, here) {
      var n = el("span", null, [name]); if (here) n.appendChild(tag("shown", true));
      return { cells: [{ node: n }].concat(vals.map(function (v, i) { return { t: v == null ? "…" : fmt(v), cls: i < BR.length && BR[i] === S.G ? "on" : null }; })) };
    }
    var rows = [];
    if (edited()) {
      var mine = BR.map(function (G) { return M.costOf(C.systems, solAt(G)); });
      mine.push(M.costOf(C.systems, C.top));
      rows.push(cells("Your prices", mine, true));
    }
    Object.keys(SETS).forEach(function (n) {
      rows.push(cells(SETS[n].label, have[n] || BR.concat([0]).map(function () { return null; }), n === S.set && !edited()));
    });
    put("set-table", table(head, rows));
  }

  // ---- the buy order ----

  /**
   * Stretches that cost about the same a percent, read as one row: a row takes
   * the next stretch while that one is within 1.6 times the row's first, or
   * while both are loose change (under 30k a percent). Never across `cut`,
   * the build's own stop, so a row is wholly in the build or wholly past it.
   */
  function coarsen(rows, cut) {
    var out = [];
    rows.forEach(function (r) {
      var last = out[out.length - 1], rt = r.gold / r.damage;
      if (last && last.toIndex !== cut && (rt <= last.first * 1.6 || (rt < 30e3 && last.gold / last.damage < 30e3))) {
        last.to = r.to; last.toIndex = r.toIndex; last.gold += r.gold; last.damage += r.damage; last.end = r.end;
      } else out.push({ from: r.from, to: r.to, fromIndex: r.fromIndex, toIndex: r.toIndex, gold: r.gold, damage: r.damage, first: rt, end: r.end });
    });
    return out;
  }

  function orderRows() {
    var sol = C.sol, b = C.byId, out = [];
    function ladderOf(id, sys, each, stepText) {
      var s = b[id]; if (!s) return;
      var rows = M.ladder(s, sol).filter(function (g) { return g.damage > 1e-6 && g.gold > 0; });
      coarsen(rows, sol.pick[id]).forEach(function (g) {
        out.push({ group: s.group, sys: sys, each: each, step: stepText ? stepText(g, s) : g.from + " → " + g.to, gold: g.gold, damage: g.damage, rate: g.gold / g.damage, inBuild: g.toIndex <= sol.pick[id] });
      });
    }
    function waysOf(id, sys, each) {
      var s = b[id], cur = s.options[sol.pick[id]].cost, cut = 0, rows = [];
      M.frontier(s, sol).forEach(function (p, i) {
        if (p.gold <= cur + 1) cut = i;
        if (!i || !(p.stepDamage > 1e-6)) return;
        rows.push({ fromIndex: i - 1, toIndex: i, gold: p.stepGold, damage: p.stepDamage, end: p });
      });
      coarsen(rows, cut).forEach(function (g) {
        out.push({ group: s.group, sys: sys, each: each, step: "→ " + infText(g.end.option), gold: g.gold, damage: g.damage, rate: g.gold / g.damage, inBuild: g.toIndex <= cut });
      });
    }
    ladderOf("hone:weapon", "Weapon");
    ladderOf("hone:vambrace", "Vambrace");
    ladderOf("hone:helmet", "Armour slot or belt", "each of 6");
    ladderOf("refine", "Refining", "16 pieces", function (g) { return g.from + " → " + g.to.replace("refine ", ""); });
    P2.LINE_CLASSES.forEach(function (lc) {
      ladderOf("line:" + lc.id, "Refine lines", lc.count + " lines", function (g) {
        return (lc.pieceClass === "weaponTypes" ? "weapon-type " : "armour and accessories ") + GAME.gear.lines.positions[lc.pos].join("/") + " → " + g.to + ", shop stones";
      });
    });
    waysOf("inf:halidom", "Halidom or sigil", "each");
    waysOf("inf:bracelet", "Bracelet");
    waysOf("inf:necklace", "Necklace");
    waysOf("inf:earring1", "Earring", "each");
    waysOf("inf:ring1", "Ring", "each");
    ladderOf("gem:0", "Skill gem", "each of 11", function (g) { return g.from + " → " + g.to.replace("level ", ""); });
    M.given.engravings.forEach(function (e) { ladderOf("book:" + e, e + " books", null, function (g) { return g.from.replace(" books", "") + " → " + g.to.replace(" books", ""); }); });
    ladderOf("grid", "Ark Grid");
    return out;
  }

  function renderOrder() {
    var all = orderRows();
    // the filter doubles as the legend: one chip a system, in the systems' fixed order
    var f = clear($("ord-filter"));
    GROUPS.forEach(function (g) {
      if (!all.some(function (r) { return r.group === g; })) return;
      var btn = el("button", { class: "lg", type: "button", "aria-pressed": String(!S.hidden[g]) }, [el("span", { class: "key", style: "--c:" + COLORS[g] }), g]);
      btn.addEventListener("click", function () { S.hidden[g] = !S.hidden[g]; renderOrder(); });
      f.appendChild(btn);
    });
    var lo = Infinity, hi = 0;
    all.forEach(function (r) { lo = Math.min(lo, r.rate); hi = Math.max(hi, r.rate); });
    lo = Math.min(lo, S.G); hi = Math.max(hi, S.G);
    var a = Math.log10(lo) - 0.12, z = Math.log10(hi) + 0.12;
    function x(v) { return 100 * (Math.log10(v) - a) / (z - a); }
    var ticks = [];
    for (var e = Math.ceil(a); e <= Math.floor(z); e++) ticks.push(Math.pow(10, e));

    var box = clear($("ord"));
    var tk = el("div", { class: "ticks", "aria-hidden": "true" });
    ticks.forEach(function (t) { tk.appendChild(el("span", { style: "left:" + x(t) + "%", text: t >= 1e3 ? gLabel(t) : String(t) })); });
    box.appendChild(el("div", { class: "ord-axis" }, [
      el("div", { class: "h", text: "Step" }), el("div", { class: "h r gold", text: "Gold" }), el("div", { class: "h r dmg", text: "D" }), tk, el("div", { class: "h r", text: "Gold per 1%" })
    ]));
    var rows = all.filter(function (r) { return !S.hidden[r.group]; });
    function byRate(p, q) { return p.rate - q.rate; }
    var mine = rows.filter(function (r) { return r.inBuild; }).sort(byRate), past = rows.filter(function (r) { return !r.inBuild; }).sort(byRate);
    function split(text, n) { box.appendChild(el("div", { class: "ord-split" }, [el("span", null, [text + " · ", el("b", { text: n + (n === 1 ? " step" : " steps") })])])); }
    function draw(r, isPast) {
      var track = el("div", { class: "ord-track", "aria-hidden": "true" });
      ticks.forEach(function (t) { track.appendChild(el("i", { class: "gl", style: "left:" + x(t) + "%" })); });
      track.appendChild(el("i", { class: "ref", style: "left:" + x(S.G) + "%" }));
      track.appendChild(el("i", { class: "dot", style: "left:" + x(r.rate) + "%;--c:" + COLORS[r.group] }));
      var name = el("div", { class: "ord-name" }, [el("span", { class: "key", style: "--c:" + COLORS[r.group], title: r.group }), el("span", null, [el("span", { class: "sys", text: r.sys }), " ", el("span", { class: "step", text: r.step }), r.each ? tag(r.each) : null])]);
      box.appendChild(el("div", { class: "ord-row" + (isPast ? " past" : "") }, [
        name, el("div", { class: "ord-num", text: fmt(r.gold) }), el("div", { class: "ord-num", text: dec(r.damage, 2) }), track, el("div", { class: "ord-val", text: fmt(r.rate) })
      ]));
    }
    // folded, the list keeps the dozen rows either side of the line: what was bought last and what comes next
    var KEEP = 12, fold = !S.orderAll;
    function more(n, text) {
      var btn = el("button", { class: "btn ord-more", type: "button", text: text });
      btn.addEventListener("click", function () { S.orderAll = !S.orderAll; renderOrder(); });
      box.appendChild(el("div", { class: "ord-fold" }, [btn]));
    }
    split("In your build at " + gLabel(S.G) + " per 1%", mine.length);
    if (fold && mine.length > KEEP) more(mine.length - KEEP, "Show the " + (mine.length - KEEP) + " cheaper steps");
    (fold ? mine.slice(-KEEP) : mine).forEach(function (r) { draw(r, false); });
    split("Past your bracket, next to buy first", past.length);
    (fold ? past.slice(0, KEEP) : past).forEach(function (r) { draw(r, true); });
    if (fold && past.length > KEEP) more(past.length - KEEP, "Show the " + (past.length - KEEP) + " dearer steps");
    if (!fold && (mine.length > KEEP || past.length > KEEP)) more(0, "Show only the steps near your bracket");
  }

  // ---- combat power ----

  function renderCP() {
    var p = C.parts, CPg = GAME.combatPower;
    $("cp-sub").textContent = "The build at " + gLabel(S.G) + " per 1%, term by term. Item level " + p.itemLevel + ", engraving slots at " + S.slots + ".";
    function x(v) { return "×" + dec(v, 3); }
    var rows = [
      { cells: ["Main stat", full(p.ms), ""] },
      { cells: ["Weapon power" + (p.wpPct ? ", +" + dec(p.wpPct, 1) + "% from lines" : ""), full(p.wp * (1 + p.wpPct / 100)), ""] },
      { cells: ["√(main stat × weapon power ÷ 6)", full(p.raw), ""] },
      { cells: ["Flat attack", full(p.flat), ""] },
      { cells: ["Amplification", full(p.amp), x(1 + p.amp / CPg.ampPerUnit)] },
      { cells: ["Attack %", dec(p.atkPct, 2) + "%", x(1 + p.atkPct / 100)] },
      { cls: "total", cells: ["Base attack", full(p.baseAttack), ""] }
    ];
    p.rows.forEach(function (r, i) { rows.push({ cls: i ? null : "sep", cells: [r.name, full(r.bp) + " bp", x(1 + r.bp / 1e4)] }); });
    rows.push({ cls: "dim", cells: ["Given: stats, cards, six cores", "", x(M.givenFactor())] });
    rows.push({ cls: "total", cells: ["Combat Power", full(p.cp), ""] });
    put("cp-parts", table(["Term", "Value", "Factor"], rows));

    var more = [
      ["+100 amplification", worth(p, "amp", 100)],
      ["+1% attack", worth(p, "atk", 1)],
      ["+1,000 flat attack", worth(p, "flatAttack", 1000)],
      ["+1% weapon power", worth(p, "weaponPowerPct", (100 + p.wpPct) * 0.01)],
      ["+1% main stat", worth(p, "mainStat", p.ms * 0.01)],
      ["+100 bp in the gem row", worth(p, "gemBp", 100)],
      ["+100 bp in the infusion row", worth(p, "lineBp", 100)],
      ["+75 bp on one engraving", worth(p, "engBp", 75)]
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
    var series = honeSeries();
    var leg = clear($("hone-legend"));
    series.forEach(function (s) { leg.appendChild(el("li", null, [el("i", { class: "line-key", style: "--c:" + s.color }), s.name])); });
    leg.appendChild(el("li", null, [el("i", { class: "line-key", style: "--c:var(--muted);border-top-style:dashed;width:22px" }), "your bracket, " + gLabel(S.G)]));
    lineChart($("hone-chart"), series);

    Array.prototype.forEach.call($("hone-tabs").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === S.honeKind)); });
    var cur = series.filter(function (s) { return s.kind === S.honeKind; })[0], tab = M.honeTable(cur.kind), prev = 0;
    var rows = cur.steps.map(function (st, i) {
      var d = cur.sys.detail[i], plain = M.honeLevel(tab, i, S.prices, 0), amp = tab.ampTotal[i] - prev;
      prev = tab.ampTotal[i];
      var share = d.juiced / d.tries;
      return {
        cls: i + 1 === cur.pick ? "here" : (i + 1 > cur.pick ? "dim" : null),
        cells: [{ node: nm("+" + (i + 1), i + 1 === cur.pick) }, trim(tab.ratePct[i], 1) + "%", full(d.perTry) + " + " + full(d.juice), dec(plain.tries, 2) + " → " + dec(d.tries, 2),
          share > 0.995 ? "every try" : share < 0.005 ? "none" : Math.round(share * 100) + "%", fmt(d.cost), "+" + amp, dec(st.damage, 2), rate(st.gold, st.damage)]
      };
    });
    put("hone-table", table(["Level", "Rate", "Try + dose", "Tries", "Boosted", "Level", "Amp.", "D", "Gold per 1%"], rows,
      cur.name + ": stones are " + (tab.stone === "destruction" ? "Destruction" : "Guardian") + " Stones of Life, the booster is the Great " + (tab.juice === "ember" ? "Ember" : "Needle") +
      ". Try, dose and level are gold; tries are without the booster → as bought.", "dense"));
  }

  /** Gold per 1% by level, one line a slot kind, log scale, with a crosshair that reads all three. */
  function lineChart(host, series) {
    var NS = "http://www.w3.org/2000/svg", W = 760, H = 300, L = 54, R = 14, T = 12, B = 36;
    function sv(tag2, attrs) { var e = document.createElementNS(NS, tag2); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
    var lo = Infinity, hi = 0;
    series.forEach(function (s) { s.steps.forEach(function (st) { var r = st.gold / st.damage; if (isFinite(r)) { lo = Math.min(lo, r); hi = Math.max(hi, r); } }); });
    lo = Math.min(lo, S.G); hi = Math.max(hi, S.G);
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
    svg.appendChild(sv("line", { class: "refline", x1: L, x2: W - R, y1: Y(S.G), y2: Y(S.G) }));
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
    var s = C.byId.refine, pick = C.sol.pick.refine, steps = M.steps(s, C.sol), cum = 0;
    var gradeName = S.grade[0].toUpperCase() + S.grade.slice(1);
    var rows = s.options.map(function (o, r) {
      var gs = M.gearStats(r), st = r ? steps[r - 1] : null;
      if (st) cum += st.damage;
      return { cls: r === pick ? "here" : null, cells: [{ node: nm("Refine " + r, r === pick) }, gs.itemLevel, full(gs.wp), full(gs.ms), fmt(o.cost), r ? dec(cum, 2) : "—", st ? rate(st.gold, st.damage) : "—"] };
    });
    put("refine-table", table(["Step", "Item level", "Weapon power", "Main stat", "Fees so far", "D so far", "Gold per 1%"], rows,
      gradeName + " gear, all 16 pieces refined together, beside your build."));
  }

  // ---- refine lines ----

  function renderLines() {
    var p = C.parts, LN = GAME.gear.lines, rows = [];
    [["weaponTypes", "Weapon, vambrace, halidom, sigil"], ["others", "Armour, belt, accessories, bracelet"]].forEach(function (pc) {
      ["A", "B"].forEach(function (pos) {
        rows.push({ head: pc[1] + " · lines " + LN.positions[pos].join(", ") });
        var junk = 100;
        Object.keys(LN[pos]).forEach(function (kind) {
          var v = LN[pos][kind][pc[0]], pct = kind === "weaponPowerPct";
          function show(x) { return pct ? trim(x, 2) + "%" : full(x); }
          junk -= LN[pos][kind].chancePct;
          rows.push({ cells: [LINE_KIND[kind], LN[pos][kind].chancePct + "%", show(v[0]) + " to " + show(v[1]), show(v[2]),
            dec(worth(p, kind, v[0]), 3) + " to " + dec(worth(p, kind, v[1]), 3), dec(worth(p, kind, v[2]), 3)] });
        });
        rows.push({ cls: "dim", cells: ["No damage", junk + "%", "", "", "0", ""] });
      });
    });
    put("line-odds", table(["Line", "Chance", "Range", "Flash", "Worth, D", "Flash, D"], rows));

    if (S.grade !== "ancient") { put("line-floors", el("p", { class: "loading", text: "Refine lines open on Ancient gear only. Switch the gear grade to Ancient to price them." })); return; }
    var fr = [];
    P2.LINE_CLASSES.forEach(function (lc) {
      var s = C.byId["line:" + lc.id], fee = LN.rerollGold[lc.pieceClass], pick = C.sol.pick[s.id];
      fr.push({ head: lc.id + " · " + lc.count + " lines" });
      s.options.forEach(function (o, i) {
        // as rolled, any damage line, the build's own floor and the highest floor on offer
        if (i > 1 && i !== pick && i !== s.options.length - 1) return;
        var name = el("span", null, [o.label]); if (i === pick) name.appendChild(tag("your stop", true));
        if (!i) { fr.push({ cls: i === pick ? "here" : null, cells: [{ node: name }, "100%", "0", "0", "—", "—", "—"] }); return; }
        var d = M.gainOf(s, M.cloneState(C.sol.state), 0, i), n = lc.count * o.rerolls;
        fr.push({ cls: i === pick ? "here" : null, cells: [{ node: name }, dec(o.pKeep * 100, 1) + "%", dec(o.rerolls, 1), full(n), dec(d, 2), rate(n * fee, d), rate(o.cost, d)] });
      });
    });
    var shop = LN.stoneShop.stonesOfLifeEach;
    put("line-floors", table(["Reroll until", "Passes", "Rerolls a line", "Stones", "D", "Per 1%, stones in hand", "Per 1%, shop stones"], fr,
      "A reroll is one stone and " + full(LN.rerollGold.weaponTypes) + " gold on weapon-type pieces, " + full(LN.rerollGold.others) + " on the rest. A shop stone is " +
      full(shop * S.prices.stone.destruction) + " gold for weapon and treasure stones and " + full(shop * S.prices.stone.guardian) + " for armour and accessory stones at your prices."));
  }

  // ---- infusion ----

  function renderInfusion() {
    var INF = GAME.infusion, P = S.prices;
    // one line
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

    // the rank
    var per = { treasure: INF.coresPerInfusion * P.core.treasure + INF.goldPerInfusion.treasure, accessory: INF.coresPerInfusion * P.core.accessory + INF.goldPerInfusion.accessory };
    var run = 0;
    var rr = M.rankSteps().map(function (r) {
      run += r.mean;
      return { cells: [{ node: nm(r.rank + " → " + (r.rank + 1)) }, full(r.xp) + " / " + r.perInfusion, trim(r.jumpPct, 1) + "%", r.most, dec(r.mean, 1), dec(run, 0), fmt(run * per.treasure), fmt(run * per.accessory)] };
    });
    put("inf-rank", table(["Rank", "XP / an infusion", "Jump", "At most", "Average", "From rank 1", "Gold, halidom", "Gold, accessory"], rr,
      "Infusions a rank takes at most and on average, then the running average from rank 1 and its gold. One infusion is " + full(per.treasure) + " gold on the halidom and sigil and " + full(per.accessory) + " on an accessory or the bracelet at your prices.", "dense"));

    // the ways
    Array.prototype.forEach.call($("inf-tabs").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === S.infSlot)); });
    var s = C.byId["inf:" + S.infSlot], pick = C.sol.pick[s.id], fr = M.frontier(s, C.sol);
    var ways = fr.map(function (pt, i) {
      return { cls: pt.index === pick ? "here" : null, cells: [{ node: nm(i ? infText(pt.option).split(" · ")[0] : "untouched", pt.index === pick) }, fmt(pt.gold), dec(pt.option.meanRank, 1), dec(pt.damage, 2), i ? rate(pt.stepGold, pt.stepDamage) : "—"] };
    });
    put("inf-ways", table(["Way", "Gold from empty", "Rank", "D", "Gold per 1% over the row above"], ways, "One slot from empty, beside your build: each row is the best use of that much gold."));

    var market = S.infSlot.replace(/\d$/, "");
    if (!P.scroll[market]) { put("inf-scrolls", el("p", { class: "note", text: "No scrolls exist for this slot: rolling is the only way." })); return; }
    var short = { skillPower: "SP", skillDamage: "SD" };
    var sc = Object.keys(INF.scrolls.accessory).sort().map(function (g) {
      var def = INF.scrolls.accessory[g], idx = -1;
      s.options.forEach(function (o, i) { if (o.scroll === +g && o.infusions === 0) idx = i; });
      var o = s.options[idx], d = M.gainOf(s, M.cloneState(C.sol.state), 0, idx);
      return { cells: ["Grade " + g, def.rank, { t: def.lines.map(function (l) { return short[l[0]] + " " + (l[1] + 1); }).join(" · "), cls: "l" }, fmt(P.scroll[market][g]), fmt(o.cost), dec(d, 2), rate(o.cost, d)] };
    });
    put("inf-scrolls", table(["Scroll", "Rank", { t: "Lines", cls: "l" }, "Price", "With Pheons", "D from empty", "Gold per 1%"], sc,
      "Every scroll of a grade holds the same. Lines are Skill Power (SP) or Skill Damage (SD) at line grade 1 (lowest) to 5."));
  }

  // ---- gems ----

  function renderGems() {
    var s = C.byId["gem:0"], pick = C.sol.pick["gem:0"], steps = M.steps(s, C.sol), CPg = GAME.combatPower;
    var rows = steps.map(function (st, i) {
      var lv = i + 1;
      return { cls: lv === pick ? "here" : (lv > pick ? "dim" : null), cells: [{ node: nm("Level " + lv, lv === pick) }, CPg.gemBp[lv] + " bp", trim(GAME.gems.attackPct[lv], 2) + "%", fmt(S.prices.gem[lv]), fmt(st.gold), dec(st.damage, 2), rate(st.gold, st.damage)] };
    });
    put("gem-table", table(["Gem", "In the gem row", "Attack %", "Price", "Over the level below", "D", "Gold per 1%"], rows));
  }

  // ---- engravings ----

  function renderEngravings() {
    var rows = M.given.engravings.map(function (e) {
      var s = C.byId["book:" + e], pick = C.sol.pick[s.id], st = M.steps(s, C.sol)[0];
      return { cells: [{ node: nm(e) }, fmt(st.gold), dec(st.damage, 2), rate(st.gold, st.damage), pick * GAME.engravings.booksPerStep + " of 20"] };
    });
    put("book-table", table(["Engraving", "Five books", "D", "Gold per 1%", "Your stop"], rows, null, "dense"));

    var st0 = C.sol.state, base = M.lnCP(st0, { slotLevel: 0 }), lv = [];
    for (var L = 0; L <= GAME.engravings.slotLevels; L++) {
      lv.push({ cls: L === S.slots ? "here" : null, cells: [{ node: nm("Level " + L, L === S.slots, "set") }, L ? dec(100 * (M.lnCP(st0, { slotLevel: L }) - base), 1) : "—", full(Math.round(M.combatPower(st0, L) / 100) * 100)] });
    }
    put("slot-table", table(["Slots at", "D over 0", "Combat Power"], lv, null, "dense"));
  }

  // ---- ark grid ----

  function renderGrid() {
    var s = C.byId.grid, pick = C.sol.pick.grid, bands = GAME.arkGrid.bands, CPg = GAME.combatPower;
    var lad = M.ladder(s, C.sol);
    var rows = lad.map(function (g) {
      var b = bands[g.toIndex];
      return { cls: g.toIndex === pick ? "here" : (g.toIndex > pick ? "dim" : null), cells: [{ node: nm(g.from + " → " + g.to, g.toIndex === pick) }, b.attack + " / " + b.additional + " / " + b.boss,
        M.nodeBp(b.attack, CPg.nodeBp.attackAt120) + " / " + M.nodeBp(b.additional, CPg.nodeBp.additionalAt120) + " / " + M.nodeBp(b.boss, CPg.nodeBp.bossAt120),
        fmt(s.options[g.toIndex].cost), fmt(g.gold), dec(g.damage, 2), rate(g.gold, g.damage)] };
    });
    put("grid-table", table(["Band", "Node levels", "Rows, bp", "Gold from nothing", "This stretch", "D", "Gold per 1%"], rows,
      "Node levels and their rows are attack / additional damage / boss damage."));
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

  var frame = 0;
  function onBracket(G) {
    S.G = G;
    $("g-read").textContent = gLabel(G);
    if (frame) return;
    frame = requestAnimationFrame(function () { frame = 0; render(); });
  }

  function init() {
    var sel = $("set");
    Object.keys(SETS).forEach(function (n) { sel.appendChild(el("option", { value: n, text: SETS[n].label })); });
    sel.value = S.set;
    sel.addEventListener("change", function () { loadSet(sel.value); rebuild(); });
    for (var L = 0; L <= GAME.engravings.slotLevels; L++) $("slots").appendChild(el("option", { value: L, text: "Level " + L }));
    $("slots").addEventListener("change", function () { S.slots = +$("slots").value; rebuild(); });
    $("grade").addEventListener("change", function () { S.grade = $("grade").value; rebuild(); });
    BR.forEach(function (G) {
      var b = el("button", { class: "chipbtn", type: "button", "data-g": G, text: gLabel(G), "aria-pressed": "false" });
      b.addEventListener("click", function () { onBracket(G); });
      $("g-chips").appendChild(b);
    });
    $("g-range").addEventListener("input", function () { onBracket(posToG(+$("g-range").value)); });
    $("reset").addEventListener("click", function () { loadSet(S.set); rebuild(); });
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
    S.prices = copy(SETS[S.set]); S.prices.arkGridScale = 1;
    buildPrices();
    rebuild();
  }

  function fail(err) {
    $("hero-v").textContent = "—";
    $("hero-s").textContent = "The game tables did not load. Reload the page to try again.";
    if (window.console) console.error(err);
  }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }

  Promise.all([getJSON("data/game.json?v=" + DATA_V), getJSON("data/prices.json?v=" + DATA_V)]).then(function (d) {
    GAME = d[0]; SETS = d[1].sets;
    init();
  }).catch(fail);
})();
