/**
 * part2-gpd.js — gold per 1% for every Part 2 growth system, and what a
 * character costs at each gold-per-1% bracket.
 *
 *   node tools/part2-gpd.js                       Korea's prices, markdown to stdout
 *   node tools/part2-gpd.js --prices na-projection
 *   node tools/part2-gpd.js --json out.json       also write the numbers
 *   node tools/part2-gpd.js --all --write-doc     rewrite the tables in docs/research/part-2-gpd.md
 *   node tools/part2-gpd.js --check               self-checks only, exit 1 on a failure
 *
 * Damage is measured the house way (docs/METHODOLOGY.md): D = 100 · ln(multiplier),
 * gold per 1% = gold / D. The multiplier is the client's Combat Power formula
 * (data/part2-game.json, combatPower), which is exact on what a character wears
 * and is the best damage figure there is until someone measures Part 2 on a
 * dummy; where the two are known to part, docs/research/part-2-gpd.md says so.
 *
 * A bracket G (gold per 1%) is read as a rule: in every system take the stop
 * that leaves the most over, D × G − gold. That is "buy every step that costs
 * G or less a percent", with a stretch nobody stops inside priced as one (the
 * poolLadder rule), and it also picks between ways that are not one ladder —
 * an infusion scroll of one grade or another, then so many infusions. Systems
 * share additive pools (amplification, attack %, the infusion-line row, the gem
 * row), so the stops are solved together, one system at a time until none moves.
 *
 * Everything is bought: no owned materials, no weekly income, no bound gold.
 * Silver, untradable manuals and controllers are not gold and are not priced.
 * A tuning stone is priced at what the shop takes for it.
 */
"use strict";
var fs = require("fs"), path = require("path");
var G_DIR = path.dirname(__dirname) + path.sep;
var GAME = JSON.parse(fs.readFileSync(G_DIR + "data/part2-game.json", "utf8"));
var PRICE_SETS = JSON.parse(fs.readFileSync(G_DIR + "data/part2-prices.json", "utf8")).sets;

var BRACKETS = [100e3, 250e3, 500e3, 1e6, 2.5e6, 5e6, 10e6, 25e6];

/**
 * Tuning stones cannot be traded: gold buys them only through the shop, a few
 * a week. A character is given this many weeks of the shop's stock, which comes
 * to half a reroll a line a week on both kinds of piece.
 */
var LINE_WEEKS = 12;

/** What the character is given for free, the same in every bracket. */
var GIVEN = {
  gearGrade: "ancient",       // refine fees and item levels are this grade's
  companionAttackPct: 2.0,    // base attack % from companions (median page)
  orbFlatAttack: 4300,        // the season orb's flat attack
  engravingSlotLevel: 0,      // untradable manuals; only nudges what a book step is worth
  engravings: ["Grudge", "Keen Blunt Weapon", "Raid Captain", "Adrenaline", "Cursed Doll"]
};

// ───────────────────────── slot honing ─────────────────────────

/**
 * One level's expected cost with the best juice at each try. State is the sum
 * of failed rates so far (percent); at 215 the next try is sure.
 */
function honeLevel(tab, i, P) {
  var H = GAME.slotHoning, rate = tab.ratePct[i];
  var base = tab.stones[i] * P.stone[tab.stone] + tab.fusion[i] * P.fusion + tab.gold[i];
  var juice = tab.juiceQty[i] * P.juice[tab.juice];
  var memo = {};
  function go(sum) {
    var key = Math.round(sum * 100);
    if (memo[key]) return memo[key];
    var out;
    if (sum >= H.artisanFullAtRateSum - 1e-9) out = { cost: base, tries: 1, juiced: 0 };
    else {
      out = null;
      for (var j = 0; j <= 1; j++) {
        var r = Math.min(100, rate * (1 + j)), p = r / 100;
        var next = p >= 1 ? { cost: 0, tries: 0, juiced: 0 } : go(sum + r);
        var c = { cost: base + j * juice + (1 - p) * next.cost, tries: 1 + (1 - p) * next.tries, juiced: j + (1 - p) * next.juiced };
        if (!out || c.cost < out.cost) out = c;
      }
    }
    memo[key] = out;
    return out;
  }
  var r0 = go(0);
  return {
    cost: r0.cost, tries: r0.tries, juiced: r0.juiced,
    perTry: base, juice: juice,
    stones: tab.stones[i] * r0.tries, fusion: tab.fusion[i] * r0.tries, gold: tab.gold[i] * r0.tries
  };
}

function honeTable(kind) { return GAME.slotHoning[kind]; }
var HONE_SLOTS = [];
["weapon", "vambrace", "armor"].forEach(function (kind) {
  honeTable(kind).slots.forEach(function (slot) { HONE_SLOTS.push({ slot: slot, kind: kind }); });
});

// ───────────────────────── gear and refining ─────────────────────────

var WEAPON_TYPES = Object.keys(GAME.gear.weaponPowerAt1680);
var STAT_PIECES = Object.keys(GAME.gear.mainStatAt1675);

function gearStats(refine) {
  var g = GAME.gear, il = g.gradeItemLevel[GIVEN.gearGrade] + 5 * refine;
  var wp = 0, ms = g.mainStatOutsideGear;
  WEAPON_TYPES.forEach(function (k) { wp += g.weaponPowerAt1680[k] * Math.pow(g.growthPerRefine, (il - 1680) / 5); });
  STAT_PIECES.forEach(function (k) { ms += g.mainStatAt1675[k] * Math.pow(g.growthPerRefine, (il - 1675) / 5); });
  return { wp: wp, ms: ms, itemLevel: il };
}
function refineGold(level) {
  var fee = GAME.gear.refineFee[GIVEN.gearGrade];
  return level * (WEAPON_TYPES.length * fee.weaponTypes + STAT_PIECES.length * fee.others);
}

