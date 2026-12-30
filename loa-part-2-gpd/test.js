/**
 * test.js — the model against published figures, and against itself.
 *   node test.js      exit 1 on a failure
 */
"use strict";
var fs = require("fs"), path = require("path");
var GAME = JSON.parse(fs.readFileSync(path.join(__dirname, "data/game.json"), "utf8"));
var SETS = JSON.parse(fs.readFileSync(path.join(__dirname, "data/prices.json"), "utf8")).sets;
var Part2 = require("./model.js");
var M = Part2.create(GAME);

var bad = [];
function near(name, got, want, tol) {
  var ok = Math.abs(got - want) <= tol;
  console.log((ok ? "ok   " : "FAIL ") + name + ": " + (+got.toFixed(3)) + " (want " + want + " ± " + tol + ")");
  if (!ok) bad.push(name);
}
function yes(name, ok) {
  console.log((ok ? "ok   " : "FAIL ") + name);
  if (!ok) bad.push(name);
}

// expected tries with and without juice at one rate, against the published figures
var P = { stone: { destruction: 0, guardian: 0 }, fusion: 0, juice: { ember: 1e9, needle: 1e9 } };
var w = M.honeTable("weapon");
near("tries at 30%, no juice", M.honeLevel(w, 0, P).tries, 3.20, 0.01);
near("tries at 1%, no juice", M.honeLevel(w, 24, P).tries, 88.59, 0.05);
P.juice = { ember: 0, needle: 0 };
near("tries at 30%, juice", M.honeLevel(w, 0, P).tries, 1.65, 0.01);
near("tries at 1%, juice", M.honeLevel(w, 24, P).tries, 44.47, 0.05);
near("forced juice equals free juice", M.honeLevel(w, 24, P, 1).tries, M.honeLevel(w, 24, P).tries, 1e-9);

// infusion
near("infusions rank 1 to 11, mean", M.meanInfusionsToMax(), 516.1, 1.5);
var stepSum = 0; M.rankSteps().forEach(function (r) { stepSum += r.mean; });
near("the same, rank by rank", stepSum, M.meanInfusionsToMax(), 0.01);
var pSum = 0; M.allSets("treasure").forEach(function (s) { pSum += s.p; });
near("odds of every three-line roll sum to 1", pSum, 1, 1e-9);
var lSum = 0; M.infusionLineOutcomes("accessory").forEach(function (o) { lSum += o.p; });
near("odds of one infusion line sum to 1", lSum, 1, 1e-9);
["A", "B"].forEach(function (pos) {
  var s = 0; M.refineLineOutcomes("others", pos).forEach(function (o) { s += o.p; });
  near("odds of one refine line sum to 1, lines " + GAME.gear.lines.positions[pos].join("/"), s, 1, 1e-9);
});

// amplification
var amp = 0; M.HONE_SLOTS.forEach(function (h) { amp += M.honeTable(h.kind).ampTotal[24]; });
near("amplification, all eight at +25", amp, 10710, 0);

// all eight slots 0 to 25 at the first day's prices: 88M
var first = M.buildSystems(SETS["kr-2026-12-23"]), tot = 0;
first.forEach(function (s) { if (s.group === "Slot honing") tot += s.options[25].cost; });
near("all honing, first-day prices, M gold", tot / 1e6, 88.1, 1.5);

// the formula taken apart agrees with the formula
var sys = M.buildSystems(SETS["kr-2026-12-27"]);
var mid = M.solve(sys, 1e6);
near("Combat Power, parts against the whole (1M bracket)", M.cpParts(mid.state).cp, M.combatPower(mid.state), 1e-6);
near("the same on Relic gear, slots at 7", M.cpParts(mid.state, { grade: "relic", slotLevel: 7 }).cp, M.combatPower(mid.state, 7, "relic"), 1e-6);

// the brackets this write-up quotes, Korea's prices of Dec 27 (M gold, whole character)
var want = [2.63, 6.05, 13.8, 41.5, 86.3, 135.5, 206.6, 335.3], prev = -1, mono = true;
Part2.BRACKETS.forEach(function (G, i) {
  var sol = M.solve(sys, G), gold = M.costOf(sys, sol);
  near("whole character at " + Part2.gName(G) + ", M gold", gold / 1e6, want[i], want[i] * 0.01);
  if (sol.ln < prev) mono = false;
  prev = sol.ln;
});
yes("a higher bracket never means less damage", mono);

