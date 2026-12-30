/**
 * scroll-sim.js — one accessory infusion slot, lived many times: no scroll or
 * a scroll of each grade, then infusing, with no controllers, a few, or many.
 *
 *   node tools/scroll-sim.js                    summary to stdout
 *   node tools/scroll-sim.js --write            also write data/scrolls.json
 *   node tools/scroll-sim.js --trials 4000      fewer lives, for a quick look
 *
 * ../model.js works the same slot out exactly, but without controllers: they
 * cannot be traded, so they have no gold price. This puts them in. A life is:
 * roll three lines, spend controllers on the roll if a reroll can lift it past
 * a bar, save the set if it beats the saved one, gain rank. What the slot holds
 * is recorded at every stop a plan could end on, and the page (../app.js)
 * prices the plans.
 *
 * The bar is what makes a controller count. Spending one on any roll that
 * beats the saved set wastes them early, on sets a later roll replaces anyway:
 * 14 spent that way leave an empty slot at D 3.01 by rank 11, 12 spent only on
 * rolls that can pass a bar between a grade 4 and a grade 3 scroll's set leave
 * it at 3.12. So a case is a bar, set where an empty slot spends so many
 * controllers by rank 11, and a slot that starts on a scroll keeps to the same
 * bar: the same player either way.
 *
 * The generator is seeded, so a run with the same arguments writes the same
 * file. Checks on the file are in ../test.js.
 */
"use strict";
var fs = require("fs"), path = require("path");
var G_DIR = path.dirname(__dirname) + path.sep;
var GAME = JSON.parse(fs.readFileSync(G_DIR + "data/game.json", "utf8"));
var M = require("../model.js").create(GAME);
var INF = GAME.infusion, KIND = "accessory", REF = M.ref;

var args = process.argv.slice(2);
function arg(name, dflt) { var i = args.indexOf(name); return i < 0 ? dflt : +args[i + 1]; }
var TRIALS = arg("--trials", 20000), TUNE_TRIALS = Math.min(TRIALS, 4000), FEW = 6, MANY = 20;

// what the slot stands beside: a character whose other slots hold this much
var OTHER_LINES_BP = REF.lineBp, OTHER_ATTACK_PCT = 15;

// ── lines ──
var TYPES = ["skillPower", "skillDamage", "flatAttack", "mainStat", "blank", "blank", "blank"];
var TYPE_P = [INF.kindPct.skillPower, INF.kindPct.skillDamage, INF.kindPct.flatAttack, INF.kindPct.mainStat,
  INF.kindPct.none / 3, INF.kindPct.none / 3, INF.kindPct.none / 3].map(function (x) { return x / 100; });
var GRADE_P = INF.gradePct.map(function (x) { return x / 100; });
function rankMult(r) { return 0.85 + 0.15 * r; }
/** What one line adds at a rank: bp in the line row, flat attack, main stat. */
function lineAt(t, g, r) {
  if (t < 2) return { bp: INF.lineBp[KIND][TYPES[t]][g][r - 1], flat: 0, ms: 0 };
  if (t === 2) return { bp: 0, flat: INF.rank1[KIND].flatAttack[g] * rankMult(r), ms: 0 };
  if (t === 3) return { bp: 0, flat: 0, ms: INF.rank1[KIND].mainStat[g] * rankMult(r) };
  return { bp: 0, flat: 0, ms: 0 };
}
// one number to compare sets by, the model's: about ln, at rank 6, on a mid character
var SCORE = TYPES.map(function (_, t) {
  return [0, 1, 2, 3, 4].map(function (g) {
    var l = lineAt(t, g, 6);
    return l.bp / 1e4 / (1 + REF.lineBp / 1e4) + l.flat / REF.rawAttack + 0.5 * l.ms / REF.ms;
  });
});
function scoreOf(lines) { var s = 0; for (var i = 0; i < lines.length; i++) s += SCORE[lines[i][0]][lines[i][1]]; return s; }
/** Damage the slot adds over an empty rank 1 slot, D = 100 ln. */
function damage(rank, lines) {
  var bp = 0, flat = 0, ms = 0;
  for (var i = 0; i < lines.length; i++) { var l = lineAt(lines[i][0], lines[i][1], rank); bp += l.bp; flat += l.flat; ms += l.ms; }
  var atk = INF.rankAttackPctPerRank[KIND] * (rank - 1);
  return 100 * (Math.log(1 + (OTHER_LINES_BP + bp) / 1e4) - Math.log(1 + OTHER_LINES_BP / 1e4) +
                Math.log(1 + (OTHER_ATTACK_PCT + atk) / 100) - Math.log(1 + OTHER_ATTACK_PCT / 100) +
                flat / REF.rawAttack + 0.5 * ms / REF.ms);
}