/**
 * Refine lines. A line is rerolled until it is worth at least some floor, so a
 * stop is a floor: what the kept line is worth on average, and the rerolls it
 * takes from a first free roll. A stone is priced at what the shop takes for
 * it. A flash is counted as one more roll; that it then stays on the line is
 * left out, which undersells a reroll a little.
 */
function refineLineOptions(pieceClass, pos, P, ref) {
  var LN = GAME.gear.lines, tab = LN[pos], flash = LN.flashPct / 100, outs = [], junk = 1;
  Object.keys(tab).forEach(function (kind) {
    var v = tab[kind][pieceClass], p = tab[kind].chancePct / 100;
    junk -= p;
    for (var i = 0; i < 6; i++) outs.push({ kind: kind, value: v[0] + (v[1] - v[0]) * i / 5, p: p * (1 - flash) / 6 });
    outs.push({ kind: kind, value: v[2], p: p * flash });
  });
  outs.forEach(function (o) {
    o.ln = o.kind === "weaponPowerPct" ? 0.5 * o.value / 100 :
           o.kind === "flatAttack" ? o.value / ref.rawAttack :
           o.kind === "mainStat" ? 0.5 * o.value / ref.ms : o.value * GAME.combatPower.specialLinePointBp / 1e4;
  });
  outs.push({ kind: "none", value: 0, p: junk, ln: 0 });
  var stone = pieceClass === "weaponTypes" ? P.stone.destruction : P.stone.guardian;
  var per = LN.stoneShop.stonesOfLifeEach * stone + LN.rerollGold[pieceClass];
  var floors = [0].concat(outs.map(function (o) { return o.ln; }).filter(function (x) { return x > 0; })
    .sort(function (a, b) { return a - b; }).filter(function (x, i, a) { return !i || x - a[i - 1] > 1e-9; }));
  var cap = LN.stoneShop.weeklyCap, lines = 5 * (pieceClass === "weaponTypes" ? 4 : 12);
  var most = LINE_WEEKS * (pieceClass === "weaponTypes" ? cap.weapon + cap.treasure : cap.armor + cap.accessory) / lines;
  return floors.map(function (floor) {
    var pKeep = 0, c = { weaponPowerPct: 0, flatAttack: 0, mainStat: 0, special: 0 }, least = {}, all = true;
    outs.forEach(function (o) {
      if (o.ln < floor - 1e-12) { if (o.kind !== "none") all = false; return; }
      pKeep += o.p;
      if (o.kind === "none") return;
      c[o.kind] += o.p * o.value;
      if (least[o.kind] == null || o.value < least[o.kind]) least[o.kind] = o.value;
    });
    for (var k in c) c[k] /= pKeep;
    var rerolls = (1 - pKeep) / pKeep;
    var words = all ? "any damage line" : "keep " + Object.keys(least).map(function (k) {
      return LINE_SHORT[k] + " ≥" + (+least[k].toFixed(2)).toLocaleString("en-US");
    }).join(", ");
    return {
      label: floor ? words : "as rolled",
      floor: floor, rerolls: floor ? rerolls : 0, cost: floor ? rerolls * per : 0, contrib: c, per: per
    };
  }).filter(function (o) { return o.rerolls <= most + 1e-9; });
}
// weapon and vambrace take weapon stones, halidom and sigil treasure stones: same lines, same price, so one class
var LINE_CLASSES = [
  { id: "weapon-type pieces, lines 1/2/4", pieceClass: "weaponTypes", pos: "A", count: 12 },
  { id: "weapon-type pieces, lines 3/5", pieceClass: "weaponTypes", pos: "B", count: 8 },
  { id: "armour, belt and accessories, lines 1/2/4", pieceClass: "others", pos: "A", count: 36 },
  { id: "armour, belt and accessories, lines 3/5", pieceClass: "others", pos: "B", count: 24 }
];
var LINE_SHORT = { weaponPowerPct: "WP%", flatAttack: "atk", mainStat: "stat", special: "special" };

// ───────────────────────── infusion ─────────────────────────

var INF = GAME.infusion;
function rankMult(rank) { return 0.85 + 0.15 * rank; }