// a pooled ladder never gets cheaper going up, and loses no gold or damage
var hw = sys.filter(function (s) { return s.id === "hone:weapon"; })[0];
var lad = M.ladder(hw, mid), up = true, g = 0;
lad.forEach(function (r, i) { g += r.gold; if (i && r.gold / r.damage < lad[i - 1].gold / lad[i - 1].damage - 1e-9) up = false; });
yes("weapon ladder: gold per 1% rises stretch to stretch", up);
near("weapon ladder: gold adds up to +25", g, hw.options[25].cost, 1e-6);

// every price set has every price the model reads
Object.keys(SETS).forEach(function (name) {
  var ok = true;
  try {
    M.buildSystems(SETS[name]).forEach(function (s) {
      s.options.forEach(function (o) { if (!(o.cost >= 0) || !isFinite(o.cost)) ok = false; });
    });
  } catch (e) { ok = false; }
  yes("price set " + name + " is complete", ok);
});

// ───────────── planner.js: the transfer, a character's systems, the walk ─────────────

var Planner = require("./planner.js"), pl = Planner.create(Part2, M), KR = SETS["kr-2026-12-27"];
KR.arkGridScale = 1;
function gradeAt(il) { var x = pl.gradeOfLevel(il); return x.grade + " " + x.refine; }
yes("transfer: 1800 is Ancient refine 3, 1795 Ancient refine 2, 1675 Uncommon", gradeAt(1800) === "ancient 3" && gradeAt(1795) === "ancient 2" && gradeAt(1675) === "uncommon 0");
var all25 = { weapon: 25, head: 25, shoulder: 25, chest: 25, pants: 25, gloves: 25 };
yes("old item level: +25 everywhere at 1800 is the upper set", Object.keys(all25).every(function (k) { var o = pl.oldLevels(all25, {}, 1800); return o.level[k] === 1800 && o.track[k] === "upper"; }));
var lowWeapon = pl.oldLevels({ weapon: 25, head: 20, shoulder: 20, chest: 20, pants: 20, gloves: 20 }, { weapon: 40 }, (1755 + 5 * 1775) / 6);
yes("old item level: a lower-set weapon is told from the average", lowWeapon.track.weapon === "lower" && lowWeapon.level.weapon === 1755 && lowWeapon.track.head === "upper");
var AL = GAME.transfer.accessoryLines, nk = Object.keys(AL.main.necklace), th = Object.keys(AL.third)[0];
function acc(a, b, c) { var l = [{ name: nk[0], value: AL.main.necklace[nk[0]][a] }, { name: nk[1], value: AL.main.necklace[nk[1]][b] }]; if (c != null) l.push({ name: th, value: AL.third[th][c] }); return l; }
yes("accessory to scroll: high/high/high 1, high/high/mid 2, high/high 3, high/mid 4, high/low 5, mid/mid 6",
  [acc(2, 2, 2), acc(2, 2, 1), acc(2, 2), acc(2, 1), acc(2, 0), acc(1, 1)].map(function (l) { return pl.scrollGradeOf("necklace", l); }).join("") === "123456");
yes("ability stone: 10/8 is three slots at 7, 10/10 five, 7/7 one at 3, 6/6 none", pl.slotLevelsOf(10, 8).levels.join("") === "77700" && pl.slotLevelsOf(10, 10).levels.join("") === "77777" && pl.slotLevelsOf(7, 7).levels.join("") === "30000" && pl.slotLevelsOf(6, 6).levels.join("") === "00000");
var sg = [17, 14, 10.5, 7, 3, 0.5].map(pl.sigilGradeOf);
yes("sigil scroll: grade 1 at the best bracelet, falling with it, none without lines", sg[0] === 1 && sg.every(function (x, i) { return !i || x >= sg[i - 1]; }) && sg[5] <= 21 && pl.sigilGradeOf(0) === 0);