// ── a seeded generator: the same rolls every run ──
var SEED = 1;
function rnd() {
  SEED |= 0; SEED = SEED + 0x6D2B79F5 | 0;
  var t = Math.imul(SEED ^ SEED >>> 15, 1 | SEED);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function pick(ps) { var x = rnd(), i = 0; while (i < ps.length - 1 && x >= ps[i]) { x -= ps[i]; i++; } return i; }

// ── the stops a plan can end on ──
var FIXED = [0, 1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90];   // so many infusions, whatever the rank
var AFTER = [100, 300, 600];                              // so many more past rank 11, for lines alone
var NEED = INF.xpToNextRank, XP = INF.xpPerInfusion, JUMP = INF.instantRankUpPct;
var SCROLLS = INF.scrolls.accessory, TYPE_OF = { skillPower: 0, skillDamage: 1 };

/**
 * One life of the slot from `grade` (0 = no scroll). A controller is spent on
 * an unsaved roll while some single reroll can lift the set past the saved
 * one and past `floor`, on the reroll that is expected to lift it most;
 * Infinity = never.
 */
function life(grade, floor, out) {
  var rank = grade ? SCROLLS[grade].rank : 1, xp = 0, ctl = 0, n = 0;
  var saved = grade ? SCROLLS[grade].lines.map(function (l) { return [TYPE_OF[l[0]], l[1]]; }) : [];
  var savedScore = scoreOf(saved), fi = 0, ai = 0, at11 = rank === 11 ? 0 : -1, seen = rank;
  function rec(key) { var o = out[key] || (out[key] = { n: 0, d: 0, c: 0, k: 0 }); o.n += n; o.d += damage(rank, saved); o.c += ctl; o.k++; }
  function gain(part) {                                    // a reroll is a quarter of an infusion's rank progress
    if (rank >= 11) return;
    if (rnd() < JUMP[rank - 1] / 100 * part) { rank++; xp = 0; }
    else { xp += XP[rank - 1] * part; if (xp >= NEED[rank - 1]) { rank++; xp = 0; } }
    if (rank === 11 && at11 < 0) at11 = n;
  }
  rec("n" + FIXED[fi++]); rec("r" + rank);
  for (;;) {
    n++;
    var roll = [[pick(TYPE_P), pick(GRADE_P)], [pick(TYPE_P), pick(GRADE_P)], [pick(TYPE_P), pick(GRADE_P)]];
    gain(1);
    if (floor < Infinity) {
      for (var used = 0; used < 3; used++) {
        var S = scoreOf(roll), bar = Math.max(S, savedScore, floor), best = 0, bi = -1, byType = true;
        for (var i = 0; i < 3; i++) {
          var rest = S - SCORE[roll[i][0]][roll[i][1]], eType = 0, eGrade = 0, t, g, v;
          for (t = 0; t < 7; t++) { v = rest + SCORE[t][roll[i][1]] - bar; if (v > 0) eType += TYPE_P[t] * v; }
          for (g = 0; g < 5; g++) { v = rest + SCORE[roll[i][0]][g] - bar; if (v > 0) eGrade += GRADE_P[g] * v; }
          if (eType > best) { best = eType; bi = i; byType = true; }
          if (eGrade > best) { best = eGrade; bi = i; byType = false; }
        }
        if (bi < 0 || best < 1e-12) break;
        if (byType) roll[bi][0] = pick(TYPE_P); else roll[bi][1] = pick(GRADE_P);
        ctl++; gain(0.25);
      }
    }
    var rs = scoreOf(roll);
    if (rs > savedScore) { saved = roll; savedScore = rs; }
    while (seen < rank) { seen++; rec("r" + seen); }
    if (fi < FIXED.length && n === FIXED[fi]) rec("n" + FIXED[fi++]);
    if (at11 >= 0) {
      if (ai < AFTER.length && n - at11 === AFTER[ai]) rec("a" + AFTER[ai++]);
      if (ai >= AFTER.length && fi >= FIXED.length) return;
    }
  }
}
function lives(grade, floor, trials) {
  var out = {};
  for (var t = 0; t < trials; t++) { SEED = 12345 + t * 7919; life(grade, floor, out); }
  return out;
}
/** The bar at which an empty slot has spent about `want` controllers by rank 11. */
function tune(want) {
  var lo = 0, hi = 0.03;                                   // a higher bar spends fewer
  for (var i = 0; i < 14; i++) {
    var mid = (lo + hi) / 2, o = lives(0, mid, TUNE_TRIALS).r11;
    if (o.c / o.k > want) lo = mid; else hi = mid;
  }
  return +((lo + hi) / 2).toFixed(5);
}

var CASES = [
  { id: "none", name: "No controllers", floor: Infinity },
  { id: "few", name: "About " + FEW + " a slot", floor: tune(FEW) },
  { id: "many", name: "About " + MANY + " a slot", floor: tune(MANY) }
];
var data = {
  about: "One accessory infusion slot, simulated by tools/scroll-sim.js: from no scroll (0) or a scroll of grade 1 to 6, then infusing, with no controllers or with a bar set where an empty slot spends about " + FEW + " or about " + MANY + " by rank 11 (a controller is spent only on a roll that a reroll can lift past the bar; bars are in the model's set score, where a grade 4 scroll's set is " + scoreOf([[0, 4], [0, 1], [1, 0]]).toFixed(4) + " and a grade 3's " + scoreOf([[0, 3], [1, 3], [1, 3]]).toFixed(4) + "). Each stop is [key, infusions, D, controllers], averaged over the lives: key n12 = after 12 infusions, r8 = on reaching rank 8, a300 = 300 infusions past rank 11. D is 100 ln of the damage the slot adds over an empty rank 1 slot, beside a character whose other slots hold otherLinesBp in the infusion-line row and otherAttackPct of attack %. app.js prices the plans; rerun the tool with --write after game.json's infusion tables change, and bump the pin in app.js.",
  trials: TRIALS, otherLinesBp: OTHER_LINES_BP, otherAttackPct: OTHER_ATTACK_PCT,
  cases: [], stops: {}
};
CASES.forEach(function (cs) {
  data.cases.push(cs.floor < Infinity ? { id: cs.id, name: cs.name, bar: cs.floor } : { id: cs.id, name: cs.name });
  data.stops[cs.id] = {};
  for (var grade = 0; grade <= 6; grade++) {
    var out = lives(grade, cs.floor, TRIALS), rows = [];
    Object.keys(out).forEach(function (k) {
      var o = out[k];
      rows.push([k, +(o.n / o.k).toFixed(1), +(o.d / o.k).toFixed(4), +(o.c / o.k).toFixed(1)]);
    });
    data.stops[cs.id][grade] = rows;
  }
});

function stop(cs, grade, key) { return data.stops[cs][grade].filter(function (r) { return r[0] === key; })[0]; }
data.cases.forEach(function (cs) {
  console.log("\n" + cs.name + (cs.bar ? ", bar " + cs.bar : ""));
  console.log("start       as is, D | to rank 11: infusions, controllers, D | saves, ahead at rank 11");
  var none = stop(cs.id, 0, "r11");
  for (var g = 0; g <= 6; g++) {
    var a = stop(cs.id, g, "n0"), b = stop(cs.id, g, "r11");
    console.log((g ? "grade " + g : "no scroll").padEnd(11), a[2].toFixed(2).padStart(8), " |", String(b[1]).padStart(10), String(b[3]).padStart(12), b[2].toFixed(2).padStart(6),
      " |", (none[1] - b[1]).toFixed(0).padStart(5), ((b[2] - none[2] >= 0 ? "+" : "") + (b[2] - none[2]).toFixed(2)).padStart(8));
  }
});

if (args.indexOf("--write") >= 0) {
  var file = G_DIR + "data/scrolls.json";
  fs.writeFileSync(file, JSON.stringify(data).replace(/\],\[/g, "],\n[").replace(/"(\d)":\[\[/g, "\n\"$1\":[\n[") + "\n");
  console.log("\nwrote " + path.relative(process.cwd(), file));
}