/** Every ordered roll of three lines, as what it holds, with its odds. */
function lineOutcomes(kind) {
  var out = [{ p: INF.kindPct.none / 100, bp: null, flat: 0, ms: 0 }];
  ["skillPower", "skillDamage", "flatAttack", "mainStat"].forEach(function (k) {
    INF.gradePct.forEach(function (gp, grade) {
      var o = { p: INF.kindPct[k] / 100 * gp / 100, bp: null, flat: 0, ms: 0 };
      if (k === "flatAttack") o.flat = INF.rank1[kind].flatAttack[grade];
      else if (k === "mainStat") o.ms = INF.rank1[kind].mainStat[grade];
      else o.bp = INF.lineBp[kind][k][grade];
      out.push(o);
    });
  });
  return out;
}
function setOf(lines) {
  var s = { bp: new Array(12).fill(0), flat: 0, ms: 0 };
  lines.forEach(function (o) {
    if (o.bp) for (var r = 1; r <= 11; r++) s.bp[r] += o.bp[r - 1];
    s.flat += o.flat; s.ms += o.ms;
  });
  return s;
}
/** One number to rank saved sets by: about what the set is worth, in ln, at rank 6 on a mid character. */
function setScore(s, ref) {
  return s.bp[6] / 1e4 / (1 + ref.lineBp / 1e4) + s.flat * rankMult(6) / ref.rawAttack + 0.5 * s.ms * rankMult(6) / ref.ms;
}
var SET_CACHE = {};
function allSets(kind, ref) {
  if (SET_CACHE[kind]) return SET_CACHE[kind];
  var lines = lineOutcomes(kind), sets = [];
  for (var a = 0; a < lines.length; a++) for (var b = 0; b < lines.length; b++) for (var c = 0; c < lines.length; c++) {
    var s = setOf([lines[a], lines[b], lines[c]]);
    s.p = lines[a].p * lines[b].p * lines[c].p;
    s.score = setScore(s, ref);
    sets.push(s);
  }
  sets.sort(function (x, y) { return x.score - y.score; });
  var cum = 0;
  sets.forEach(function (s) { s.lo = cum; cum += s.p; s.hi = cum; });
  return (SET_CACHE[kind] = sets);
}
/** Expected saved set after n infusions, keeping the better one, starting from `start` (a set or null). */
function bestOfN(kind, n, start, ref) {
  var sets = allSets(kind, ref), e = { bp: new Array(12).fill(0), flat: 0, ms: 0 };
  function add(s, w) { for (var r = 1; r <= 11; r++) e.bp[r] += w * s.bp[r]; e.flat += w * s.flat; e.ms += w * s.ms; }
  var floor = start ? setScore(start, ref) : -1, kept = 0;
  if (n === 0) { if (start) add(start, 1); return e; }
  sets.forEach(function (s) {
    var w = Math.pow(s.hi, n) - Math.pow(s.lo, n);
    if (start && s.score <= floor) kept += w; else add(s, w);
  });
  if (start) add(start, kept);
  return e;
}
/** Rank distribution after each count of infusions in `grid`, from `rank0` with no xp. */
function rankDist(rank0, grid) {
  var need = INF.xpToNextRank, xp = INF.xpPerInfusion, inst = INF.instantRankUpPct;
  var steps = [];
  for (var r = 1; r <= 10; r++) steps[r] = Math.ceil(need[r - 1] / xp[r - 1]);
  var state = {}, out = {}, max = grid[grid.length - 1], gi = 0;
  state[rank0 + ":0"] = 1;
  function snapshot() {
    var d = new Array(12).fill(0);
    for (var k in state) d[+k.split(":")[0]] += state[k];
    return d;
  }
  for (var n = 0; n <= max; n++) {
    while (gi < grid.length && grid[gi] === n) { out[n] = snapshot(); gi++; }
    var next = {};
    for (var k in state) {
      var parts = k.split(":"), rr = +parts[0], j = +parts[1], p = state[k];
      if (rr >= 11) { next["11:0"] = (next["11:0"] || 0) + p; continue; }
      var q = inst[rr - 1] / 100, up = (rr + 1) + ":0";
      next[up] = (next[up] || 0) + p * q;
      var stay = j + 1 >= steps[rr] ? up : rr + ":" + (j + 1);
      next[stay] = (next[stay] || 0) + p * (1 - q);
    }
    state = next;
  }
  return out;
}
function meanInfusionsToMax() {
  var grid = []; for (var n = 0; n <= 1300; n++) grid.push(n);
  var d = rankDist(1, grid), mean = 0;
  for (var i = 0; i < 1300; i++) mean += 1 - d[i][11];
  return mean;
}

var N_GRID = [0, 1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90, 122, 160, 200, 265, 330, 400, 516, 650, 800, 1000, 1300, 1700, 2200, 3000];

/** The options of one infusion slot: no scroll or a scroll of each grade, then n infusions. */
function infusionOptions(slot, P, ref) {
  var kind = INF.slots[slot];
  var market = slot.replace(/\d$/, "");
  var starts = [{ label: "no scroll", rank: 1, set: null, gold: 0 }];
  if (P.scroll[market]) Object.keys(INF.scrolls.accessory).forEach(function (g) {
    var sc = INF.scrolls.accessory[g];
    var set = setOf(sc.lines.map(function (l) {
      return { bp: INF.lineBp[kind][l[0]][l[1]], flat: 0, ms: 0 };
    }));
    starts.push({ label: "grade " + g + " scroll", grade: +g, rank: sc.rank, set: set, gold: P.scroll[market][g] + INF.scrolls.pheonFee * P.pheon });
  });
  var per = INF.coresPerInfusion * P.core[kind] + INF.goldPerInfusion[kind];
  var opts = [];
  starts.forEach(function (st) {
    var dist = rankDist(st.rank, N_GRID);
    N_GRID.forEach(function (n) {
      var e = bestOfN(kind, n, st.set, ref), d = dist[n];
      var c = { atkPct: 0, bp: 0, flat: 0, ms: 0 }, meanRank = 0;
      for (var r = 1; r <= 11; r++) {
        c.atkPct += d[r] * INF.rankAttackPctPerRank[kind] * (r - 1);
        c.bp += d[r] * e.bp[r];
        c.flat += d[r] * rankMult(r) * e.flat;
        c.ms += d[r] * rankMult(r) * e.ms;
        meanRank += d[r] * r;
      }
      opts.push({
        label: st.label + (n ? " + " + n + " infusions" : (st.set ? "" : ", untouched")),
        scroll: st.grade || 0, infusions: n, meanRank: meanRank,
        cost: st.gold + n * per, contrib: c
      });
    });
  });
  return opts;
}

