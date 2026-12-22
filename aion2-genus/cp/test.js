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
check('the damage solver keeps its 48 states', G.NS, 48, 48);
check('a board with slots 2 and 8 locked: state', C.boardState([null, {}, { locked: true }, {}, {}, {}, {}, {}, { locked: true }, {}]).idx, 96, 96);
// 3. one chosen line: 36 crystals a press until it shows, then stop, by hand
const A = (p) => [{ p, v: 1e9, vc: 0, va: 0, vp: 0 }];
{
  const p = 0.2 / 12, sol = C.solveBoard([[], [], A(p), [], []], 0), fw = C.forward(sol, 0, false);
  check('one chosen line in slot 4 costs 36 / chance', fw.cost, 36 / p - 0.5, 36 / p + 0.5);
}
// 4. the same four classes as the damage page (slots 2 and 8 empty)
{
  const a = C.forward(C.solveBoard([A(0.05 / 10), [], A(0.05 / 14), A(0.05 / 14), []], 0), 0, false).cost;
  check('four chosen Heroic lines (Raid Relay 25,500)', a, 25000, 25800);
}
// 5. plans: more crystals never buy less, no plan beats a perfect set, the budget is met
const inp = C.inputsFor(K.CPL), S = C.SCALE;
const pts = C.sweep(null, inp, {}, null), perf = C.perfect(null, inp, {}).total;
check('a perfect set, Combat Power', perf * S, 20000, 25000);
let mono = 1; for (let i = 1; i < pts.length; i++) if (!(pts[i].cost >= pts[i - 1].cost * 0.98 && pts[i].total >= pts[i - 1].total - 0.002)) mono = 0;
check('a higher price never buys less', mono, 1, 1);
check('the dearest plan stays under a perfect set, share', pts[pts.length - 1].total / perf, 0.8, 1, 3);
const r = C.plan(null, inp, {}, C.priceFor(pts, 100000), null, {});
check('the 100,000 plan spends about 100,000', r.cost, 92000, 108000);
check('the 100,000 plan: share of a perfect set, %', r.total / perf * 100, 50, 85, 1);
// 6. the top line of slot 4 on the Special board is Double Chance
{
  const unit = r.per.special.unit, best = C.poolOf('special', 's4').lines.slice().sort((x, y) => unit(y) * C.LINES[y].h[1] - unit(x) * C.LINES[x].h[1])[0];
  check('Special slot 4: Double Chance is the best line', best === 'dbl' ? 1 : 0, 1, 1);
  const t = r.per.special.thr.find((x) => x.cls === 's4');
  check('Special slot 4: a top Double Chance roll is worth a lock', r.lam * unit('dbl') * 3 >= t.min ? 1 : 0, 1, 1);
}
// 7. a board you already hold: locked lines count, and a full top board is left alone
{
  const b = C.blankBoard(); b[4] = { line: 'dbl', val: 3, locked: true };
  const q = C.plan(null, inp, {}, r.lam, { special: b }, {});
  check('a locked Double Chance 3% counts as held, Combat Power', q.locked * S, w.dbl * 3 - 1, w.dbl * 3 + 1);
  check('and the plan with it held costs less', q.cost < r.cost ? 1 : 0, 1, 1);
}
// 8. weights follow Combat Power
{ K.tune(150000); const lo = C.weights(K.CPL).dbl; K.tune(300000); check('Double Chance is worth more on a stronger character, ratio', C.weights(K.CPL).dbl / lo, 1.5, 2.5, 2); }
console.log(bad ? `\n${bad} FAILED` : '\nall checks passed');
process.exit(bad ? 1 : 0);
