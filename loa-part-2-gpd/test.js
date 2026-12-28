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

if (bad.length) { console.error(bad.length + " check(s) failed"); process.exit(1); }
console.log("all checks pass");