// ───────────────────────── the character ─────────────────────────

function nodeBp(level, at120) { return Math.floor(level * at120 / 120); }

function lnCP(st) {
  var CPg = GAME.combatPower, gs = gearStats(st.refine);
  var amp = 0;
  HONE_SLOTS.forEach(function (h) { var lv = st.hone[h.slot]; if (lv) amp += honeTable(h.kind).ampTotal[lv - 1]; });
  var atk = GIVEN.companionAttackPct, gemBp = 0;
  st.gems.forEach(function (lv) { atk += GAME.gems.attackPct[lv]; gemBp += CPg.gemBp[lv]; });
  var flat = GIVEN.orbFlatAttack, ms = gs.ms, lineBp = 0, wpPct = 0, special = 0;
  for (var slot in st.inf) { var c = st.inf[slot]; atk += c.atkPct; lineBp += c.bp; flat += c.flat; ms += c.ms; }
  for (var id in st.lines) {
    var rl = st.lines[id];
    wpPct += rl.n * rl.c.weaponPowerPct; flat += rl.n * rl.c.flatAttack; ms += rl.n * rl.c.mainStat; special += rl.n * rl.c.special;
  }
  var base = (Math.sqrt(ms * gs.wp * (1 + wpPct / 100) / 6) + flat) * (1 + amp / CPg.ampPerUnit) * (1 + atk / 100);
  var ln = Math.log(base) + Math.log(1 + gemBp / 1e4) + Math.log(1 + lineBp / 1e4) +
           Math.log(1 + special * CPg.specialLinePointBp / 1e4);
  GIVEN.engravings.forEach(function (e) {
    ln += Math.log(1 + (CPg.engravingBp.relicStep[st.books[e]] + CPg.engravingBp.perSlotLevel * GIVEN.engravingSlotLevel) / 1e4);
  });
  var band = GAME.arkGrid.bands[st.grid];
  ln += Math.log(1 + nodeBp(band.attack, CPg.nodeBp.attackAt120) / 1e4) +
        Math.log(1 + nodeBp(band.additional, CPg.nodeBp.additionalAt120) / 1e4) +
        Math.log(1 + nodeBp(band.boss, CPg.nodeBp.bossAt120) / 1e4);
  return ln;
}

/**
 * Combat Power itself, for reading a bracket against a raid's entry figure.
 * What gold does not buy is taken as given: full cards, the usual stat points,
 * six Relic cores at 17 points, and the engraving slot level passed in.
 */
function combatPower(st, slotLevel, refineOverride) {
  var CPg = GAME.combatPower, keep = GIVEN.engravingSlotLevel, keepR = st.refine;
  GIVEN.engravingSlotLevel = slotLevel;
  if (refineOverride != null) st.refine = refineOverride;
  var ln = lnCP(st);
  GIVEN.engravingSlotLevel = keep; st.refine = keepR;
  var given = (1 + CPg.statPointBp * CPg.statPoints / 1e4) * (1 + CPg.cardsBp / 1e4);
  CPg.givenCoreBp.forEach(function (bp) { given *= 1 + bp / 1e4; });
  return CPg.k * CPg.levelFactorAt70 * Math.exp(ln) * given;
}

function emptyState() {
  var st = { hone: {}, refine: 0, inf: {}, gems: [], books: {}, grid: 0, lines: {} };
  HONE_SLOTS.forEach(function (h) { st.hone[h.slot] = 0; });
  Object.keys(INF.slots).forEach(function (s) { st.inf[s] = { atkPct: 0, bp: 0, flat: 0, ms: 0 }; });
  for (var i = 0; i < GAME.gems.count; i++) st.gems.push(0);
  GIVEN.engravings.forEach(function (e) { st.books[e] = 0; });
  return st;
}

/**
 * Every system as a list of stops, each with its gold from nothing and a
 * function that puts it on a state.
 */