var pull = {
  astro: { name: "Test", "class": "Gunslinger", itemLevel: 1795, pulledAt: 2,
    equipment: { weapon: 24, weaponAdv: 40, armor: [24, 24, 24, 24, 24], vambrace: 20 },
    accessories: [{ slot: "neck", lines: acc(2, 2) }, { slot: "ear1", lines: [] }],
    classicGemLevels: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], stone: { a: 10, b: 7 },
    gems: [{ effect1: "Attack Power", effect1Level: 5, effect2: "Boss Damage", effect2Level: 4 }, { effect1: "Additional Damage", effect1Level: 3, effect2: "Stagger", effect2Level: 5 }] },
  bracelet: { pulledAt: 1, defaultScore: { linesPct: 10.5 } }
};
var tr = pl.translate(pull), ch = tr.char;
yes("translate: a 1795 character is sixteen Ancient pieces at refine 2, honing kept, belt at 0", Planner.SLOTS.every(function (s) { return ch.gear[s].grade === "ancient" && ch.gear[s].refine === 2; }) && ch.hone.weapon === 24 && ch.hone.gloves === 24 && ch.hone.vambrace === 20 && ch.hone.belt === 0);
yes("translate: scrolls, gems, stone and astrogems land", ch.inf.necklace.scroll === 3 && ch.inf.earring1.scroll === 0 && ch.inf.sigil.scroll >= 10 && ch.inf.sigil.scroll <= 13 && ch.gems.join("") === "1010101010101010101010" && ch.slotLevels.join("") === "77700" && ch.nodes.attack === 5 && ch.nodes.boss === 4 && ch.nodes.additional === 3);
yes("translate: what the pull lacks is flagged", tr.rows.some(function (r) { return r.flag === "assumed"; }) && tr.rows.some(function (r) { return r.flag === "estimate"; }) && pl.translate({ bracelet: null, astro: { itemLevel: 1700 } }).rows.some(function (r) { return r.flag === "missing"; }));

// a main honed to 24 with level 10 gems was reported at about 10,500 after the patch, scrolls used
var full = JSON.parse(JSON.stringify(ch));
["necklace", "earring1", "earring2", "ring1", "ring2"].forEach(function (s) { full.inf[s] = { scroll: 3, n: 0 }; });
full.nodes = { attack: 50, additional: 60, boss: 60 };
var sysF = pl.systemsOf(full, KR), cpF = pl.cpK() * Math.exp(M.lnCP(pl.stateOf(full, sysF)));
near("a transferred 1795 main with its scrolls used, Combat Power", cpF, 10500, 900);
yes("a character's systems start where the character stands", sysF.every(function (s) { return s.start >= 0 && s.start < s.options.length; }) &&
  pl.stateOf(full, sysF).hone.weapon === 24 && pl.stateOf(full, sysF).gems[3] === 10 && pl.stateOf(full, sysF).gear.weapon.refine === 2);

function walk(name, c, o) {
  var plan = pl.path(c, KR, o), T = pl.tiers(plan), prev = plan.start.cp, okUp = true, okGold = true, okDir = true, gold = 0, tg = 0;
  plan.steps.forEach(function (s) {
    if (s.cp < prev - 1e-6) okUp = false; prev = s.cp;
    if (!(s.gold >= 0) || s.rate > pl.RATE_CAP * 1.001) okGold = false;
    if (s.sys && !s.sys.move && s.to <= s.from) okDir = false;
    gold += s.gold;
  });
  T.tiers.forEach(function (t) { tg += t.gold; }); if (T.beyond) tg += T.beyond.gold;
  yes(name + ": Combat Power only rises, no step costs under nothing or over the cap, nothing is un-bought", plan.steps.length > 0 && okUp && okGold && okDir);
  near(name + ": the tiers hold all of the walk's gold", tg / gold, 1, 1e-9);
  yes(name + ": every tier but the last reaches its figure, in order", T.tiers.every(function (t, i) { return (t.reached || i === T.tiers.length - 1) && t.cpTo >= t.cpFrom && (!i || t.gate.cp > T.tiers[i - 1].gate.cp) && (!t.reached || t.cpTo >= t.gate.cp - 1e-6); }));
  return { plan: plan, T: T, gold: gold };
}
var wf = walk("fresh character", pl.fresh()), wt = walk("transferred character", full);
yes("fresh character: starts under the second raid and the walk opens Belgardin Nightmare", wf.plan.start.cp < 1250 && wf.plan.end.cp > 8800 && wf.T.tiers[0].gate.cp === 1250);
yes("gear drops cost no gold and lift the gear", wf.plan.steps.some(function (s) { return s.event && s.gold === 0 && s.d > 0; }));
var nd = pl.path(pl.fresh(), KR, { drops: false, refine: false });
yes("with drops and refining off the gear is left alone", nd.steps.every(function (s) { return !s.event && s.group !== "Refining"; }) && Planner.SLOTS.every(function (s) { return nd.end.state.gear[s].grade === "rare" && nd.end.state.gear[s].refine === 0; }));
var sc = pl.path(full, KR, { scale: 1.1 });
near("a Combat Power you enter scales every figure", sc.start.cp / wt.plan.start.cp, 1.1, 1e-9);
var is = pl.systemsOf(full, KR).filter(function (s) { return s.id === "inf:necklace"; })[0], own = is.start, other = -1;
is.options.forEach(function (o, i) { if (o.bought && o.scroll === 1 && o.infusions === 0) other = i; });
yes("a scroll over a scroll is paid whole; more infusions on the same one cost the difference; nothing goes back", is.move(own, other) === is.options[other].cost && is.move(own, own + 1) === (is.options[own + 1].infusions - is.options[own].infusions) * is.per && isNaN(is.move(other, own)));

