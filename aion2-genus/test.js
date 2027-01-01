/* node test.js — checks the Genus solver against published figures, its own bookkeeping and a play-through of the real rolls. */
const A2 = require('../aion2-damage-math/model.js');
const { PRESETS } = require('../aion2-damage-math/presets.js');
const G = require('./genus.js');

let fails = 0;
function check(label, got, lo, hi, d = 0) {
  const ok = got >= lo && got <= hi;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(58)} ${got.toFixed(d).padStart(11)}   want ${lo.toFixed(d)} to ${hi.toFixed(d)}`);
}

// ---------- 1. press costs as read in game: 4 crystals for each open slot plus the lock charge ----------
[36, 40, 44, 60, 96, 172, 248, 324, 400].forEach((c, n) => check('press, ' + n + ' locked', G.pressCost(n), c, c));
// Kinah follows at 250 a crystal: 9,000 a press with nothing locked and 100,000 with eight locks
check('Kinah, nothing locked', G.pressCost(0) * G.KINA_PER_CRYSTAL, 9000, 9000);
check('Kinah, 8 locked', G.pressCost(8) * G.KINA_PER_CRYSTAL, 100000, 100000);

// ---------- 2. Raid Relay's finished-board table: four chosen lines (slots 4, 1, 5, 7), any value ----------
function chosen(p15, p4, p7) {
  const BIG = 1e9, one = (p) => [{ p, v: BIG, vc: 0, vp: 0 }];
  const sol = G.solveBoard([one(p15), [], one(p4), one(p7)], 0);
  return G.forward(sol, 0).cost;
}
check('four chosen Heroic lines, monster board (RR 25,500)', chosen(0.05 / 10, 0.05 / 14, 0.05 / 14), 25000, 25800);
check('four chosen Unique or better (RR 6,300)', chosen(0.2 / 10, 0.2 / 14, 0.2 / 14), 6150, 6450);
check('Special board is about 2,400 cheaper (RR)', chosen(0.05 / 10, 0.05 / 14, 0.05 / 14) - chosen(0.05 / 10, 0.05 / 12, 0.05 / 12), 2000, 2800);

// ---------- 3. line values on Paroxysmal's sheet against Ludra, with Marking Shot's 300 Critical Hit ----------
// You fight from the front and land 85% of hits there (the rest from behind), and Critical Hit and Accuracy count at
// half. The page starts with Accuracy level with the boss's Block; these checks take a character 200 short of it.
const inputs = Object.assign({}, PRESETS.paroxysmal.values, { critBuff: 300 });
const opts = { acc: 1000, block: 1200 };
check('by default Accuracy starts 200 short of the Block', G.valuer(A2, inputs, {}).accHead, 200, 200);
const val = G.valuer(A2, inputs, opts), uv = G.units0(val);
check('Double Chance 3%', uv.u.dbl * 3, 2.5, 2.9, 2);
check('PvE Damage Boost 4% against 65% tolerance', uv.u.pveDb * 4, 3.2, 3.7, 2);
check('Critical Hit 30, first line, full damage', uv.u.critHit * 30, 2.3, 2.9, 2);
check('Damage Boost 3%', uv.u.db * 3, 2.4, 2.8, 2);
check('PvE Attack 20', val.lin.pveAtk * 20, 0.30, 0.42, 3);
check('Attack Bonus 16', uv.u.atkBonus * 16, 0.28, 0.42, 3);
check('Max Attack 20', uv.u.maxAtk * 20, 0.28, 0.42, 3);
check('Critical Hit to the cap', val.critHead, 425, 427);
// boss Defense is far above your Penetration, so each 100 Penetration adds 10 damage to every skill use
check('Penetration 200', uv.u.pen * 200, 0.35, 0.60, 3);
check('Penetration 200 beats Max Attack 20 on this sheet, ratio', (uv.u.pen * 200) / (uv.u.maxAtk * 20), 1.05, 1.8, 2);
check('past the cap a point of Critical Hit is worth nothing', val.critMarg(430), 0, 0, 4);
// front and back: 85% of hits from the front leaves 15% for the back, and the other way round at 70%
check('Front Attack Damage Boost 3% at 85% of hits', uv.u.frontDb * 3, 2.45, 2.60, 2);
check('Back Attack Damage Boost 3% on the other 15%', uv.u.backDb * 3, 0.40, 0.50, 2);
const valB = G.valuer(A2, inputs, Object.assign({}, opts, { stance: 'back' })), uvB = G.units0(valB);
check('from behind: Back Attack Damage Boost 3% at 70%', uvB.u.backDb * 3, 2.0, 2.2, 2);
check('from behind: Front Attack Damage Boost 3% on the other 30%', uvB.u.frontDb * 3, 0.85, 0.95, 2);
// accuracy: 200 short x 6.7 per 100 = 13.4% parried; 85% of hits can be parried; a parry halves the hit
check('parry chance at 200 Accuracy short', val.parryNow, 0.1335, 0.1345, 4);
check('damage won back by closing the 200', val.accAt(200), -100 * Math.log(1 - 0.85 * 0.134 * 0.5) - 0.01, -100 * Math.log(1 - 0.85 * 0.134 * 0.5) + 0.01, 3);
check('Accuracy past the boss\'s Block is worth nothing', val.accAt(300) - val.accAt(200), 0, 0, 4);
check('from behind only 30% of hits can be parried', valB.accAt(200) / val.accAt(200), 0.33, 0.37, 3);
check('Accuracy Bonus 40, full damage', uv.u.acc * 40, 1.1, 1.3, 2);
// lines that pay only on crits are worth what the crit rate at the end of the plan makes them worth
check('Critical Damage Boost 3% at today\'s 7% crit', uv.u.critDb * 3, 0.15, 0.27, 2);
check('Critical Damage Boost 3% at the 50% cap', G.units(val, 0, 0, 0, val.critHead).u.critDb * 3, 0.95, 1.10, 2);
// PvE Attack, Boss Attack, Front Attack, Back Attack and Critical Attack are left out on purpose. Front, Back and
// Critical Attack are in no slot's list; PvE Attack and Boss Attack are listed in slots 1 and 5 and priced at nothing
// until the visitor switches them in (opts.bossAtk).
{
  let offered = 0;
  for (const b of G.BOARD_KEYS) for (let i = 1; i <= 9; i++) for (const id of G.poolOf(b, G.SLOT_CLASS[i]).lines) if (G.LEFT_OUT.indexOf(id) >= 0 && G.BOSS_ATK.indexOf(id) < 0) offered++;
  check('Front, Back and Critical Attack offered to the solver', offered, 0, 0);
  check('slots 1 and 5 still roll ten lines', G.poolOf('cogni', 's15').size, 10, 10);
  const p = G.plan(A2, inputs, opts, 20000, null, {});
  let locks = 0;
  for (const id of G.LEFT_OUT) locks += p.per.cogni.unit(id) > 0 && G.poolOf('cogni', 's15').lines.indexOf(id) >= 0 ? 1 : 0;
  check('left-out attack lines the plan can lock', locks, 0, 0);
  // switched in, both are priced, the plan can lock them, and the same price buys more
  const on = Object.assign({}, opts, { bossAtk: true }), q = G.plan(A2, inputs, on, 20000, null, {});
  check('switched in: PvE Attack and Boss Attack are priced', (q.per.cogni.unit('pveAtk') > 0 ? 1 : 0) + (q.per.cogni.unit('bossAtk') > 0 ? 1 : 0), 2, 2);
  check('switched in: Front, Back and Critical Attack still are not', ['frontAtk', 'backAtk', 'critAtk'].filter((id) => G.poolOf('cogni', 's15').lines.indexOf(id) >= 0).length, 0, 0);
  check('switched in: the same price buys more damage', q.total - p.total, 0.01, 1.5, 2);
  check('switched in: a PvE Attack 20 roll is level with Attack Bonus 16, ratio', (val.lin.pveAtk * 20) / (val.lin.atkBonus * 16), 0.9, 1.2, 2);
}
// "Max Attack, then Attack Bonus" is Korean endgame advice, and the model agrees on a Korean sheet. On a Global
// sheet the two sit within a tenth of each other. (PvE and Boss Attack come out level with them in this model, but the
// one Global test has Boss Attack lower than the formula gives it, so they are left out.)
{
  const k = G.valuer(A2, PRESETS.kr.values, {}).lin;
  check('Korean sheet: Max Attack 20 beats Attack Bonus 16, ratio', (k.maxAtk * 20) / (k.atkBonus * 16), 1.3, 2.5, 2);
  check('Korean sheet: Attack Bonus 16 beats PvE Attack 20, ratio', (k.atkBonus * 16) / (k.pveAtk * 20), 1.1, 2.5, 2);
  check('this sheet: Max Attack 20 against Attack Bonus 16, ratio', (uv.u.maxAtk * 20) / (uv.u.atkBonus * 16), 0.9, 1.1, 2);
}

// "Price lines for": up the ladder Max Attack gains on Attack Bonus at every rung, and the top rung is the Korean sheet
{
  const mine = Object.assign({}, PRESETS.paroxysmal.values, { critBuff: 300 });
  const ratio = (key) => { const l = G.valuer(A2, G.futureSheet(mine, key, PRESETS.kr.values), opts).lin; return (l.maxAtk * 20) / (l.atkBonus * 16); };
  let last = ratio(0);
  for (const f of G.FUTURE) { const r = ratio(f[0]); check('ladder, ' + f[0] + ': Max Attack gains on Attack Bonus', r - last, 0.01, 2, 2); last = r; }
  check('ladder, Maxed Global: Max Attack 20 over Attack Bonus 16', ratio('gmax'), 1.2, 1.8, 2);
  check('ladder, an old save (1) is the Korean rung', G.futureKey(1) === 'kr' && G.futureKey('x') === 0 ? 1 : 0, 1, 1);
  const top = G.futureSheet(mine, 'kr', PRESETS.kr.values), g = G.futureSheet(mine, 'gmax', PRESETS.kr.values);
  check('ladder, Korea: Perfect 56 and Weapon Damage Boost 77', top.perfect + top.wdb, 133, 133);
  check('ladder, Maxed Global: Perfect 50 and Weapon Damage Boost 40', g.perfect + g.wdb, 90, 90);
  check('ladder keeps your Penetration and the boss', (top.pen === mine.pen && g.pen === mine.pen && g.tol === mine.tol) ? 1 : 0, 1, 1);
}

// Damage Tolerance lines (slot 7) are rated by Combat Power against their Damage Boost line; off, the plan is the old one
{
  const K = require('../aion2-planner/kpd.js'); K.tune(300000);
  const rate = G.tolRate(K.CPL), mine = Object.assign({}, PRESETS.paroxysmal.values, { critBuff: 300 });
  const on = G.valuer(A2, mine, Object.assign({ tolRate: rate }, opts)), off = G.valuer(A2, mine, opts);
  check('tolerance over Damage Boost in Combat Power at 300k', rate.tol, 0.55, 0.65, 2);
  check('PvE Damage Tolerance 4% is that share of PvE Damage Boost 4%', on.lin.pveTol * 4 / on.poolAt(4), rate.pveTol, rate.pveTol * 1.05, 3);
  check('Weapon Damage Tolerance 3% against Weapon Damage Boost 3%', on.lin.wTol / on.lin.wdb, rate.wTol - 1e-9, rate.wTol + 1e-9, 3);
  check('left out, the lines are worth nothing', off.lin.pveTol + off.lin.tol + off.lin.critTol + off.lin.wTol, 0, 0);
  const a = G.plan(A2, mine, Object.assign({ tolRate: rate }, opts), 20000, {}), b = G.plan(A2, mine, opts, 20000, {});
  check('rated, the plan is worth more', a.total - b.total, 0.5, 15, 2);
  check('slot 7 offers PvE Damage Tolerance on Varian, not on Special', (G.BOARDS.varian.s7.lines.indexOf('pveTol') >= 0 && G.BOARDS.special.s7.lines.indexOf('pveTol') < 0) ? 1 : 0, 1, 1);
}

// ---------- 4. the solver's books balance: price x gain - cost = the value it reports ----------
const LAM = 20000;
function board(b, lam, uvx) {
  const unit = (id) => G.unitOn(uvx, b, id);
  return G.solveBoard(G.CLASSES.map((cl) => G.classAtoms(G.poolOf(b, cl), unit, lam)), 0);
}
for (const b of ['cogni', 'special']) {
  const sol = board(b, LAM, uv), fw = G.forward(sol, 0);
  check(`${b}: value - cost against W, relative gap x1e6`, Math.abs(fw.v - fw.cost - sol.W[0]) / sol.W[0] * 1e6, 0, 1, 3);
}

// ---------- 5. play the real rolls with the solver's rules: the bill and the gain match what it expects ----------
function play(b, lam, uvx, runs, seed) {
  const sol = board(b, lam, uvx), W = sol.W, rand = G.rng(seed), unit = (id) => G.unitOn(uvx, b, id);
  let cost = 0, val = 0;
  for (let n = 0; n < runs; n++) {
    let idx = 0;
    for (;;) {
      if (!(W[idx] > 0)) break;
      cost += G.pressCost(G.lockCount(idx));
      const open = G.openSlots(idx), cs = [], vs = [];
      for (const k of open) {
        const pool = G.poolOf(b, G.CLASSES[k]), g = rand(), grade = g < 0.05 ? 'h' : g < 0.2 ? 'u' : null;
        if (!grade) continue;
        const id = pool.lines[Math.floor(rand() * pool.size)];
        if (!id || !(unit(id) > 0)) continue;
        const r = G.LINES[id][grade];
        cs.push(k); vs.push(lam * unit(id) * (r[0] + (r[1] - r[0]) * rand()));
      }
      let stop = 0; for (const v of vs) stop += v;
      let best = Math.max(stop, W[idx]), bm = stop >= W[idx] ? -1 : 0;
      for (let m = 1; m < (1 << vs.length); m++) {
        let sum = 0, j = idx;
        for (let i = 0; i < vs.length; i++) if (m & (1 << i)) { sum += vs[i]; j += G.STRIDE[cs[i]]; }
        if (sum + W[j] > best) { best = sum + W[j]; bm = m; }
      }
      if (bm === 0) continue;
      if (bm < 0) { val += stop; break; }
      for (let i = 0; i < vs.length; i++) if (bm & (1 << i)) { val += vs[i]; idx += G.STRIDE[cs[i]]; }
    }
  }
  return { cost: cost / runs, val: val / runs, sol };
}
for (const [b, seed] of [['cogni', 7], ['special', 11]]) {
  const r = play(b, LAM, uv, 4000, seed), fw = G.forward(r.sol, 0);
  check(`${b}: played bill / expected bill`, r.cost / fw.cost, 0.93, 1.07, 3);
  check(`${b}: played gain / expected gain`, r.val / fw.v, 0.95, 1.05, 3);
  check(`${b}: played net / solver value`, (r.val - r.cost) / r.sol.W[0], 0.95, 1.05, 3);
}

// ---------- 6. the whole plan ----------
const t0 = Date.now(), pts = G.sweep(A2, inputs, opts, null, G.LADDER), tSweep = Date.now() - t0;
let mono = 1;
for (let i = 1; i < pts.length; i++) if (!(pts[i].cost >= pts[i - 1].cost * 0.98 && pts[i].total >= pts[i - 1].total - 0.2)) mono = 0;
check('a higher price never buys less', mono, 1, 1);
const perf = G.perfect(A2, inputs, opts);
check('a perfect set stops at the crit cap', perf.amounts.crit, val.critHead * 0.9, val.critHead * 1.1);
check('a perfect set stops at the accuracy cap', perf.amounts.acc, val.accHead * 0.9, val.accHead * 1.25);
const lam100 = G.priceFor(pts, 100000), p100 = G.plan(A2, inputs, opts, lam100, null, { spread: 400 });
check('the 100,000 plan spends about 100,000', p100.cost, 88000, 112000);
check('the 100,000 plan: share of a perfect set, %', p100.total / perf.total * 100, 60, 95, 1);
check('no plan beats a perfect set', pts[pts.length - 1].total / perf.total, 0.8, 1.0, 3);
// budgets in the millions: past the ladder the plan keeps closing in on a perfect set. With two caps in play a rung
// can land a little past one cap and short of the other, so a step may lose up to 0.25% and the top rung may read
// 0.5% over perfect()'s greedy set (the page shows the larger of the two as the ceiling).
{
  let from = pts[pts.length - 1].next, prev = pts[pts.length - 1], ok = 1;
  for (const lam of G.LADDER_HIGH) {
    const r = G.plan(A2, inputs, opts, lam, null, { start: from, val });
    if (!(r.cost >= prev.cost * 0.98 && r.total >= prev.total - 0.25)) ok = 0;
    from = r.next; prev = r;
  }
  check('past the ladder a higher price still never buys less', ok, 1, 1);
  check('the dearest plan: share of a perfect set, %', prev.total / perf.total * 100, 99, 100.5, 1);
  check('the dearest plan costs millions of crystals', prev.cost, 5e6, 5e7);
}
check('the plan stops at the crit cap', p100.critAdd, 300, val.critHead * 1.06);
check('the plan stops at the accuracy cap', p100.accAdd, 0, val.accHead * 1.06);
check('spread brackets the mean', (p100.spread.lo < p100.cost && p100.spread.hi > p100.cost) ? 1 : 0, 1, 1);
// counted damage takes Critical Hit and Accuracy at half; real damage takes them at full
{
  const e = p100.end, full = e.other + val.poolAt(e.pool) + val.critAt(e.crit) + val.accAt(e.acc), half = e.other + val.poolAt(e.pool) + 0.5 * (val.critAt(e.crit) + val.accAt(e.acc));
  check('real damage = every line at full', Math.abs(p100.real - full), 0, 1e-9, 6);
  check('counted damage = Critical Hit and Accuracy at half', Math.abs(p100.total - half), 0, 1e-9, 6);
}
// at full weight the plan chases more Critical Hit and Accuracy for the same price
{
  const h = G.plan(A2, inputs, opts, 800, null, {}), f = G.plan(A2, inputs, Object.assign({}, opts, { capWeight: 100 }), 800, null, {});
  check('half weight buys less Critical Hit than full weight, ratio', h.critAdd / f.critAdd, 0.3, 0.97, 2);
}
// the same plan from a cold start and from a neighbour's prices must agree
const cold = G.plan(A2, inputs, opts, 15000, null, {}), warm = G.plan(A2, inputs, opts, 15000, null, { start: { uc: cold.prices.uc * 0.6, ua: cold.prices.ua * 1.3, up: cold.prices.up * 1.1, critAdd: 300 } });
check('cold and warm starts agree on damage, %', Math.abs(cold.total - warm.total), 0, 0.25, 3);
check('cold and warm starts agree on the bill, ratio', warm.cost / cold.cost, 0.95, 1.05, 3);
// a board that is already good should be left alone at a low price, and worked on at a high one
const mine = {}; for (const b of G.BOARD_KEYS) mine[b] = G.blankBoard();
Object.assign(mine.cogni[4], { line: 'pveDb', val: 3.6, locked: true }); Object.assign(mine.cogni[3], { line: 'critHit', val: 26, locked: true });
Object.assign(mine.cogni[6], { line: 'critHit', val: 12, locked: false });
const lowP = G.plan(A2, inputs, opts, 300, mine, {}), highP = G.plan(A2, inputs, opts, 30000, mine, {});
check('low price: stop on the started board', lowP.per.cogni.press ? 1 : 0, 0, 0);
check('high price: keep pressing it', highP.per.cogni.press ? 1 : 0, 1, 1);
check('locked lines count as damage held', highP.locked, 3.5, 4.7, 2);
console.log(`\nsweep ${tSweep} ms, solves per rung ${pts.map((p) => p.iters).join(' ')}`);
console.log(`perfect set +${perf.total.toFixed(1)}% counted (+${perf.real.toFixed(1)}% real)   100k plan +${p100.total.toFixed(1)}% counted (+${p100.real.toFixed(1)}% real) at ${Math.round(lam100)} crystals per 1%, 80% of runs ${Math.round(p100.spread.lo)} to ${Math.round(p100.spread.hi)}`);
console.log(`  Critical Hit ${p100.critAdd.toFixed(0)} of ${val.critHead.toFixed(0)}, Accuracy ${p100.accAdd.toFixed(0)} of ${val.accHead.toFixed(0)}`);
for (const p of pts) console.log(`  price ${String(p.lam).padStart(6)}  crystals ${String(Math.round(p.cost)).padStart(8)}  +${p.total.toFixed(2)}%  ${(p.total / perf.total * 100).toFixed(1)}% of perfect`);

// the Combat Power page's solver has its own file of checks (cp/test.js); a failure there fails this run too
try { require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, 'cp', 'test.js')], { stdio: 'inherit' }); } catch (e) { fails++; }

console.log(fails ? `\n${fails} FAILED` : '\nall checks passed');
process.exit(fails ? 1 : 0);
