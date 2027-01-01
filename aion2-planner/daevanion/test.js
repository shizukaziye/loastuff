/* node aion2-planner/daevanion/test.js — the Daevanion Optimizer's search on small boards with known answers. */
'use strict';
const K = require('../kpd.js'), O = require('./optimizer.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error('FAIL ' + m); } };
K.tune(200000);
const ATK = K.effectCp('Attack Bonus +3').cp, RES = K.effectCp('Critical Hit Resist +5').cp, WDB = K.effectCp('Weapon Damage Boost +1.5%').cp;
ok(ATK > RES && WDB > 3 * ATK, 'the weights the boards below lean on');

/* a board from rows of text: S start, a Attack Bonus, r Critical Hit Resist, W a Weapon Damage Boost core (4 crystals),
   e Status Effect Resist (3 crystals, no Combat Power), . nothing; a capital A or R is already open */
const KIND = { a: ['Common', 'Attack Bonus +3'], r: ['Common', 'Critical Hit Resist +5'], w: ['Unique', 'Weapon Damage Boost +1.5%'], e: ['Legend', 'Status Effect Resist +1%'] };
function board(rows) {
  const nodes = []; let id = 0;
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    if (ch === 'S') { nodes.push({ id: ++id, r, c, g: 'None', t: 'Start', o: 0, e: [] }); return; }
    const k = KIND[ch.toLowerCase()]; nodes.push({ id: ++id, r, c, g: k[0], t: 'Stat', o: ch !== ch.toLowerCase() && ch !== 'W' ? 1 : 0, e: [k[1]] });
  }));
  return K.boardModel([{ id: 37, name: 'Marchutan', nodes }], [], [37]);
}
const joined = (M, open) => { // every open node reaches the start through open nodes
  const seen = new Set(M.nodes.filter((x) => x.start).map((x) => x.i)), st = [...seen];
  while (st.length) for (const v of M.nodes[st.pop()].nb) if (open[v] && !seen.has(v)) { seen.add(v); st.push(v); }
  return M.nodes.every((x) => !open[x.i] || seen.has(x.i));
};
const spent = (M, open) => M.nodes.reduce((a, x) => a + (open[x.i] && !x.start ? x.cost : 0), 0);