// ── the scroll simulation (tools/scroll-sim.js → data/scrolls.json) ──
var SIM = JSON.parse(fs.readFileSync(path.join(__dirname, "data/scrolls.json"), "utf8"));
function simStop(cs, grade, key) { return SIM.stops[cs][grade].filter(function (r) { return r[0] === key; })[0]; }
function slotD(rank, bp, flat, ms) {
  return 100 * (Math.log(1 + (SIM.otherLinesBp + bp) / 1e4) - Math.log(1 + SIM.otherLinesBp / 1e4) +
    Math.log(1 + (SIM.otherAttackPct + GAME.infusion.rankAttackPctPerRank.accessory * (rank - 1)) / 100) - Math.log(1 + SIM.otherAttackPct / 100) +
    flat / M.ref.rawAttack + 0.5 * ms / M.ref.ms);
}
yes("scroll simulation: three cases, seven starts each, every start has its stops",
  SIM.cases.length === 3 && SIM.cases.every(function (c) { return [0, 1, 2, 3, 4, 5, 6].every(function (g) { return simStop(c.id, g, "n0") && simStop(c.id, g, "r11") && simStop(c.id, g, "a600"); }); }));
near("scroll simulation: rank 1 to 11 without controllers, infusions", simStop("none", 0, "r11")[1], M.meanInfusionsToMax(), 4);
[1, 2, 3, 4, 5, 6].forEach(function (g) {
  var def = GAME.infusion.scrolls.accessory[g], bp = 0;
  def.lines.forEach(function (l) { bp += GAME.infusion.lineBp.accessory[l[0]][l[1]][def.rank - 1]; });
  near("scroll simulation: a grade " + g + " scroll as it lands, D", simStop("none", g, "n0")[2], slotD(def.rank, bp, 0, 0), 0.001);
});
// the model works the no-controller slot out exactly: the mean set after 60 rolls, at about rank 2.8
var c60 = M.infusionCurve("accessory", 0).filter(function (p) { return p.infusions === 60; })[0];
near("scroll simulation: 60 infusions on an empty slot against the model's exact curve, D",
  simStop("none", 0, "n60")[2], 100 * (c60.contrib.bp / 1e4 / (1 + SIM.otherLinesBp / 1e4) + c60.contrib.atkPct / (100 + SIM.otherAttackPct) + c60.contrib.flat / M.ref.rawAttack + 0.5 * c60.contrib.ms / M.ref.ms), 0.05);
yes("scroll simulation: without controllers a scroll never ends behind rolling, and a better grade never behind a worse one",
  [1, 2, 3, 4, 5, 6].every(function (g) { return simStop("none", g, "r11")[2] >= simStop("none", g === 6 ? 0 : g + 1, "r11")[2] - 0.005; }));
yes("scroll simulation: controllers lift the slot, more of them lift it more, and a scroll's lead shrinks",
  simStop("few", 0, "r11")[2] > simStop("none", 0, "r11")[2] + 0.2 && simStop("many", 0, "r11")[2] > simStop("few", 0, "r11")[2] + 0.1 &&
  [1, 2, 3].every(function (g) {
    function lead(cs) { return simStop(cs, g, "r11")[2] - simStop(cs, 0, "r11")[2]; }
    return lead("none") > lead("few") && lead("few") > lead("many") && lead("many") > 0;
  }));
yes("scroll simulation: an empty slot spends about what its case says by rank 11",
  Math.abs(simStop("few", 0, "r11")[3] - 6) < 1 && Math.abs(simStop("many", 0, "r11")[3] - 20) < 1.5 && simStop("none", 0, "r11")[3] === 0);

if (bad.length) { console.error(bad.length + " check(s) failed"); process.exit(1); }
console.log("all checks pass");