function buildSystems(P) {
  var g0 = gearStats(3);
  var ref = { lineBp: 1500, rawAttack: Math.sqrt(g0.ms * g0.wp / 6), ms: g0.ms };
  var systems = [];

  HONE_SLOTS.forEach(function (h) {
    var tab = honeTable(h.kind), cum = 0, opts = [{ label: "+0", cost: 0, level: 0 }], detail = [];
    for (var i = 0; i < 25; i++) {
      var d = honeLevel(tab, i, P); cum += d.cost; detail.push(d);
      opts.push({ label: "+" + (i + 1), cost: cum, level: i + 1 });
    }
    systems.push({
      id: "hone:" + h.slot, group: "Slot honing", name: h.slot, kind: h.kind, options: opts, detail: detail,
      apply: function (st, o) { st.hone[h.slot] = o.level; }
    });
  });

  var ropts = [];
  for (var r = 0; r <= GAME.gear.maxRefine; r++) ropts.push({ label: "refine " + r, cost: refineGold(r), level: r });
  systems.push({
    id: "refine", group: "Refining", name: "all 16 pieces", options: ropts,
    apply: function (st, o) { st.refine = o.level; }
  });

  LINE_CLASSES.forEach(function (lc) {
    var lopts = refineLineOptions(lc.pieceClass, lc.pos, P, ref).map(function (o) {
      return { label: o.label, cost: o.cost * lc.count, rerolls: o.rerolls, floor: o.floor, contrib: o.contrib };
    });
    systems.push({
      id: "line:" + lc.id, group: "Refine lines", name: lc.id, count: lc.count, options: lopts,
      apply: function (st, o) { st.lines[lc.id] = { n: lc.count, c: o.contrib }; }
    });
  });

  Object.keys(INF.slots).forEach(function (slot) {
    systems.push({
      id: "inf:" + slot, group: "Infusion", name: slot, kind: INF.slots[slot],
      options: infusionOptions(slot, P, ref).sort(function (a, b) { return a.cost - b.cost; }),
      apply: function (st, o) { st.inf[slot] = o.contrib; }
    });
  });

  for (var gi = 0; gi < GAME.gems.count; gi++) (function (gi) {
    var gopts = [];
    for (var lv = 0; lv <= 12; lv++) gopts.push({ label: lv ? "level " + lv : "none", cost: P.gem[lv], level: lv });
    systems.push({
      id: "gem:" + gi, group: "Skill gems", name: "gem " + (gi + 1), options: gopts,
      apply: function (st, o) { st.gems[gi] = o.level; }
    });
  })(gi);

  GIVEN.engravings.forEach(function (e) {
    var bopts = [];
    for (var s = 0; s <= GAME.engravings.steps; s++)
      bopts.push({ label: s * GAME.engravings.booksPerStep + " books", cost: s * GAME.engravings.booksPerStep * P.book[e], level: s });
    systems.push({
      id: "book:" + e, group: "Relic books", name: e, options: bopts,
      apply: function (st, o) { st.books[e] = o.level; }
    });
  });

  systems.push({
    id: "grid", group: "Ark Grid", name: "side nodes",
    options: GAME.arkGrid.bands.map(function (b, i) { return { label: b.rank, cost: b.goldTotal, level: i }; }),
    apply: function (st, o) { st.grid = o.level; }
  });
  return systems;
}

/** The stops of every system at G gold per 1%, solved together. */
function solve(systems, G) {
  var st = emptyState(), pick = {};
  systems.forEach(function (s) { pick[s.id] = 0; s.apply(st, s.options[0]); });
  for (var round = 0; round < 60; round++) {
    var moved = false;
    systems.forEach(function (s) {
      var best = -1, bestU = -Infinity;
      s.options.forEach(function (o, i) {
        s.apply(st, o);
        var u = 100 * lnCP(st) * G - o.cost;
        if (u > bestU + 1e-6) { bestU = u; best = i; }
      });
      if (best !== pick[s.id]) moved = true;
      pick[s.id] = best;
      s.apply(st, s.options[best]);
    });
    if (!moved) break;
  }
  return { pick: pick, state: st, ln: lnCP(st) };
}

/** A given set of stops, as solve() returns one. */
function evaluate(systems, pick) {
  var st = emptyState();
  systems.forEach(function (s) { s.apply(st, s.options[pick[s.id]]); });
  return { pick: pick, state: st, ln: lnCP(st) };
}

function maxPick(systems) {
  var pick = {};
  systems.forEach(function (s) {
    if (s.group === "Infusion") {
      // rank 11 on average and no line hunting past it: the dearest start, 516 infusions
      var best = 0;
      s.options.forEach(function (o, i) { if (o.infusions === 516 && o.cost > s.options[best].cost) best = i; });
      pick[s.id] = best;
    } else if (s.group === "Refine lines") pick[s.id] = 1;   // any damage line; the top floor is hundreds of stones a line
    else pick[s.id] = s.options.length - 1;
  });
  return pick;
}

/** A system's gain on its own, D%, with every other system held where `st` has it. */
function gainOf(s, st, from, to) {
  s.apply(st, s.options[from]); var a = lnCP(st);
  s.apply(st, s.options[to]); var b = lnCP(st);
  return 100 * (b - a);
}

/** A ladder system's steps, pooled the way lookup.js poolLadder does. */
function ladder(s, solved) {
  var st = JSON.parse(JSON.stringify(solved.state)), cur = solved.pick[s.id], rows = [];
  for (var i = 1; i < s.options.length; i++) {
    rows.push({ from: s.options[i - 1].label, to: s.options[i].label, gold: s.options[i].cost - s.options[i - 1].cost, damage: gainOf(s, st, i - 1, i) });
  }
  s.apply(st, s.options[cur]);
  var groups = [];
  function rate(g) { return g.damage > 0 ? g.gold / g.damage : Infinity; }
  rows.forEach(function (r) {
    groups.push({ from: r.from, to: r.to, gold: r.gold, damage: r.damage });
    while (groups.length > 1 && rate(groups[groups.length - 1]) < rate(groups[groups.length - 2])) {
      var b = groups.pop(), a = groups[groups.length - 1];
      a.to = b.to; a.gold += b.gold; a.damage += b.damage;
    }
  });
  return groups;
}

// ───────────────────────── output ─────────────────────────

