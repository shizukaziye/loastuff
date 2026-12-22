/* node aion2-genus/cp/test.js : checks of the Combat Power solver (cp.js) */
'use strict';
const K = require('../../aion2-planner/kpd.js'), G = require('../genus.js'), C = require('./cp.js');
let bad = 0;
function check(label, got, lo, hi, d) {
  const ok = got >= lo - 1e-9 && got <= hi + 1e-9; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(62)} ${Number(got).toFixed(d || 0).padStart(10)}   want ${lo} to ${hi}`);
}
K.tune(300000);
const w = C.weights(K.CPL);

// 1. the lists: every slot names no more lines than it rolls, and every line is in some slot
for (const b of C.BOARD_KEYS) for (const cl of C.CLASSES.concat([])) { const p = C.poolOf(b, cl); check(`${b} ${cl}: lines named within the slot's size`, p.lines.length, 1, p.size); }
{
  const used = new Set(); for (const b of C.BOARD_KEYS) for (const cl of C.CLASSES) for (const id of C.poolOf(b, cl).lines) used.add(id);
  check('every line sits in a slot', Object.keys(C.LINES).filter((id) => !used.has(id)).length, 0, 0);
  check('damage lines keep the damage page\'s ranges', Object.keys(G.LINES).filter((id) => C.LINES[id] && (C.LINES[id].h + '') !== (G.LINES[id].h + '') ).length, 0, 0);
  check('damage lines keep the damage page\'s Unique ranges', Object.keys(G.LINES).filter((id) => C.LINES[id] && (C.LINES[id].u + '') !== (G.LINES[id].u + '')).length, 0, 0);
}
// 2. states: 144 with slots 2 and 8 as a class of their own; nine slots open on a blank board
check('open slots on a blank board', C.openSlots(0).length, 9, 9);
check('locks in the last state', C.lockCount(C.NS - 1), 9, 9);
// 3. one chosen line: 36 crystals a press until it shows, then stop, by hand
{
  const p = 0.2 / 12, fine = [[], [], [{ p, v: 1e9 }], [], []];
  const sol = C.solveBoard(fine), fw = C.forward(sol);
  check('one chosen line in slot 4 costs 36 / chance', fw.cost, 36 / p - 0.5, 36 / p + 0.5);
}
// 4. the solver agrees with the damage page's on the same four classes (slots 2 and 8 empty)
{
  const one = (p) => [{ p, v: 1e9 }], a = C.forward(C.solveBoard([one(0.05 / 10), [], one(0.05 / 14), one(0.05 / 14), []])).cost;
  check('four chosen Heroic lines (Raid Relay 25,500)', a, 25000, 25800);
}
// 5. plans: more crystals never buy less, no plan beats a perfect set, the budget is met
const pts = C.sweep(w), perf = C.perfect(w).total;
let mono = 1; for (let i = 1; i < pts.length; i++) if (!(pts[i].cost >= pts[i - 1].cost * 0.98 && pts[i].cp >= pts[i - 1].cp - 1)) mono = 0;
check('a higher price never buys less', mono, 1, 1);
check('the dearest plan stays under a perfect set, share', pts[pts.length - 1].cp / perf, 0.8, 1, 3);
const r = C.planFor(w, 100000, pts);
check('the 100,000 plan spends about 100,000', r.cost, 95000, 105000);
check('the 100,000 plan: share of a perfect set, %', r.cp / perf * 100, 50, 85, 1);
// 6. the top line of slot 4 on the Special board is Double Chance, and it is always worth a lock at Heroic
check('Special slot 4: Double Chance is the best line', r.per.special.aim.s4[0].id === 'dbl' ? 1 : 0, 1, 1);
check('Special slot 4: Double Chance is locked at some roll', r.per.special.aim.s4[0].grade ? 1 : 0, 1, 1);
// 7. weights follow Combat Power
{ K.tune(150000); const lo = C.weights(K.CPL).dbl; K.tune(300000); check('Double Chance is worth more on a stronger character, ratio', C.weights(K.CPL).dbl / lo, 1.5, 2.5, 2); }
console.log(bad ? `\n${bad} FAILED` : '\nall checks passed');
process.exit(bad ? 1 : 0);