// 1. the greedy rule walks into the Attack nodes; the best 7 crystals are three Resist nodes and the core behind them
{
  const M = board(['aaaaSrrrw']), g = O.prep(K, M, {}), s = O.grow(g, { open: Uint8Array.from(g.now.open), cnt: Int16Array.from(g.now.cnt), spent: 0 }, 7);
  const r = O.best(K, M, 7, { rounds: 300 });
  ok(Math.abs(O.cp(g, s) - (4 * ATK + 3 * RES)) < 1e-6, 'greedy takes the four Attack nodes first');
  ok(Math.abs(r.gain - (3 * RES + WDB)) < 1e-6 && r.spent === 7, 'the search finds the core: ' + r.gain);
  ok(joined(M, r.open) && r.take.length === 4 && r.drop.length === 0, 'one joined road of four nodes');
  ok(Math.abs(O.best(K, M, 11, { rounds: 300 }).gain - (4 * ATK + 3 * RES + WDB)) < 1e-6, 'and with 11 crystals it takes everything');
}
// 2. reset or not: two Resist nodes are open, the Attack nodes are on the other side
{
  const M = board(['aaSRR']);
  const keep = O.best(K, M, 2, { keep: true, rounds: 200 }), free = O.best(K, M, 2, { rounds: 200 });
  ok(keep.gain === 0 && keep.drop.length === 0 && keep.take.length === 0, 'no reset: nothing to do with 2 crystals');
  ok(Math.abs(free.gain - 2 * (ATK - RES)) < 1e-6 && free.drop.length === 2 && free.take.length === 2, 'reset: both Resist nodes move to Attack');
  const more = O.best(K, M, 3, { keep: true, rounds: 200 });
  ok(more.take.length === 1 && more.drop.length === 0 && Math.abs(more.gain - ATK) < 1e-6, 'no reset, one more crystal: one Attack node');
  ok(O.best(K, M, 1, { keep: true, rounds: 50 }).budget === 2, 'no reset never plans under what is spent');
  ok(O.best(K, M, 1, { rounds: 50 }).spent === 1, 'reset can plan under what is spent');
}
// 3. pins: a banned node blocks the road behind it, a must node is held even when it adds nothing
{
  const M = board(['aaSrrw', '..e...']), at = (r, c) => M.nodes.find((x) => x.r === r && x.c === c).i;
  const ban = O.best(K, M, 6, { ban: [at(0, 3)], rounds: 200 });
  ok(!ban.open[at(0, 3)] && !ban.open[at(0, 5)] && Math.abs(ban.gain - 2 * ATK) < 1e-6, 'a banned node and what is behind it stay closed');
  const must = O.best(K, M, 5, { must: [at(1, 2)], rounds: 200 });
  ok(must.open[at(1, 2)] && must.missed.length === 0 && Math.abs(must.gain - 2 * ATK) < 1e-6, 'a must node is opened, the rest goes to Attack');
  const far = O.best(K, M, 2, { must: [at(0, 5)], rounds: 100 });
  ok(far.missed.length === 1 && far.spent <= 2, 'a must node out of reach is reported, the budget holds');
  const wasBan = board(['aSRR']), b2 = O.best(K, wasBan, 3, { keep: true, ban: [wasBan.nodes.find((x) => x.c === 2).i], rounds: 100 });
  ok(b2.drop.length === 2 && b2.take.length === 1, 'banning an open node closes it and what hung off it');
}
// 4. a bigger board: joined, inside the budget, never under the greedy rule, the same every time
{
  const rows = ['wra.arw', 'r.a.a.r', 'aaaSaaa', 'r.e.a.r', 'wra.arw'], M = board(rows);
  for (const B of [3, 8, 14, 22]) {
    const r = O.best(K, M, B, { rounds: 600 }), again = O.best(K, M, B, { rounds: 600 });
    const g = O.prep(K, M, {}), s = O.grow(g, { open: Uint8Array.from(g.now.open), cnt: Int16Array.from(g.now.cnt), spent: 0 }, B);
    ok(joined(M, r.open) && spent(M, r.open) === r.spent && r.spent <= B, `B=${B}: joined and inside the budget`);
    ok(r.gain >= O.cp(g, s) - 1e-6, `B=${B}: no worse than greedy`);
    ok(r.gain === again.gain && r.open.join() === again.open.join(), `B=${B}: the same answer twice`);
    ok(Math.abs(r.gain - M.value(M.state(r.open))) < 1e-6, `B=${B}: the gain is the planner model's own value`);
    const ord = O.order(K, M, r);
    ok(ord.length === r.take.length && ord.every((i, k) => M.nodes[i].nb.some((v) => M.nodes[v].start || ord.indexOf(v) > -1 && ord.indexOf(v) < k)), `B=${B}: the order opens each node next to one already open`);
  }
}
// 5. skill nodes: the level is worth what the planner says, on a board with two nodes of one skill
{
  const nd = (id, c, g, t, e) => ({ id, r: 0, c, g, t, o: 0, e: [e] });
  const M = K.boardModel([{ id: 31, name: 'Nezekan', nodes: [{ id: 1, r: 0, c: 0, g: 'None', t: 'Start', o: 0, e: [] }, nd(2, 1, 'Legend', 'SkillLevel', 'Snipe +1'), nd(3, 2, 'Legend', 'SkillLevel', 'Snipe +1')] }],
    [{ name: 'Snipe', kind: 'active', level: 18 }], [31]);
  const r = O.best(K, M, 6, { rounds: 50 });
  ok(r.gain === K.skillStep('active', 19) + K.skillStep('active', 20) && r.spent === 6, 'two Active levels, 19 and 20: ' + r.gain);
  ok(O.best(K, M, 5, { rounds: 50 }).gain === K.skillStep('active', 19), 'one level when the second does not fit');
}
// 6. a weight on a skill (the page's `M.skillW`): at 0 the search walks past it, at a half it counts half
{
  const nd = (id, r, c, g, t, e) => ({ id, r, c, g, t, o: 0, e: [e] });
  const mk = () => K.boardModel([{ id: 31, name: 'Nezekan', nodes: [{ id: 1, r: 0, c: 1, g: 'None', t: 'Start', o: 0, e: [] }, nd(2, 0, 0, 'Legend', 'SkillLevel', 'Snipe +1'),
    nd(3, 0, 2, 'Common', 'Stat', 'Attack Bonus +3'), nd(4, 0, 3, 'Common', 'Stat', 'Attack Bonus +3'), nd(5, 0, 4, 'Common', 'Stat', 'Attack Bonus +3')] }], [{ name: 'Snipe', kind: 'active', level: 19 }], [31]);
  const A = mk(), plain = O.best(K, A, 3, { rounds: 50 });
  ok(plain.open[1] && plain.gain === K.skillStep('active', 20), 'unweighted, the skill level wins the 3 crystals');
  const Z = mk(); Z.skillW = { Snipe: 0 }; const zero = O.best(K, Z, 3, { rounds: 50 });
  ok(!zero.open[1] && zero.take.length === 3, 'a useless skill is left closed and the crystals go to Attack');
  const H = mk(); H.skillW = { Snipe: 0.5 }; const half = O.best(K, H, 3, { rounds: 50 });
  ok(half.open[1] && Math.abs(half.cp - 0.5 * K.skillStep('active', 20)) < 1e-6, 'at a half it still wins, counted at half');
}
// 7. a capped stat (the page's `M.groups`): only the first node of the group is worth anything, so one is opened
{
  const M = board(['rrrSaaa']), R = M.nodes.filter((x) => x.label.startsWith('Critical Hit Resist')), A = M.nodes.filter((x) => x.label.startsWith('Attack'));
  for (const x of A) x.stat = 0;
  M.groups = [{ name: 'cap:Attack Bonus', idx: A.map((x) => x.i), steps: [0, ATK, 0, 0] }];
  const r = O.best(K, M, 3, { rounds: 100 });
  ok(A.filter((x) => r.open[x.i]).length === 1 && R.filter((x) => r.open[x.i]).length === 2 && Math.abs(r.cp - ATK - 2 * RES) < 1e-6, 'past the cap the crystals go elsewhere: ' + r.cp);
  const far = board(['aaSr']), F = far.nodes.filter((x) => x.label.startsWith('Attack')); for (const x of F) x.stat = 0;
  far.groups = [{ name: 'cap:Attack Bonus', idx: F.map((x) => x.i), steps: [0, 0, 0] }];
  const z = O.best(K, far, 3, { rounds: 100 });
  ok(F.every((x) => !z.open[x.i]) && z.spent === 1, 'a stat past its cap is left closed');
}
// 8. the polish pass: nothing worthless is left hanging at the end of the plan, on a board with worthless nodes about
{
  const M = board(['ea.ae', 'aaSaa', 'ea.ae', 'aa.aa']);
  for (const B of [5, 9, 13]) {
    const r = O.best(K, M, B, { rounds: 400 });
    const spare = M.nodes.filter((x) => !x.start && r.open[x.i] && x.stat === 0 && x.nb.filter((v) => r.open[v]).length <= 1);
    ok(!spare.length, `B=${B}: no worthless end node in the plan`);
  }
}
// 9. what the planner shares with the page: skill points, and the sliced runner lands where one go does
{
  const ex = O.extraLevels([{ skills: [{ name: 'Snipe', level: 2 }] }, {}], [{ skills: [{ name: 'Snipe', level: 1 }, { name: 'Dash', level: 1 }] }]);
  ok(ex.Snipe === 3 && ex.Dash === 1, 'gear and Arcana lines add up per skill');
  const M = { lv0: { Snipe: 9, Dash: 12, Roll: 10 } };
  ok(O.skillPoints(M, ex, true) === true && M.lv0.Snipe === 13 && M.short.Snipe === 4 && M.lv00.Snipe === 9, 'a skill at 9 with 3 from lines is 4 points short');
  ok(M.lv0.Dash === 12 && M.lv0.Roll === 10 && !M.short.Dash && !M.short.Roll, 'a skill with its points is left alone');
  const N = { lv0: { Snipe: 9 } };
  ok(O.skillPoints(N, ex, false) === false && N.lv0.Snipe === 9 && N.short.Snipe === 4, 'off: counted, not moved');
  const B1 = board(['ea.ae', 'aaSaa', 'ea.ae', 'aa.aa']), B2 = board(['ea.ae', 'aaSaa', 'ea.ae', 'aa.aa']);
  const whole = O.best(K, B1, 9, { seed: O.SEED, rounds: O.ROUNDS.marchutan }), R = O.runner(K, B2, 9, 'marchutan');
  let turns = 0; while (!R.tick(2).done && turns++ < 1e5);
  ok(R.result().open.join() === whole.open.join(), 'the runner in slices lands on the same board as one go');
}
// 10. a locked skill (`count`): exactly that many of its nodes are open, and the rest of the plan is the best around them
{
  /* S start, a Attack Bonus, k a Snipe level (Legend, 3 crystals), K one that is open, . nothing */
  const sboard = (rows, level) => {
    const nodes = []; let id = 0;
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      if (ch === 'S') nodes.push({ id: ++id, r, c, g: 'None', t: 'Start', o: 0, e: [] });
      else if (ch === 'k' || ch === 'K') nodes.push({ id: ++id, r, c, g: 'Legend', t: 'SkillLevel', o: ch === 'K' ? 1 : 0, e: ['Snipe +1'] });
      else nodes.push({ id: ++id, r, c, g: 'Common', t: 'Stat', o: ch === 'A' ? 1 : 0, e: ['Attack Bonus +3'] });
    }));
    return K.boardModel([{ id: 31, name: 'Nezekan', nodes }], [{ name: 'Snipe', kind: 'active', level }], [31]);
  };
  const rows = ['kaa.aak', 'a.a.a.a', 'aaaSaaa', 'a.a.a.a', 'kaa.aak'];
  const pick = (arr, k) => (k === 0 ? [[]] : arr.length < k ? [] : pick(arr.slice(1), k - 1).map((x) => [arr[0]].concat(x)).concat(pick(arr.slice(1), k)));
  for (const B of [8, 14, 20]) for (let T = 0; T <= 4; T++) {
    const M = sboard(rows, 15), sk = M.nodes.filter((x) => x.skill).map((x) => x.i);
    const r = O.best(K, M, B, { count: { Snipe: T }, rounds: 600 }), got = sk.filter((i) => r.open[i]).length;
    // the same question asked the long way: every choice of T nodes pinned open, the others pinned closed
    let top = -1, reach = 0;
    for (const c of pick(sk, T)) { const x = O.best(K, sboard(rows, 15), B, { must: c, ban: sk.filter((i) => c.indexOf(i) < 0), rounds: 300 }); if (!x.missed.length) { top = Math.max(top, x.gain); reach = T; } }
    if (top < 0) { ok(got < T && r.locks[0].got === got, `B=${B} lock ${T}: out of reach is reported`); continue; }
    ok(got === T && r.locks[0].got === T && r.locks[0].want === T, `B=${B} lock ${T}: exactly ${T} open, got ${got}`);
    ok(joined(M, r.open) && r.spent <= B, `B=${B} lock ${T}: joined and inside the budget`);
    ok(Math.abs(r.gain - top) < 1e-6, `B=${B} lock ${T}: as good as the best choice of nodes, ${r.gain} against ${top}`);
    ok(r.open.join() === O.best(K, sboard(rows, 15), B, { count: { Snipe: T }, rounds: 600 }).open.join(), `B=${B} lock ${T}: the same answer twice`);
  }
  // three levels open: with a reset the lock closes two, without one they stay and the plan says so
  const open3 = ['Kaa.aaK', 'A.a.a.A', 'AAASAAA', 'A.a.a.a', 'Kaa.aak'];
  const M1 = sboard(open3, 15), free = O.best(K, M1, 20, { count: { Snipe: 1 }, rounds: 400 });
  ok(M1.nodes.filter((x) => x.skill && free.open[x.i]).length === 1 && free.drop.some((x) => x.skill), 'reset: an open skill node over the count is closed');
  const M2 = sboard(open3, 15), kept = O.best(K, M2, 20, { keep: true, count: { Snipe: 1 }, rounds: 400 });
  ok(M2.nodes.filter((x) => x.skill && kept.open[x.i]).length === 3 && kept.locks[0].held === 3 && kept.drop.length === 0, 'no reset: the three open levels stay, and no fourth is opened');
  const M3 = sboard(open3, 15), up = O.best(K, M3, 30, { keep: true, count: { Snipe: 4 }, rounds: 400 });
  ok(M3.nodes.filter((x) => x.skill && up.open[x.i]).length === 4, 'no reset, lock 4: the fourth is opened');
  // a pin and a lock: the pinned node is one of the counted ones; a skill that is not here is ignored
  const M4 = sboard(rows, 15), far = M4.nodes.find((x) => x.skill && x.r === 4 && x.c === 6).i;
  const pin = O.best(K, M4, 14, { must: [far], count: { Snipe: 1, Dash: 2 }, rounds: 400 });
  ok(pin.open[far] && M4.nodes.filter((x) => x.skill && pin.open[x.i]).length === 1 && pin.locks.length === 1, 'the pinned node fills the count');
  // no lock: the plan is what it was before locks existed
  const plain = O.best(K, sboard(rows, 15), 14, { rounds: 300 });
  ok(plain.locks.length === 0 && plain.open.join() === O.best(K, sboard(rows, 15), 14, { count: {}, rounds: 300 }).open.join(), 'no lock changes nothing');
  // the runner in slices, with a lock
  const whole = O.best(K, sboard(rows, 15), 14, { seed: O.SEED, count: { Snipe: 2 }, rounds: O.ROUNDS.marchutan }), R = O.runner(K, sboard(rows, 15), 14, 'marchutan', { count: { Snipe: 2 } });
  let turns = 0; while (!R.tick(2).done && turns++ < 1e5);
  ok(R.result().open.join() === whole.open.join(), 'the runner in slices lands on the same locked board as one go');
}
console.log(fails ? `${fails} of ${n} checks failed` : `aion2-planner/daevanion: ${n} checks passed`);
process.exit(fails ? 1 : 0);