function fmt(g) {
  if (!isFinite(g)) return "—";
  var a = Math.abs(g);
  if (a >= 1e6) return (g / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
  if (a >= 1e3) return Math.round(g / 1e3) + "k";
  return String(Math.round(g));
}
function gName(G) { return G >= 1e6 ? G / 1e6 + "M" : G / 1e3 + "k"; }

function report(setName) {
  var P = PRICE_SETS[setName];
  if (!P) throw new Error("no price set " + setName + "; have " + Object.keys(PRICE_SETS).join(", "));
  SET_CACHE = {};
  var systems = buildSystems(P), byId = {};
  systems.forEach(function (s) { byId[s.id] = s; });
  var zero = solve(systems, 0);
  var sols = BRACKETS.map(function (G) { return solve(systems, G); });
  var top = evaluate(systems, maxPick(systems));
  var cols = sols.concat([top]), heads = BRACKETS.map(gName).concat(["at the caps"]);
  var out = { prices: setName, label: P.label, brackets: [], systems: {} };
  var L = [];
  function line(s) { L.push(s); }
  function table(head, rows) {
    line("| " + head.join(" | ") + " |");
    line("|" + head.map(function (h, i) { return i ? "---:" : "---"; }).join("|") + "|");
    rows.forEach(function (r) { line("| " + r.join(" | ") + " |"); });
    line("");
  }
  function costOf(sol, filter) {
    var c = 0;
    systems.forEach(function (s) { if (filter(s)) c += s.options[sol.pick[s.id]].cost; });
    return c;
  }
  function gainOfGroup(sol, filter) {
    var st = JSON.parse(JSON.stringify(sol.state)), a = lnCP(st);
    systems.forEach(function (s) { if (filter(s)) s.apply(st, s.options[0]); });
    return 100 * (a - lnCP(st));
  }

  line("### Prices: " + P.label);
  line("");

  // stops
  line("**Where each system stops, by bracket (gold per 1%)**");
  line("");
  var rows = [];
  function stopRow(name, f) { rows.push([name].concat(cols.map(f))); }
  stopRow("Weapon honing", function (c) { return "+" + c.state.hone.weapon; });
  stopRow("Vambrace honing", function (c) { return "+" + c.state.hone.vambrace; });
  stopRow("Armour and belt honing (each of 6)", function (c) {
    var a = ["helmet", "pauldrons", "chest", "pants", "gloves", "belt"].map(function (k) { return c.state.hone[k]; });
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a);
    return lo === hi ? "+" + lo : "+" + lo + " to +" + hi;
  });
  stopRow("Refining (fee only)", function (c) { return "refine " + c.state.refine; });
  LINE_CLASSES.forEach(function (lc) {
    stopRow("Refine lines, rerolls a line: " + lc.id + " (" + lc.count + " lines)", function (c) {
      var o = byId["line:" + lc.id].options[c.pick["line:" + lc.id]];
      return o.floor ? o.rerolls.toFixed(1) + (o.label === "any damage line" ? " (any damage line)" : "") : "as rolled";
    });
  });
  function infCell(slots) {
    return function (c) {
      var o = byId["inf:" + slots[0]].options[c.pick["inf:" + slots[0]]];
      return (o.scroll ? "grade " + o.scroll + " scroll + " : "") + o.infusions + " (rank " + o.meanRank.toFixed(1) + ")";
    };
  }
  stopRow("Halidom and sigil infusion (each)", infCell(["halidom"]));
  stopRow("Bracelet infusion", infCell(["bracelet"]));
  stopRow("Necklace infusion", infCell(["necklace"]));
  stopRow("Earring infusion (each)", infCell(["earring1"]));
  stopRow("Ring infusion (each)", infCell(["ring1"]));
  stopRow("Skill gems (11)", function (c) {
    var n = {}; c.state.gems.forEach(function (l) { n[l] = (n[l] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return b - a; }).map(function (l) { return n[l] + "× lv " + l; }).join(", ");
  });
  stopRow("Relic books (5 engravings, 20 each)", function (c) {
    return GIVEN.engravings.map(function (e) { return c.state.books[e] * 5; }).join(" / ");
  });
  stopRow("Ark Grid side nodes", function (c) { return GAME.arkGrid.bands[c.state.grid].rank; });
  table(["System"].concat(heads), rows);
  line("Infusion cells are the scroll bought first, if any, then the number of infusions and the rank they reach on average. " +
       "Refine-line cells are rerolls a line on average, what is kept at each is in the ladders below. " +
       "Relic books are in the order " + GIVEN.engravings.join(" / ") + ".");
  line("");

  // cost
  line("**Gold from nothing to each bracket's stop**");
  line("");
  var groups = ["Slot honing", "Refining", "Refine lines", "Infusion", "Skill gems", "Relic books", "Ark Grid"];
  rows = groups.map(function (g) {
    return [g].concat(cols.map(function (c) { return fmt(costOf(c, function (s) { return s.group === g; })); }));
  });
  rows.push(["**Whole character**"].concat(cols.map(function (c) { return "**" + fmt(costOf(c, function () { return true; })) + "**"; })));
  rows.push(["Tuning stones for those lines (weapon-type / other); weeks of the shop's stock"].concat(cols.map(function (c) {
    var n = { weaponTypes: 0, others: 0 };
    LINE_CLASSES.forEach(function (lc) { n[lc.pieceClass] += lc.count * byId["line:" + lc.id].options[c.pick["line:" + lc.id]].rerolls; });
    var cap = GAME.gear.lines.stoneShop.weeklyCap;
    var weeks = Math.max(n.weaponTypes / (cap.weapon + cap.treasure), n.others / (cap.armor + cap.accessory));
    return Math.round(n.weaponTypes) + " / " + Math.round(n.others) + "; " + Math.ceil(weeks - 1e-9);
  })));
  rows.push(["Damage over the bare character, D%"].concat(cols.map(function (c) { return (100 * (c.ln - zero.ln)).toFixed(0); })));
  rows.push(["…as a multiplier"].concat(cols.map(function (c) { return "×" + Math.exp(c.ln - zero.ln).toFixed(2); })));
  rows.push(["Combat Power, about (engraving slots at 0 / all at 7)"].concat(cols.map(function (c) {
    return Math.round(combatPower(c.state, 0) / 100) * 100 + " / " + Math.round(combatPower(c.state, 7) / 100) * 100;
  })));
  ["relic", "legendary"].forEach(function (grade) {
    rows.push(["…the same on " + grade[0].toUpperCase() + grade.slice(1) + " gear (no refine lines)"].concat(cols.map(function (c) {
      var st = JSON.parse(JSON.stringify(c.state)), keep = GIVEN.gearGrade;
      st.lines = {}; GIVEN.gearGrade = grade;
      var cell = Math.round(combatPower(st, 0) / 100) * 100 + " / " + Math.round(combatPower(st, 7) / 100) * 100;
      GIVEN.gearGrade = keep;
      return cell;
    })));
  });
  rows.push(["Average gold per 1% so far"].concat(cols.map(function (c) {
    var d = 100 * (c.ln - zero.ln); return d > 0 ? fmt(costOf(c, function () { return true; }) / d) : "—";
  })));
  table(["System"].concat(heads), rows);

  line("**What each system gives at that stop, D% (the others held at their own stops)**");
  line("");
  rows = groups.map(function (g) {
    return [g].concat(cols.map(function (c) { return gainOfGroup(c, function (s) { return s.group === g; }).toFixed(1); }));
  });
  table(["System"].concat(heads), rows);

  cols.forEach(function (c, i) {
    var b = { bracket: i < BRACKETS.length ? BRACKETS[i] : "max", gold: {}, total: costOf(c, function () { return true; }), damage: 100 * (c.ln - zero.ln), cp: [combatPower(c.state, 0), combatPower(c.state, 7)], stops: {} };
    groups.forEach(function (g) { b.gold[g] = Math.round(costOf(c, function (s) { return s.group === g; })); });
    systems.forEach(function (s) { b.stops[s.id] = s.options[c.pick[s.id]].label; });
    out.brackets.push(b);
  });

  // ladders, measured beside the 1M character
  var mid = sols[BRACKETS.indexOf(1e6)];
  line("**Ladders, each stretch priced as one, measured beside the 1M-bracket character**");
  line("");
  [["hone:weapon", "Weapon"], ["hone:vambrace", "Vambrace"], ["hone:belt", "One armour slot or the belt"],
   ["gem:0", "One skill gem"], ["book:Grudge", "Grudge books"], ["book:Cursed Doll", "Cursed Doll books"],
   ["refine", "Refining, all 16 pieces, fee only"],
   ["line:weapon-type pieces, lines 1/2/4", "Refine lines, weapon, vambrace, halidom and sigil, lines 1/2/4 (12 lines; stones at the shop's price)"],
   ["line:weapon-type pieces, lines 3/5", "Refine lines, weapon, vambrace, halidom and sigil, lines 3/5 (8 lines)"],
   ["line:armour, belt and accessories, lines 1/2/4", "Refine lines, armour, belt and accessories, lines 1/2/4 (36 lines)"],
   ["line:armour, belt and accessories, lines 3/5", "Refine lines, armour, belt and accessories, lines 3/5 (24 lines)"],
   ["grid", "Ark Grid side nodes"]].forEach(function (pair) {
    var s = byId[pair[0]], gl = ladder(s, mid);
    out.systems[pair[0]] = gl;
    if (s.group === "Skill gems") gl = gl.slice(5);

    line("*" + pair[1] + "*");
    line("");
    table(["Stretch", "Gold", "D%", "Gold per 1%"], gl.map(function (g) {
      return [g.from + " → " + g.to, fmt(g.gold), g.damage.toFixed(2), fmt(g.gold / g.damage)];
    }));
  });

  // refine lines again, for stones already in hand: only the fee is gold
  line("*Refine lines with tuning stones already in hand (fee only) against stones from the shop, all lines of a kind, beside the 1M-bracket character*");
  line("");
  var lrows = [];
  LINE_CLASSES.forEach(function (lc) {
    var s = byId["line:" + lc.id], fee = GAME.gear.lines.rerollGold[lc.pieceClass];
    [1, s.options.length - 1].forEach(function (i) {
      var o = s.options[i], d = gainOf(s, JSON.parse(JSON.stringify(mid.state)), 0, i), n = lc.count * o.rerolls;
      lrows.push([lc.id + ": " + o.label, o.rerolls.toFixed(1), Math.round(n), d.toFixed(2), fmt(n * fee), fmt(n * fee / d), fmt(o.cost / d)]);
    });
  });
  table(["Lines, and what is kept", "Rerolls a line", "Stones", "D%", "Fees", "Gold per 1%, stones in hand", "Gold per 1%, shop stones"], lrows);

  // infusion: what a slot's ways cost and give beside the 1M character
  line("*Infusion, one slot from empty, beside the 1M-bracket character*");
  line("");
  [["inf:halidom", "Halidom or sigil"], ["inf:ring1", "Ring"]].forEach(function (pair) {
    var s = byId[pair[0]], st = JSON.parse(JSON.stringify(mid.state));
    // the ways no cheaper way beats, then the corners of that curve: what some bracket would pick
    var pts = s.options.map(function (o, i) { return { o: o, d: gainOf(s, st, 0, i) }; }), hull = [];
    pts.forEach(function (p) {
      if (hull.length && p.d <= hull[hull.length - 1].d + 0.005) return;
      while (hull.length > 1) {
        var a = hull[hull.length - 2], b = hull[hull.length - 1];
        if ((b.o.cost - a.o.cost) * (p.d - b.d) >= (p.o.cost - b.o.cost) * (b.d - a.d)) hull.pop(); else break;
      }
      hull.push(p);
    });
    var rws = hull.slice(1).map(function (p, i) {
      var prev = hull[i];
      return [p.o.label, fmt(p.o.cost), p.o.meanRank.toFixed(1), p.d.toFixed(2), fmt((p.o.cost - prev.o.cost) / (p.d - prev.d))];
    });
    s.apply(st, s.options[mid.pick[s.id]]);
    line(pair[1]);
    line("");
    table(["Way", "Gold from empty", "Rank", "D%", "Gold per 1% over the row above"], rws);
  });
  out.label = P.label;
  return { text: L.join("\n"), data: out };
}

/** The whole-character line of every price set, side by side. */
function summary(all) {
  var names = Object.keys(all), heads = BRACKETS.map(gName).concat(["at the caps"]), L = [];
  function row(name, cells) { L.push("| " + [name].concat(cells).join(" | ") + " |"); }
  L.push("| Gold from nothing, whole character | " + heads.join(" | ") + " |");
  L.push("|---|" + heads.map(function () { return "---:"; }).join("|") + "|");
  names.forEach(function (n) { row(all[n].label, all[n].brackets.map(function (b) { return fmt(b.total); })); });
  var first = all[names[0]];
  row("Damage over the bare character, D% (first row's prices)", first.brackets.map(function (b) { return b.damage.toFixed(0); }));
  row("Combat Power, about, engraving slots at 0 / all at 7 (first row's prices)", first.brackets.map(function (b) {
    return Math.round(b.cp[0] / 100) * 100 + " / " + Math.round(b.cp[1] / 100) * 100;
  }));
  return L.join("\n");
}

// ───────────────────────── checks ─────────────────────────

function check() {
  var bad = [];
  function near(name, got, want, tol) {
    var ok = Math.abs(got - want) <= tol;
    console.log((ok ? "ok   " : "FAIL ") + name + ": " + got.toFixed(3) + " (want " + want + " ± " + tol + ")");
    if (!ok) bad.push(name);
  }
  // expected tries with and without juice at one rate, against the published figures
  var P = { stone: { destruction: 0, guardian: 0 }, fusion: 0, juice: { ember: 1e9, needle: 1e9 } };
  var w = honeTable("weapon");
  near("tries at 30%, no juice", honeLevel(w, 0, P).tries, 3.20, 0.01);
  near("tries at 1%, no juice", honeLevel(w, 24, P).tries, 88.59, 0.05);
  P.juice = { ember: 0, needle: 0 };
  near("tries at 30%, juice", honeLevel(w, 0, P).tries, 1.65, 0.01);
  near("tries at 1%, juice", honeLevel(w, 24, P).tries, 44.47, 0.05);
  near("infusions rank 1 to 11, mean", meanInfusionsToMax(), 516.1, 1.5);
  var amp = 0; HONE_SLOTS.forEach(function (h) { amp += honeTable(h.kind).ampTotal[24]; });
  near("amplification, all eight at +25", amp, 10710, 0);
  // all eight slots 0 to 25 at the first day's prices: 88M
  var sys = buildSystems(PRICE_SETS["kr-2026-12-23"]), tot = 0;
  sys.forEach(function (s) { if (s.group === "Slot honing") tot += s.options[25].cost; });
  near("all honing, first-day prices, M gold", tot / 1e6, 88.1, 1.5);
  if (bad.length) { console.error(bad.length + " check(s) failed"); process.exit(1); }
}

// ───────────────────────── main ─────────────────────────

if (require.main === module) {
  var argv = process.argv.slice(2);
  if (argv.indexOf("--check") >= 0) { check(); return; }
  var pi = argv.indexOf("--prices"), ji = argv.indexOf("--json");
  var names = pi >= 0 ? [argv[pi + 1]] : ["kr-2026-12-27"];
  if (argv.indexOf("--all") >= 0) names = Object.keys(PRICE_SETS);
  var all = {}, texts = {};
  names.forEach(function (n) { var r = report(n); texts[n] = r.text; all[n] = r.data; });
  if (ji >= 0) fs.writeFileSync(argv[ji + 1], JSON.stringify(all, null, 1) + "\n");
  if (argv.indexOf("--write-doc") >= 0) {
    // the write-up carries each price set's tables between a pair of markers
    var docFile = G_DIR + "docs/research/part-2-gpd.md", doc = fs.readFileSync(docFile, "utf8");
    names.forEach(function (n) {
      var a = "<!-- part2-gpd:" + n + " -->", b = "<!-- /part2-gpd:" + n + " -->";
      var i = doc.indexOf(a), j = doc.indexOf(b);
      if (i < 0 || j < 0) return;
      doc = doc.slice(0, i + a.length) + "\n" + texts[n] + "\n" + doc.slice(j);
    });
    if (names.length > 1) {
      var sa = "<!-- part2-gpd:summary -->", sb = "<!-- /part2-gpd:summary -->", si = doc.indexOf(sa), sj = doc.indexOf(sb);
      if (si >= 0 && sj >= 0) doc = doc.slice(0, si + sa.length) + "\n" + summary(all) + "\n" + doc.slice(sj);
    }
    fs.writeFileSync(docFile, doc);
  } else names.forEach(function (n) { console.log(texts[n]); });
}
module.exports = { report: report, honeLevel: honeLevel, lnCP: lnCP, buildSystems: buildSystems, solve: solve, BRACKETS: BRACKETS };
