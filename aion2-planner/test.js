/* node test.js — checks the KPD model against published figures, NC's own lookup and its own books. */
const A2 = require('../aion2-damage-math/model.js');
const { PRESETS } = require('../aion2-damage-math/presets.js');
const K = require('./kpd.js');

let fails = 0;
function check(label, got, lo, hi, d = 0) {
  const ok = got >= lo && got <= hi;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(62)} ${Number(got).toFixed(d).padStart(13)}   want ${lo.toFixed(d)} to ${hi.toFixed(d)}`);
}
const near = (label, got, want, tol, d = 0) => check(label, got, want - tol, want + tol, d);

// ---------- 1. tries with pity, against MetaBot's Global table ----------
const ENH_TRIES = { 11: [1.487, 8], 12: [1.859, 11], 13: [2.439, 14], 14: [3.030, 16], 15: [3.424, 17] };
for (const n of Object.keys(ENH_TRIES)) {
  const t = K.tries(...K.enhOdds(Number(n)));
  near(`+${n} average tries`, t.mean, ENH_TRIES[n][0], 0.001, 3);
  near(`+${n} tries at most`, t.max, ENH_TRIES[n][1], 0);
}
const AMP_TRIES = [[1.467, 8], [1.881, 14], [2.677, 24], [3.428, 39], [4.357, 81]];
AMP_TRIES.forEach(([mean, max], i) => {
  const t = K.tries(...K.AMP_ODDS[i]);
  near(`Amplify ${i + 1} average tries`, t.mean, mean, 0.001, 3);
  near(`Amplify ${i + 1} tries at most`, t.max, max, 0);
});
check('+1 to +10 never fail', K.tries(...K.enhOdds(7)).mean, 1, 1);

// ---------- 2. whole-road totals, against the published ones ----------
function total(pc, amp) {
  let kinah = 0, stones = 0;
  for (const s of K.steps(pc)) if (s.amp === amp) { kinah += s.tries * s.kinah; stones += s.tries * s.stones; }
  return { kinah, stones };
}
const e86 = total(K.piece('weapon', { ilvl: 86, enh: 0 }), false);
near('item level 86, +0 to +15: Kinah (MetaBot 12,628,926)', e86.kinah, 12628926, 5);
near('item level 86, +0 to +15: Enhance Stones (MetaBot 160,752)', e86.stones, 160752, 1);
const a86 = total(K.piece('weapon', { ilvl: 86, enh: 15 }), true);
near('Amplify 1 to 5: Kinah (MetaBot 26.2M)', a86.kinah, 26200000, 100000);
near('Amplify 1 to 5: Amplify Stones (MetaBot 196)', a86.stones, 196, 1);
for (const il of K.ILVLS) check(`item level ${il} has a cost row for every Enhance level, rising to +15`, K.ENH_COST[il].slice(0, 15).every((r, i, a) => !i || (r[0] > a[i - 1][0] && r[1] > a[i - 1][1])) && K.ENH_COST[il].length === K.enhMax(il) ? 1 : 0, 1, 1);

// ---------- 3. stats per level, against NC's lookup (read 2026-12-14) ----------
const T = (fam, stat, il) => K.table(fam, stat, il);
near('weapon 70: Attack at +15', T('weapon', 'atk', 70).enh[14], 119, 0);
near('weapon 86: Attack at +15', T('weapon', 'atk', 86).enh[14], 146, 0);
near('weapon 86: Attack from Amplify 5', T('weapon', 'atk', 86).amp[4], 61, 0);
near('weapon 102: Attack at +15', T('weapon', 'atk', 102).enh[14], 174, 0);
near('weapon 102: Attack from Amplify 5', T('weapon', 'atk', 102).amp[4], 73, 0);
near('necklace 86: Attack at +15', T('jewel', 'atk', 86).enh[14], 72, 0);
near('necklace 102: Attack at +15', T('jewel', 'atk', 102).enh[14], 86, 0);
near('necklace 102: Attack from Amplify 5', T('jewel', 'atk', 102).amp[4], 36, 0);
near('armour 86: Defense at +15', T('armour', 'def', 86).enh[14], 375, 0);
near('armour 86: HP at +15', T('armour', 'hp', 86).enh[14], 304, 0);
check('read tables are not marked as estimates', T('weapon', 'atk', 86).est ? 1 : 0, 0, 0);
check('worked-out tables are marked as estimates', T('weapon', 'atk', 94).est && T('jewel', 'atk', 78).est ? 1 : 0, 1, 1);
check('weapon 94 sits between 86 and 102', T('weapon', 'atk', 94).enh[14], 147, 173);
check('jewel 70 sits below 86', T('jewel', 'atk', 70).enh[14], 40, 71);
near('Amplify stops at 3 below item level 78', K.ampCap(70), 3, 0);
near('Amplify goes to 5 from item level 78', K.ampCap(78), 5, 0);
near('a piece below +15 holds no Amplify', K.piece('weapon', { ilvl: 86, enh: 12, amp: 3 }).amp, 0, 0);

// ---------- 4. the road for one piece ----------
const inputs = Object.assign({}, PRESETS.paroxysmal.values, { critBuff: 300 });
const s = A2.toState(inputs), p = A2.toParams(inputs), prices = { enh: 30, amp: 113000 };
const tr = K.track(A2, s, p, K.piece('weapon', { ilvl: 86, enh: 10 }), prices);
near('weapon from +10 has ten steps left', tr.rows.length, 10, 0);
const lastRow = tr.rows[tr.rows.length - 1];
near('step costs add up to the running total', tr.rows.reduce((a, r) => a + r.cost, 0), lastRow.sumCost, 1);
near('step gains add up to the running total', tr.rows.reduce((a, r) => a + r.gain, 0) * 1e6, lastRow.sumGain * 1e6, 0.01, 3);
near('the whole road is one jump in the damage model', lastRow.sumGain * 1e6,
  A2.gain(s, p, [{ stat: 'atk', amount: 50 + 61 }, { stat: 'db', amount: 5 }]) * 1e6, 0.01, 3);
check('+11 costs the fee plus stones at their price', tr.rows[0].attempt, 310000 + 7850 * 30, 310000 + 7850 * 30);
check('bad luck never costs less than the average', tr.rows.every((r) => r.worstCost >= r.cost - 1e-6) ? 1 : 0, 1, 1);
check('free Enhance Stones leave only the fee', K.track(A2, s, p, K.piece('weapon', { ilvl: 86, enh: 10 }), { enh: 0, amp: 0 }).rows[0].attempt, 310000, 310000);
check('+5 Attack on the Limerent sheet, % (Aion 2 Maps shows 0.19)',
  A2.gain1(A2.toState(PRESETS.limerent.values), A2.toParams(PRESETS.limerent.values), 'atk', 5) * 100, 0.16, 0.21, 3);
check('a bracelet Amplify level adds no Damage Boost', K.steps(K.piece('bracelet1', { ilvl: 86, enh: 15 }))[0].d.db, 0, 0);
check('a weapon Amplify level adds 1% Damage Boost', K.steps(K.piece('weapon', { ilvl: 86, enh: 15 }))[0].d.db, 1, 1);
check('armour adds no damage', K.track(A2, s, p, K.piece('helm', { ilvl: 86, enh: 10 }), prices).rows.every((r) => r.gain === 0) ? 1 : 0, 1, 1);
check('armour still adds Combat Power', K.track(A2, s, p, K.piece('helm', { ilvl: 86, enh: 10 }), prices).rows.every((r) => r.cp > 0) ? 1 : 0, 1, 1);

// ---------- 5. stretches and the plan ----------
for (const metric of ['dmg', 'cp']) {
  const ss = K.stretches(tr, metric);
  check(`${metric}: stretch prices only rise`, ss.every((x, i) => !i || x.rate > ss[i - 1].rate) ? 1 : 0, 1, 1);
  near(`${metric}: stretches cover every step once`, ss.reduce((a, x) => a + x.rows.length, 0), tr.rows.length, 0);
  near(`${metric}: stretch costs add up`, ss.reduce((a, x) => a + x.cost, 0), lastRow.sumCost, 1);
}
// +13 to +15 are dearer for their damage than Amplify 1, so nobody should stop between +12 and Amplify 1
const ss = K.stretches(tr, 'dmg');
check('no stop between +12 and Amplify 1', ss.some((x) => x.to.level >= 13 && x.to.level <= 15) ? 1 : 0, 0, 0);
const tracks = ['weapon', 'guard', 'necklace', 'ring1', 'bracelet1'].map((k) => K.track(A2, s, p, K.piece(k, { ilvl: 86, enh: 10 }), prices));
let was = -1, wasGain = -1, mono = true;
for (const lam of [0, 1e6, 3e6, 5e6, 1e7, 3e7, 1e9]) {
  const pl = K.plan(tracks, lam, 'dmg');
  if (pl.cost < was || pl.gain < wasGain) mono = false;
  was = pl.cost; wasGain = pl.gain;
  for (const pk of pl.picks) if (pk.stop && pk.stop.rate > lam) mono = false;
  for (const pk of pl.picks) if (pk.next && pk.next.rate <= lam) mono = false;
}
check('a higher price never buys less, and nothing dearer than it', mono ? 1 : 0, 1, 1);
check('a price of nothing buys nothing', K.plan(tracks, 0, 'dmg').cost, 0, 0);
const full = K.plan(tracks, 1e12, 'dmg');
near('a price with no limit buys every level that adds damage', full.cost, tracks.reduce((a, t) => a + K.stretches(t, 'dmg').reduce((b, x) => b + x.cost, 0), 0), 1);
check('the ladder is sorted cheapest first', full.ladder.every((x, i, a) => !i || x.rate >= a[i - 1].rate) ? 1 : 0, 1, 1);

// ---------- 6. Sync ----------
for (const pool of Object.keys(K.POOLS)) {
  const o = K.syncOutcomes(A2, s, p, pool, { tier: 94, skill: 0 });
  near(`${pool}: Sync chances sum to 1`, o.reduce((a, x) => a + x.prob, 0), 1, 1e-9, 3);
}
const wo = K.syncOutcomes(A2, s, p, 'weapon', { tier: 94, skill: 0 });
near('weapon: one roll in five is a skill line', wo.find((x) => x.skill).prob, 0.2, 1e-9, 2);
near('weapon: Damage Boost lands 1.6% of the time', wo.find((x) => x.k === 'db').prob, 0.016, 1e-9, 3);
check('bracelet: Time and Space cannot be rolled, and all eight deity stats are listed at 12.5%', (() => { const o = K.syncOutcomes(A2, s, p, 'bracelet', {}); return !o.some((x) => x.k === 'time' || x.k === 'space') && o.filter((x) => x.k).length === 8 && !o.some((x) => x.rest) && o.every((x) => Math.abs(x.prob - 0.125) < 1e-9); })() ? 1 : 0, 1, 1);
for (const pool of Object.keys(K.POOLS)) near(`${pool}: the list is complete, weights sum to 100`, K.POOLS[pool].reduce((a, x) => a + x.w, 0), 100, 1e-9, 1);
check('no list holds a stat twice', Object.values(K.POOLS).every((l) => new Set(l.map((x) => x.k)).size === l.length) ? 1 : 0, 1, 1);
check('bracelet: no skill lines', K.syncOutcomes(A2, s, p, 'bracelet', {}).some((x) => x.skill) ? 1 : 0, 0, 0);
const rules = K.syncRules(wo, 1000000, 0);
check('a pickier bar takes more Syncs', rules.every((r, i, a) => !i || r.syncs <= a[i - 1].syncs) ? 1 : 0, 1, 1);
check('a pickier bar lands a better line on average', rules.every((r, i, a) => !i || r.eGain <= a[i - 1].eGain + 1e-12) ? 1 : 0, 1, 1);
near('Damage Boost only: 62.5 Syncs', rules[0].syncs, 62.5, 1e-6, 1);
const best = K.bestSync(rules, 5000000);
check('the bar picked at 5M per 1% pays for itself', best && best.net > 0 && best.rate < 5000000 ? 1 : 0, 1, 1);
check('no bar pays at 1 Kinah per 1%', K.bestSync(rules, 1) ? 1 : 0, 0, 0);
check('a held line worth more than any roll leaves no rule', K.syncRules(wo, 1000000, 1).length, 0, 0);
near('ten Binds to 100%: Kinah (MetaBot 2.13M)', K.BIND_STEPS.reduce((a, x) => a + x[0], 0), 2130000, 0);
near('ten Binds to 100%: Soul Codex (MetaBot 408)', K.BIND_STEPS.reduce((a, x) => a + x[1], 0), 408, 0);

// ---------- 7. the Sync plan for one piece ----------
const adv = (pool, lines, lam = 5000000) => K.syncAdvice(A2, s, p, pool, { tier: 86, skill: 0, cost: 1000000, lam, lines, held: 0 });
const dead = adv('weapon', [{ name: 'Damage Boost', value: 6 }, { name: 'HP', value: 200 }, { name: 'Combat Speed', value: 11 }]);
check('the line offered up is the one that adds no damage', dead.give.name === 'HP' && dead.give.gain === 0 ? 1 : 0, 1, 1);
check('a dead line on a weapon is a high-urgency Sync', dead.urgency === 'high' ? 1 : 0, 1, 1);
check('stats on the lines you keep leave the list', dead.outs.some((x) => x.k === 'db' || x.k === 'combatSpeed') ? 1 : 0, 0, 0);
near('and the rest still sum to 1', dead.outs.reduce((a, x) => a + x.prob, 0), 1, 1e-9, 3);
// Damage Boost (2), Combat Speed (4) and the HP line being rerolled (8) all leave: 0.8 x 4 / 86
check('which lifts the chance of each line left', dead.outs.find((x) => x.k === 'wdb').prob, 0.0371, 0.0373, 4);
check('a reroll cannot land the stat it replaces', dead.outs.some((x) => x.k === 'hp') ? 1 : 0, 0, 0);
const good = adv('weapon', [{ name: 'Damage Boost', value: 6.6 }, { name: 'Weapon Damage Boost', value: 8.7 }, { name: 'Combat Speed', value: 11.7 }]);
check('three top lines: the weakest is still named', good.give ? 1 : 0, 1, 1);
check('and rerolling it rates below a dead line', ['low', 'none', 'medium'].indexOf(good.urgency) >= 0 && (!good.pick || good.pick.rate > dead.pick.rate) ? 1 : 0, 1, 1);
check('only skill lines: nothing to reroll', adv('ring', []).urgency === 'none' && adv('ring', []).give === null ? 1 : 0, 1, 1);
check('a name the model does not know counts as no damage', adv('necklace', [{ name: 'Accuracy', value: 70 }, { name: 'Attack', value: 30 }]).give.name === 'Accuracy' ? 1 : 0, 1, 1);
check('a bar just above your price: low', adv('weapon', [{ name: 'HP', value: 200 }], 500000).urgency === 'low' ? 1 : 0, 1, 1);
check('a bar far above your price: none', adv('weapon', [{ name: 'HP', value: 200 }], 1).urgency === 'none' ? 1 : 0, 1, 1);
const byHand = K.syncAdvice(A2, s, p, 'weapon', { tier: 86, skill: 0, cost: 1000000, lam: 5000000, lines: null, held: 0 });
check('set by hand: no line named, the whole list in play', !byHand.known && byHand.give === null && byHand.outs.some((x) => x.k === 'db') ? 1 : 0, 1, 1);
check('line ranges: 62 under 70, 70 and 78 alike, 86 and 94 are the list itself, 102 above', K.tierOf(62) < K.tierOf(70) && K.tierOf(70) === K.tierOf(78) && K.tierOf(78) < 1 && K.tierOf(86) === 1 && K.tierOf(94) === 1 && K.tierOf(102) > 1 ? 1 : 0, 1, 1);
// read on worn pieces: an 86 guard holds Combat Speed 9.6%, 86 gloves 6.9%, a 102 bow 13% and a 70 bow's list tops at Weapon Damage Boost 8.35%
const topOf = (pool, tier, k) => K.syncOutcomes(A2, s, p, pool, { tier }).find((x) => x.k === k).hi;
near('an 86 guard rolls Combat Speed up to 9.57%', topOf('guard', 86, 'combatSpeed'), 9.57, 1e-9, 2);
near('86 gloves roll Combat Speed up to 6.86%', topOf('gloves', 86, 'combatSpeed'), 6.86, 1e-9, 2);
near('a 102 bow rolls Combat Speed up to 12.97%', topOf('weapon', 102, 'combatSpeed'), 12.97, 0.01, 2);
near('a 70 bow rolls Weapon Damage Boost up to 8.35%', topOf('weapon', 70, 'wdb'), 8.35, 0.01, 2);
{ const listed = new Set(); for (const l of Object.values(K.POOLS)) for (const x of l) listed.add(x.k);
  check('every line name maps to a stat on a list, or one priced in damage or Combat Power', Object.values(K.LINE_KEYS).every((k) => listed.has(k) || A2.STATS[K.dmgKey(k)] || K.CPL[k] > 0) ? 1 : 0, 1, 1);
  check('every listed line has a name the lookup can map back', [...listed].every((k) => Object.values(K.LINE_KEYS).indexOf(k) >= 0) ? 1 : 0, 1, 1); }
K.tune(183000);
const msAdv = K.syncAdvice(A2, s, p, 'earrings', { tier: 86, skill: 0, skillCp: 100, cost: 1000000, lam: 3000, metric: 'cp', lines: [{ name: 'Move Speed', value: 5.9 }, { name: 'HP', value: 205 }, { name: 'Block', value: 33 }] });
near('a held Move Speed 5.9% is worth about 1,770 Combat Power', msAdv.mine[0].gain * K.CP_UNIT, 1770, 120, 0);
check('Move Speed is never the line to give up next to HP and Block', msAdv.give && msAdv.give.name !== 'Move Speed' ? 1 : 0, 1, 1);
check('a held HP line is worth a little, not nothing', msAdv.mine[1].gain > 0 && msAdv.mine[1].gain < msAdv.mine[0].gain / 10 ? 1 : 0, 1, 1);
check('earrings can roll Move Speed', K.syncOutcomes(A2, s, p, 'earrings', { tier: 86 }).some((x) => x.k === 'moveSpeed' && x.cp > 1500) ? 1 : 0, 1, 1);
check('on damage Move Speed is worth nothing', K.syncOutcomes(A2, s, p, 'earrings', { tier: 86 }).find((x) => x.k === 'moveSpeed').gain, 0, 0);

// ---------- 9. Combat Power: weights, Sync, and the cheapest road ----------
/* Combat Power weights: straight lines through 30 characters read in the Build Analyzer on 2026-12-15, so any one
   character sits within the fit's spread (about 15%; wider under 50k), and the flat stats and the sums are exact. */
K.tune(0);
near('with no Combat Power typed, the weights are a 172k character\'s', K.CPW.atk, 8.1 + 0.074 * 172, 1e-9, 2);
const within = (label, got, read, tol) => near(label + ' (Build Analyzer ' + read + ')', got / read, 1, tol, 2);
K.tune(244877); // a Cleric, every Sync line read
within('245k: a point of Attack', K.CPL.atk, 26.6, 0.1); within('245k: 1% Damage Boost', K.CPL.db, 250, 0.1);
within('245k: 1% Combat Speed', K.CPL.combatSpeed, 378, 0.1); within('245k: a point of Might', K.CPL.might, 71.1, 0.1);
within('245k: a point of Wisdom', K.CPL.wisdom, 53, 0.1); within('245k: a point of Destruction', K.CPL.destruction, 72.8, 0.1);
within('245k: a point of Justice', K.CPL.justice, 22, 0.15); within('245k: a point of Death', K.CPL.death, 7.6, 0.25);
within('245k: a point of Precision', K.CPL.precision, 9.87, 0.15); within('245k: a point of Defense', K.CPL.def, 1.1, 0.15);
within('245k: 1% Damage Tolerance', K.CPL.tol, 173, 0.1); within('245k: a point of HP', K.CPL.hp, 0.217, 0.1);
within('245k: an armour Amplify level (0.5% Damage Tolerance, 0.5% HP increase)', K.CPW.armourAmp, (348 + 64) / 4, 0.1);
K.tune(169094); // a Ranger
within('169k: a point of Attack', K.CPL.atk, 18, 0.16); within('169k: 1% Damage Boost', K.CPL.db, 175, 0.1);
within('169k: a point of Might', K.CPL.might, 41.6, 0.16); within('169k: 1% Double Chance', K.CPL.dbl, 279, 0.1);
within('169k: 1% Perfect', K.CPL.perfect, 56.2, 0.1); within('169k: 1% Multi-hit', K.CPL.multiHit, 71.8, 0.1);
within('169k: 1% Weapon Damage Boost', K.CPL.wdb, 168, 0.1); within('169k: 1% Critical Damage Boost', K.CPL.critDmg, 86.9, 0.1);
K.tune(69471); // a Ranger
within('69k: a point of Attack', K.CPL.atk, 13.2, 0.1); within('69k: 1% Damage Boost', K.CPL.db, 84, 0.1);
within('69k: a point of Might', K.CPL.might, 16.5, 0.1); within('69k: a point of Defense', K.CPL.def, 0.471, 0.15);
K.tune(276000); // the Ranger read first
within('276k: a point of Attack', K.CPL.atk, 30.4, 0.12); within('276k: 1% Damage Boost', K.CPL.db, 319, 0.12);
within('276k: a point of Might', K.CPL.might, 90, 0.12); within('276k: a point of Wisdom', K.CPL.wisdom, 64, 0.12);
K.tune(43000);
within('43k: a point of Attack', K.CPL.atk, 13.2, 0.2); within('43k: 1% Damage Boost', K.CPL.db, 48, 0.2);
for (const cp of [50000, 150000, 300000]) {
  K.tune(cp);
  near('flat at ' + cp + ': Cooldown Reduction, Penetration, Illusion', K.CPL.cdr + K.CPL.pen + K.CPL.illusion, 300 + 2 + 31.5, 1e-9, 1);
  near('at ' + cp + ': Might is a tenth of 1% Attack increase', K.CPL.might, K.CPL.atkInc / 10, 1e-9, 2);
  near('at ' + cp + ': Perfect is a fifth of Combat Speed', K.CPL.perfect, K.CPL.combatSpeed / 5, 1e-9, 2);
}
check('only Time and Space are still guesses', Object.keys(K.CPL_GUESS).sort().join() === 'space,time' ? 1 : 0, 1, 1);
K.tune(181000);
const wc = K.metricOuts(K.syncOutcomes(A2, s, p, 'weapon', { tier: 94 }), 'cp');
near('cp: Sync chances still sum to 1', wc.reduce((a, x) => a + x.prob, 0), 1, 1e-9, 3);
check('cp: outcomes are sorted by Combat Power', wc.every((x, i, a) => !i || x.gain <= a[i - 1].gain) ? 1 : 0, 1, 1);
near('cp: an Attack line reads its Combat Power', wc.find((x) => x.k === 'atk').gain * K.CP_UNIT, 48 * K.CPW.atk, 1e-6, 1);
check('cp: read weights are not marked as guesses', !wc.find((x) => x.k === 'might').est && !wc.find((x) => x.k === 'db').est && !wc.find((x) => x.k === 'wdb').est ? 1 : 0, 1, 1);

/* ---------- Runes, Amulet, Belt ---------- */
K.tune(114336); // the Ranger the Build Analyzer priced these on
const rune = K.extraTrack({ pos: 23, id: 310900001, name: 'Clash Rune', level: 1, cap: 10 });
check('a +1 Clash Rune has nine steps left', rune.steps.length, 9, 9);
near('its next step is near the +54 the Build Analyzer shows', rune.steps[0].cp, 54, 8, 1);
near('and +10 is near its +3,056', rune.left, 3056, 250, 0);
near('the whole climb from +1 is about 1 in 127,500', 1 / rune.steps[8].chain, 127538, 5, 0);
check('a Rune breaks on a fail', rune.breaks ? 1 : 0, 1, 1);
const amu = K.extraTrack({ pos: 22, id: 311030001, level: 0, cap: 10 });
near('an Amulet step is near +60', amu.steps[0].cp, 60, 6, 1);
check('and always lands', amu.steps.every((x) => x.p === 1) ? 1 : 0, 1, 1);
near('a Belt to +10 is near +236', K.extraTrack({ pos: 17, id: 215230001, level: 0, cap: 10 }).left, 236, 40, 0);
const odd = K.extraTrack({ pos: 22, id: 1, level: 2, cap: 10, main: [{ id: 'DefensePierce', extra: 60 }], top: [{ id: 'DefensePierce', extra: 300 }] });
near('an item not in the tables runs a straight line to its top level', odd.steps[7].cum / odd.steps[0].cp, 8, 1e-9, 1);
check('and is marked an estimate', odd.est ? 1 : 0, 1, 1);
const sd = K.stoneDist('superior', 4);
near('stone chances sum to 1', sd.reduce((t, x) => t + x[1], 0), 1, 1e-9, 3);
const held = K.stoneSetCp([{ id: 'ArmorDefense', value: '+10' }, { id: 'HPMax', value: '+30' }, { id: 'ArmorDefense', value: '+10' }, { id: 'WeaponFixingDamage', value: '+3' }]);
near('a set of Defense 10, HP 30, Defense 10, Attack 3 is near the +66 the Build Analyzer shows', held, 66, 8, 0);
const sr = K.stoneRules({ kind: 'superior', slots: 4, held: 66, cost: 692000 });
near('a Superior engraving beats it about 80 times in 100', sr.beats, 0.8, 0.05, 2);
check('bars rise and get rarer', sr.rules.every((r, i, a) => !i || (r.bar > a[i - 1].bar && r.p < a[i - 1].p)) ? 1 : 0, 1, 1);
near('a bar costs one engraving over its chance', sr.rules[3].kinah, 692000 / sr.rules[3].p, 1e-6, 0);
check('an Intermediate engraving is worth less on average', K.stoneRules({ kind: 'intermediate', slots: 4, held: 66, cost: 1 }).mean < sr.mean ? 1 : 0, 1, 1);
const si = K.stoneRules({ kind: 'intermediate', slots: 4, held: 66, cost: 40000 });
check('the best Intermediate line is Attack +8, short of Superior Attack +10', Math.max(...K.stoneDist('intermediate', 1).map((x) => x[0])) < Math.max(...K.stoneDist('superior', 1).map((x) => x[0])) ? 1 : 0, 1, 1);
check('no stone call asks for more than STONE_MAX_TRIES engravings', si.rules.concat(sr.rules).every((r) => r.tries <= K.STONE_MAX_TRIES) ? 1 : 0, 1, 1);
check('Superior reaches a higher set than Intermediate', sr.rules[sr.rules.length - 1].gain > si.rules[si.rules.length - 1].gain ? 1 : 0, 1, 1);
check('Intermediate is the cheaper stone for a modest set', si.rules[3].kinah / si.rules[3].gain < sr.rules[0].kinah / sr.rules[0].gain ? 1 : 0, 1, 1);
const dmgVal = (k, v) => (k === 'atk' ? 30 * v : k === 'db' ? 700 * v : 0);
check('on a damage scale the defensive lines are worth nothing', K.stoneDist('intermediate', 1, dmgVal)[0][0], 0, 0);
check('on a damage scale a Superior line can be a 1% Damage Boost', Math.max(...K.stoneDist('superior', 1, dmgVal).map((x) => x[0])), 700, 700);
check('a held set is valued on the scale passed in', K.stoneSetCp([{ id: 'WeaponFixingDamage', value: '+8' }, { name: 'Damage Boost', value: '+10' }], dmgVal), 310, 310);
check('Attack +10 is a strong stone and MP is a weak one', K.stoneMark({ id: 'WeaponFixingDamage', value: '+10' }).mark === 'strong' && K.stoneMark({ id: 'MPMax', value: '+15' }).mark === 'weak' ? 1 : 0, 1, 1);
check('a 10% bar is cleared by 9 players in 10 within 22 engravings', K.triesBy(0.1, 0.9), 22, 22);
const COLL = require('./collect.js');
K.tune(114336);
check('26 pairs of wings and 307 titles are on file', COLL.WINGS.length * 1000 + COLL.TITLES.length, 26307, 26307);
near('the wings not owned by the test Ranger add about the 5,568 the Build Analyzer shows', COLL.WINGS.filter((w) => w[0] !== 'Dark Veil Wings').reduce((a, w) => a + w[1].reduce((t, e) => t + K.effectCp(e).cp, 0), 0), 5568, 500, 0);
check('every title has an id, a slot and an effect', COLL.TITLES.every((t) => t[0] > 0 && /^(Offensive|Defensive|Other)$/.test(t[2]) && /\+/.test(t[3])) ? 1 : 0, 1, 1);
K.tune(0);
check('accessories take Soulstones', K.stoneType('ring1') === 'soul' && K.stoneType('weapon') === 'mana' ? 1 : 0, 1, 1);
check('a slot that is not one of the four gives nothing', K.extraTrack({ pos: 5 }) === null ? 1 : 0, 1, 1);
K.tune(0);
const advCp = K.syncAdvice(A2, s, p, 'weapon', { tier: 86, cost: 1000000, lam: 1000000, metric: 'cp', lines: [{ name: 'Damage Boost', value: 6 }, { name: 'HP', value: 200 }, { name: 'Might', value: 20 }] });
check('cp: the line offered up is the one worth no Combat Power', advCp.give.name === 'HP' ? 1 : 0, 1, 1);
const advNext = K.syncAdvice(A2, s, p, 'weapon', { tier: 86, cost: 1000000, lam: 1000000, metric: 'cp', rank: 1, lines: [{ name: 'Damage Boost', value: 6 }, { name: 'HP', value: 200 }, { name: 'Might', value: 20 }] });
check('cp: rank 1 names the next weakest line', advNext.give.name !== 'HP' && advNext.give.gain >= advCp.give.gain && advNext.give.gain <= Math.max(...['Damage Boost', 'Might'].map((n) => K.syncAdvice(A2, s, p, 'weapon', { tier: 86, cost: 1e6, lam: 1e6, metric: 'cp', rank: 2, lines: [{ name: 'Damage Boost', value: 6 }, { name: 'HP', value: 200 }, { name: 'Might', value: 20 }] }).give.gain)) ? 1 : 0, 1, 1);
check('cp: a Damage Boost line beats a Precision line on a weapon', wc.find((x) => x.k === 'db').gain > 2 * wc.find((x) => x.k === 'precision').gain ? 1 : 0, 1, 1);
const fl = K.freshLine(wc, 1000000);
check('a fresh line kept as it lands costs nothing', fl[0].kinah, 0, 0);
check('a pickier bar on a fresh line costs more and lands more', fl.every((r, i, a) => !i || (r.kinah >= a[i - 1].kinah && r.eGain >= a[i - 1].eGain - 1e-12)) ? 1 : 0, 1, 1);

const groups = tracks.map((t) => ({ options: t.rows.map((r) => ({ cost: r.sumCost, cp: r.sumCp })) }));
const sol = K.cheapest(groups, 1e9, 10);
near('the solver can reach every level of every piece', sol.reach, tracks.reduce((a, t) => a + t.rows[t.rows.length - 1].sumCp, 0), 1e-6);
let prevCost = 0, solOk = true;
for (const need of [100, 500, 1000, 2000, 4000, 6000]) {
  const r = sol.at(need);
  if (!r.ok || r.cp < need || r.cost < prevCost - 1e-6) solOk = false;
  if (Math.abs(r.picks.reduce((a, x) => a + x.option.cost, 0) - r.cost) > 1) solOk = false;
  // never dearer than buying the ladder cheapest-first until the target is passed
  let gc = 0, gcp = 0; for (const x of K.plan(tracks, 1e12, 'cp').ladder) { if (gcp >= need) break; gc += x.cost; gcp += x.gain * 100; }
  if (r.cost > gc + 1) solOk = false;
  prevCost = r.cost;
}
check('targets: reached, books add up, a higher target never costs less, never dearer than the ladder', solOk ? 1 : 0, 1, 1);
check('a target past everything charted is out of reach', sol.at(sol.reach + 100).ok ? 1 : 0, 0, 0);
check('one option per group', sol.at(3000).picks.every((x, i, a) => a.findIndex((y) => y.group === x.group) === i) ? 1 : 0, 1, 1);

// ---------- 10. gear swaps and the crafted ladder ----------
K.tune(0);
const worn = K.piece('weapon', { ilvl: 86, enh: 15, amp: 2 });
const same = K.swap(A2, s, p, worn, 86, prices, 0);
near('the same item level at the same level changes nothing: Combat Power', same.rows.find((r) => r.level === 17).cp, 0, 1e-9, 2);
near('and nothing in damage', same.rows.find((r) => r.level === 17).gain * 1e6, 0, 1e-6, 3);
near('and costs the whole road from +0 again', same.rows.find((r) => r.level === 17).cost, K.track(A2, s, p, K.piece('weapon', { ilvl: 86, enh: 0 }), prices).rows[16].sumCost, 1);
const up = K.swap(A2, s, p, worn, 102, prices, 0);
near('86 to 102 at +0 gives up the worn levels: Attack', up.rows[0].d.atk, 472.5 - 398 - (146 + 24), 1e-9, 1);
near('86 to 102 at the same level: Attack', up.rows.find((r) => r.level === 17).d.atk, 472.5 - 398 + (174 + 28) - (146 + 24), 1e-9, 1);
near('a kept level costs nothing on arrival', K.swap(A2, s, p, worn, 102, prices, 17).rows[0].cost, 0, 0);
near('necklace 86 base Attack (MetaBot 133)', K.baseOf('necklace', 86).atk, 133, 0);
check('bracelets have no crafted line', K.CRAFT.bracelet === undefined ? 1 : 0, 1, 1);
near('a bracelet at 51 sits on the earrings line (Ascension Bracelet, Attack 65)', K.baseAt('bracelet', 51).atk, 65, 2, 1);
check('base stats below 62 are marked as estimates', K.baseAt('ring', 54).est && !K.baseAt('ring', 86).est ? 1 : 0, 1, 1);
const low = K.swap(A2, s, p, { slot: 'weapon', ilvl: 70, enh: 15, amp: 3 }, 86, prices, 0);
near('weapon 70 Amplify 3 to 86 at the same level: Attack', low.rows.find((r) => r.level === 18).d.atk, 398 - 323 + (146 + 36) - (119 + 30), 1e-9, 1);
near('and 0 Damage Boost either way', low.rows.find((r) => r.level === 18).d.db, 0, 1e-9, 1);
check('a 51 bracelet to 86 adds Combat Power and is marked an estimate', (() => { const x = K.swap(A2, s, p, { slot: 'bracelet1', ilvl: 51, enh: 11, amp: 0 }, 86, prices, 0); return x.est && x.rows.find((r) => r.level === 11).cp > 0; })() ? 1 : 0, 1, 1);
const road = K.craftRoad('weapon', 'longsword', -1, 5);
near('the road to Splendent Wise is its base craft and the upgrade, nothing lower', road.steps.length, 2, 0);
near('True Dragon Lord Longsword bill at listed prices', K.craftRoad('weapon', 'longsword', -1, 0).cost, 18000000 + 4 * 264997 + 22 * 45000 + 10 * 2850000 + 9 * 800000 + 5 * 777777, 1);
near('a Splendent rung right after its base craft is paid three times in four', road.steps[1].expected, 0.75 * road.steps[1].cost, 1e-6);
near('an upgrade from a held base rung is paid in full', K.craftRoad('weapon', 'longsword', 2, 3).cost, K.rungBill('weapon', 'longsword', 3).reduce((a, x) => a + x.cost, 0), 1e-6);
near('a crafted 86 piece pays only the Wise craft to reach 94', K.craftRoad('weapon', 'longsword', 3, 4).steps.length, 1, 0);
{ // a crafted piece continues by Transfer craft: no Transfer, on any rung; a dropped piece is Transferred
  const kept = K.craftRoad('weapon', 'longsword', 3, 5), drop = K.craftRoad('weapon', 'longsword', -1, 5), up = K.craftRoad('weapon', 'longsword', 4, 5);
  near('a crafted piece continues by Transfer craft with no Transfer', (kept.keep && kept.via === null && up.keep && up.via === null && up.steps.length === 1) ? 1 : 0, 1, 0);
  near('a dropped piece is Transferred onto the crafted rung', (!drop.keep && drop.via === 5) ? 1 : 0, 1, 0);
  const h = K.craftRoad('weapon', 'longsword', 1, 6), hd = K.craftRoad('weapon', 'longsword', -1, 6);
  near('a crafted piece below Wise Transfer crafts through Wise to Noble', (h.keep && h.via === null && h.steps.map((x) => x.rung).join() === '4,6') ? 1 : 0, 1, 0);
  near('a dropped piece lands on Wise before the Noble craft', (hd.via === 4) ? 1 : 0, 1, 0);
}

// ---------- Gear Transfer and the gold piece ----------
near('a Transfer onto item level 102 takes 2 stones (MetaBot, tier 3)', K.transferStones(102), 2, 0);
near('and 1 onto item level 70', K.transferStones(70), 1, 0);
{
  const g36 = K.enhanceBill(36, 0, 15, { enh: 0 });
  near('item level 36, +0 to +15: Kinah (MetaBot 5,314,832)', g36.kinah, 5314832, 60);
  near('item level 36, +0 to +15: Enhance Stones (MetaBot 67,328)', g36.stones, 67328, 2);
  K.tune(200000);
  const outs = K.metricOuts(K.syncOutcomes(A2, s, p, 'guard', { tier: 102 }), 'cp'), rules = K.pieceRules(outs, 4);
  const cs = rules.find((r) => r.need === 1 && r.accept.length === 1), one = outs.find((x) => x.k === 'combatSpeed');
  near('the first rule takes any piece', rules[0].p, 1, 1e-12, 3);
  near('a piece of four lines is worth about four average lines', rules[0].eGain, 4 * outs.reduce((a, x) => a + x.prob * x.gain, 0), 0.05 * rules[0].eGain, 4);
  check('one guard in eight holds Combat Speed', cs.p, 1 - Math.pow(1 - one.prob, 4), 1 - Math.pow(1 - 1.3 * one.prob, 4), 3);
  check('a piece that passes holds its bar line and more', cs.eGain > one.gain && cs.eGain < one.gain + rules[0].eGain ? 1 : 0, 1, 1);
  check('two good lines are rarer than one', rules.filter((r) => r.need === 2).every((r) => r.p < rules.find((q) => q.need === 1 && q.threshold === r.threshold).p) ? 1 : 0, 1, 1);
  check('rules run to four good lines', rules.some((r) => r.need === 3) && rules.every((r) => r.need <= 4) ? 1 : 0, 1, 1);
  const left = K.leftoverSync(outs, cs, 4, 1000000);
  near('a piece settled on one line leaves three to Sync', left.length, 3, 0);
  check('no leftover line is priced on the stat the piece was bought for', left.every((rs) => rs.every((r) => r.accept.every((x) => x.k !== 'combatSpeed'))) ? 1 : 0, 1, 1);
  check('each later leftover line has a weaker best bar', left[1][0].threshold < left[0][0].threshold ? 1 : 0, 1, 1);
  const pc = K.piece('guard', { ilvl: 102, enh: 10 }), prices = { enh: 30, amp: 110000 };
  const g = K.goldPlan({ pc, outs, held: rules[0].eGain, lines: 4, price: 1200000, stone: 500000, prices });
  const o = g.options.find((x) => x.level === 15 && x.rule.need === 0), a = g.options.find((x) => x.level === 17 && x.rule.need === 0);
  near('gold piece to +15: one piece, the 36 bill, two stones', o.cost, 1200000 + K.enhanceBill(36, 0, 15, prices).cost + 2 * 500000, 1e-6);
  near('an average piece for average lines adds only the levels', o.cp, K.steps(pc).filter((x) => x.level <= 15).reduce((x, y) => x + y.cp, 0), 1e-6, 1);
  check('Enhance on 36 costs about a third of the same on 102', o.hone / o.same, 0.33, 0.37, 3);
  near('Amplify is bought on the worn piece at the usual cost', a.amp, K.steps(pc).filter((x) => x.amp && x.level <= 17).reduce((x, y) => x + y.tries * K.attemptCost(y, prices), 0), 1e-6);
  check('a fifth line arrives at random on a crafted piece', K.goldPlan({ pc, outs, held: 0, lines: 5, price: 1, stone: 0, prices }).options[0].lineCp > K.goldPlan({ pc, outs, held: 0, lines: 4, price: 1, stone: 0, prices }).options[0].lineCp ? 1 : 0, 1, 1);
  K.tune(0);
}
check('a bow takes scales and logs', K.rungBill('weapon', 'bow', 0).some((x) => x.key === 'scale0') && K.rungBill('weapon', 'bow', 0).some((x) => x.key === 'log') ? 1 : 0, 1, 1);
near('a typed price replaces the listed one', K.rungBill('ring', '', 1, { mind: 1 }).find((x) => x.key === 'mind').cost, 2, 0);
check('every slot with a recipe has base stats and a base piece', Object.keys(K.CRAFT).every((k) => K.BASE[k] && (k === 'weapon' || K.MATS['base_' + k])) ? 1 : 0, 1, 1);

// ---------- Stigma, skill levels and Daevanion ----------
// the Build Analyzer's own steps on one Cleric (read 2026-12-15)
near('an Active from 13 to 20', K.skillCp('active', 20) - K.skillCp('active', 13), 2700, 0);
near('an Active from 7 to 13', K.skillCp('active', 13) - K.skillCp('active', 7), 1000, 0);
near('an Active from 20 to 25', K.skillCp('active', 25) - K.skillCp('active', 20), 1000, 0);
near('a Passive from 15 to 23', K.skillCp('passive', 23) - K.skillCp('passive', 15), 1900, 0);
near('a Passive from 3 to 15', K.skillCp('passive', 15) - K.skillCp('passive', 3), 1300, 0);
near('a Stigma from 15 to 20', K.skillCp('stigma', 20) - K.skillCp('stigma', 15), 6000, 0);
near('a Stigma from 9 to 15', K.skillCp('stigma', 15) - K.skillCp('stigma', 9), 4700, 0);
near('Stigma points for one to 20', K.stigmaCost(0, 20), 75, 0);
{
  const sk = [20, 20, 20, 16, 15].map((level, i) => ({ name: 'S' + i, kind: 'stigma', level }));
  const sp = K.stigmaPlan(sk, 350);
  near('Stigma points spent', sp.spent, 303, 0);
  near('all five to 20: points', sp.full.pts, 72, 0);
  near('all five to 20: Combat Power', sp.full.gain, 11200, 0);
  near('350 points buy', sp.best.gain, 6000, 0);
  check('and stay inside the budget', sp.best.pts, 0, 47);
  near('an empty slot counts as a Stigma at 0', K.stigmaPlan(sk.slice(0, 4), 0).full.pts, 32 + 75, 0);
}
{
  // a board in one line: start, MP, Attack, Critical Hit Resist, Attack. One MP node is open; the Attack next to the
  // start is not.  [Atk] [start] [MP open] [CHR] [Atk]
  K.tune(0);
  const nd = (c, e, o) => ({ id: c, r: 1, c, g: 'Common', t: 'Stat', o, e: [e] });
  const boards = [{ id: 71, name: 'Nezekan', nodes: [nd(1, 'Attack Bonus +3', 0), { id: 2, r: 1, c: 2, g: 'None', t: 'Start', o: 0, e: [] }, nd(3, 'MP +50', 1), nd(4, 'Critical Hit Resist +5', 0), nd(5, 'Attack Bonus +3', 0)] }];
  const p = K.boardPlan(boards, [], 'stat', 1);
  near('board: crystals spent', p.spent, 1, 0);
  near('board: crystals to fill', p.total, 4, 0);
  near('board: one crystal moved to Attack', p.same.gain, K.effectCp('Attack Bonus +3').cp - K.effectCp('MP +50').cp, 0.01, 2);
  near('board: it closes the MP node', p.same.drop.length, 1, 0);
  near('board: the best single buy is the Attack by the start', p.buys[0].cost, 1, 0);
  near('board: every node', p.full.gain, 2 * K.effectCp('Attack Bonus +3').cp + K.effectCp('Critical Hit Resist +5').cp, 0.01, 2);
  // a skill node is worth the level it adds
  const sb = [{ id: 71, name: 'Nezekan', nodes: [{ id: 1, r: 1, c: 1, g: 'None', t: 'Start', o: 0, e: [] }, { id: 2, r: 1, c: 2, g: 'Legend', t: 'SkillLevel', o: 0, e: ['Bolt +1'] }] }];
  near('board: a node that takes an Active to 20', K.boardPlan(sb, [{ name: 'Bolt', kind: 'active', level: 19 }], 'stat', 3).full.gain, 1000, 0);
  near('board: PvP stats add nothing', K.effectCp('PvP Attack +3').cp, 0, 0);
  // board ids differ by class: the same line under a Ranger's id is still a stat board, and Marchutan is its own pool
  const rb = [{ id: 31, name: 'Nezekan', nodes: boards[0].nodes }, { id: 37, name: 'Marchutan', nodes: [{ id: 1, r: 1, c: 1, g: 'None', t: 'Start', o: 0, e: [] }, { id: 2, r: 1, c: 2, g: 'Unique', t: 'Stat', o: 0, e: ['Weapon Damage Boost +1.5%'] }, { id: 3, r: 1, c: 3, g: 'Legend', t: 'Stat', o: 0, e: ['Endurance +1%'] }] }];
  near('board: a Ranger\'s Nezekan is a stat board', K.boardPlan(rb, [], 'stat', 1).total, 4, 0);
  const mp = K.boardPlan(rb, [], 'marchutan', 4);
  near('board: Marchutan is its own pool', mp.total, 7, 0);
  near('board: 4 Marchutan crystals buy the Weapon Damage Boost', mp.best.gain, K.effectCp('Weapon Damage Boost +1.5%').cp, 0.01, 2);
  check('board: Weapon Damage Tolerance is read, not a guess', K.effectCp('Weapon Damage Tolerance +1.5%').guess ? 1 : 0, 0, 0);
}

// a piece holds each stat once: the second reroll cannot be priced on the stat the first is after
{
  K.tune(200000);
  const o = { tier: 86, cost: 1e6, lam: 1e6, metric: 'cp', lines: [{ name: 'HP', value: 200 }, { name: 'MP', value: 100 }, { name: 'Might', value: 20 }] };
  const a0 = K.syncAdvice(A2, s, p, 'weapon', o), top = K.chased(a0.pick);
  const a1 = K.syncAdvice(A2, s, p, 'weapon', Object.assign({ rank: 1, taken: [top] }, o)), free = K.syncAdvice(A2, s, p, 'weapon', Object.assign({ rank: 1 }, o));
  check('once: the first reroll chases a stat', top ? 1 : 0, 1, 1);
  check('once: the second line cannot land it', a1.outs.some((x) => x.k === top) ? 1 : 0, 0, 0);
  check('once: so the second reroll adds less', a1.pick.eGain < free.pick.eGain ? 1 : 0, 1, 1);
  near('once: its odds still add to one', a1.outs.reduce((a, x) => a + x.prob, 0), 1, 1e-9, 12);
  K.tune(0);
}

// ---------- 8. the baked prices ----------
const market = require('./prices.json');
const amps = Object.values(market.servers).map((x) => x.amp).filter((x) => x > 0);
check('prices.json holds most servers', amps.length, 50, 200);
check('every Amplify Stone price is a sane number', amps.every((x) => x > 1000 && x < 1e8) ? 1 : 0, 1, 1);

// ---------- 9. the compare page's model ----------
{
  const C = require('./compare/model.js');
  const pc = (o) => Object.assign({ pos: 1, name: 'Bow', ilvl: 102, enh: 15, amp: 0, main: [{ name: 'Attack', value: '512', extra: '174' }], lines: [], stones: [], skills: [] }, o);
  const who = (cp, gear, extra) => Object.assign({ character: { name: 'x', cp }, gear, skills: [], boards: [], arcana: [], titles: {} }, extra);
  const a = who(200000, [pc({ amp: 5, main: [{ name: 'Attack', value: '512', extra: '174' }, { name: 'Damage Boost', value: '0%', extra: '5%', amp: true }], lines: [{ name: 'Combat Speed', value: '13%' }, { name: 'Might', value: '32', added: 1 }],
    stones: [{ name: 'Damage Boost', value: '+100' }] })], { skills: [{ name: 'S', kind: 'stigma', level: 20 }, { name: 'A', kind: 'active', level: 12 }] });
  const b = who(190000, [pc({})]);
  const r = C.compare(K, a, b), row = (k) => r.rows.find((x) => x.key === k);
  near('compare: the gap is the lookup\'s own', r.gap, 10000, 0);
  near('compare: the same piece is worth the same on both sides', row('ilvl').d + row('enh').d, 0, 1e-9);
  near('compare: Amplify is 5% Damage Boost', row('amp').d, 5 * K.CPL.db, 1e-6);
  near('compare: a Sync line', row('sync').d, 13 * K.CPL.combatSpeed, 1e-6);
  near('compare: a fused line sits in its own row', row('fuse').d, 32 * K.CPL.might, 1e-6);
  near('compare: a +100 Boost stone is 1%', row('stones').d, K.CPL.db, 1e-6);
  near('compare: Stigma and skill levels', row('stigma').d + row('active').d, K.skillCp('stigma', 20) + K.skillCp('active', 12), 1e-6);
  {
    // a skill's level split by where it comes from: 12 levels, 2 from a Soul Binding line, 3 from Arcana, 1 board node
    const g = pc({ skills: [{ name: 'A', level: 2 }] });
    const c = who(200000, [g], { skills: [{ name: 'A', kind: 'active', level: 12 }], arcana: [{ pos: 41, name: 'Card', skills: [{ name: 'A', level: 3 }] }],
      boards: [{ id: 31, name: 'Nezekan', open: 1, total: 1, nodes: [{ id: 1, r: 1, c: 1, g: 'Legend', t: 'SkillLevel', o: 1, e: ['A +1'] }] }] });
    const r2 = C.compare(K, c, b), row2 = (k) => r2.rows.find((x) => x.key === k), all = K.skillCp('active', 12);
    near('compare: a skill line on gear takes its share of the skill', row2('sbActive').d, all * 2 / 12, 1e-6);
    near('compare: the four shares add up to the skill', row2('sbActive').d + row2('arActive').d + row2('dvActive').d + row2('active').d, all, 1e-6);
    const bind = r2.cats.find((x) => x.key === 'bind');
    near('compare: a category is the sum of its rows', bind.d, bind.rows.reduce((t, x) => t + x.d, 0), 1e-9);
    check('compare: every row sits in one category', r2.cats.reduce((t, x) => t + x.rows.length, 0), r2.rows.length, r2.rows.length);
  }
  near('compare: what is counted and what is not add up to the gap', r.seen.d + r.rest, r.gap, 1e-6);
  { // pets and the Pantheon, read off the stat totals
    const stats = (m, w) => [{ name: 'Might', value: m }, { name: 'Wisdom [Lumiel]', value: w }, { name: 'Precision', value: 48 }];
    const h = K.hiddenStats(Object.assign({}, a, { stats: stats(72, 40) }));
    check('hidden stats: the fused Might line is taken out of the total', h.might, 40, 40);
    check('hidden stats: nothing without totals', K.hiddenStats(a) === null ? 1 : 0, 1, 1);
    const p = Object.assign({}, a, { stats: stats(72, 40) }), q = Object.assign({}, b, { stats: stats(31, 30) });
    const r3 = C.compare(K, p, q), row3 = (k) => r3.rows.find((x) => x.key === k);
    near('compare: nine more Cogni pets', row3('pets').d, 9 * K.petCp(K.PETS[0]), 1e-6);
    near('compare: ten more Wisdom from the Pantheon', row3('pantheon').d, 10 * K.CPL.wisdom, 1e-6);
    near('compare: pets and Pantheon come out of the rest', r3.seen.d + r3.rest, r3.gap, 1e-6);
    check('compare: one side without totals counts neither', C.compare(K, p, b).rows.find((x) => x.key === 'pets').d, 0, 0);
  }
  { // typed Stigma levels: NC lists one at 0, the reader types 20
    const z = who(190000, [pc({})], { skills: [{ id: 7, name: 'N', kind: 'stigma', level: 0, equip: 1 }, { id: 8, name: 'O', kind: 'stigma', level: 0, equip: 0 }] });
    check('compare: a slotted Stigma at level 0 is offered', C.stigmaList(z).length, 1, 1);
    const z2 = C.withStigma(K, z, { 7: 20 }), r4 = C.compare(K, z2, b);
    near('compare: a typed Stigma level counts', r4.rows.find((x) => x.key === 'stigma').d, K.skillCp('stigma', 20), 1e-6);
    near('compare: and comes out of the rest', r4.rest, -K.skillCp('stigma', 20), 1e-6);
    check('compare: NC\'s answer is left alone', z.skills[0].level, 0, 0);
    check('compare: nothing typed, nothing copied', C.withStigma(K, z, { 7: 0 }) === z ? 1 : 0, 1, 1);
    check('compare: a typed level stops at the cap', C.withStigma(K, z, { 7: 99 }).skills[0].level, K.STIGMA_CAP, K.STIGMA_CAP);
  }
  check('compare: categories are sorted by size', r.cats.every((x, i) => !i || Math.abs(r.cats[i - 1].d) >= Math.abs(x.d)) ? 1 : 0, 1, 1);
  K.tune(0);
}


/* ---------- Season 2: Heroic gear (read 2026-12-17 from NC's lookup and NC's patch notes) ---------- */
{
  K.tune(0);
  const hp = K.piece('weapon', { ilvl: 118, enh: 20, amp: 2 });
  check('a Heroic piece holds +20 and Amplify on top', hp.enh * 10 + hp.amp, 202, 202);
  check('a Unique piece still stops at +15', K.piece('weapon', { ilvl: 102, enh: 20 }).enh, 15, 15);
  const st118 = K.steps(K.piece('weapon', { ilvl: 118, enh: 15 }));
  check('from +15 a Heroic piece has five Enhance and five Amplify steps', st118.map((x) => x.label).join(' ') === '+16 +17 +18 +19 +20 Amplify 1 Amplify 2 Amplify 3 Amplify 4 Amplify 5' ? 1 : 0, 1, 1);
  check('Heroic Amplify is paid in Heroic stones, and both are flagged as assumed', st118[5].stone === 'ampH' && st118[0].guess && st118[5].guess && !K.steps(K.piece('weapon', { ilvl: 118, enh: 14 }))[0].guess ? 1 : 0, 1, 1);
  near('a Noble longsword holds 285 Attack at +20 (NC)', K.table('weapon', 'atk', 118).enh[19], 285, 0);
  near('and 84 more at Amplify 5', K.table('weapon', 'atk', 118).amp[4], 84, 0);
  near('a Splendent Noble longsword holds 304 at +20 (NC)', K.table('weapon', 'atk', 126).enh[19], 304, 0);
  near('Ancient Spirit armour holds 640 Defense at +20 (NC)', K.table('armour', 'def', 110).enh[19], 640, 0);
  near('and 517 HP', K.table('armour', 'hp', 110).enh[19], 517, 0);
  check('a Unique table still has 15 levels', K.table('weapon', 'atk', 102).enh.length, 15, 15);
  check('item level 110 weapons are worked out and marked', K.table('weapon', 'atk', 110).est && K.table('weapon', 'atk', 110).enh.length === 20 ? 1 : 0, 1, 1);
  near('an Ancient Spirit Breastplate: 440 HP at +0 (NC)', K.baseAt('chest', 110).hp, 440, 0);
  near('and 817 Defense, within 3', K.baseAt('chest', 110).def, 817, 3, 0);
  near('a 126 longsword sits on the Unique line (NC shows 650 where it shows 525 at 102)', K.baseAt('weapon', 126).atk / K.baseAt('weapon', 102).atk, 650 / 525, 0.005, 0);
  near('an Afflicted Bakarma Ring: 101 Attack at +0 (NC)', K.baseAt('ring', 98).atk, 101, 0);
  near('and its +15 holds 82 Attack, within 1', K.table('jewel', 'atk', 98).enh[14], 82, 1, 0);
  const t16 = K.tries(...K.enhOdds(16));
  check('+16 at 5% plus 2 a fail takes 6 to 8 tries on average', t16.mean > 6 && t16.mean < 8 ? 1 : 0, 1, 1);
  check('a Superior Transfer takes 1 stone, priced as a Heroic one', K.transferStones(118) * 10 + K.transferCost(110, { transfer: 5, transferH: 7 }), 17, 17);
  // Unique Amplify 5 lands as Heroic +20 (NC's notes): the same level number, and the Amplify Damage Boost is left behind
  const sw = K.swap(A2, s, p, K.piece('weapon', { ilvl: 102, enh: 15, amp: 5 }), 118, { enh: 30, amp: 100000, ampH: 200000 }, 20);
  check('a 102 Amplify 5 weapon arrives on a 118 piece at +20, for nothing', sw.rows[0].label === '+20' && sw.rows[0].cost === 0 ? 1 : 0, 1, 1);
  near('its Attack: the base step and 285 against 174 + 73', sw.rows[0].d.atk, K.baseAt('weapon', 118).atk - K.baseAt('weapon', 102).atk + 285 - 247, 1e-9);
  near('its Damage Boost: the 5% from Amplify is gone until the Heroic piece Amplifies', sw.rows[0].d.db, -5, 1e-9);
  near('and back at Amplify 5', sw.rows[sw.rows.length - 1].d.db, 0, 1e-9);
  check('the Heroic Amplify rows are flagged', sw.rows[1].guess && !sw.rows[0].guess ? 1 : 0, 1, 1);
  const r6 = K.craftRoad('weapon', 'longsword', -1, 6), r6w = K.craftRoad('weapon', 'longsword', 5, 6), r7 = K.craftRoad('weapon', 'longsword', 5, 7, null, { 6: [1, 1, 0], 7: [0, 0, 0] });
  check('Noble from nothing: craft Wise, then Noble, and Transfer onto the Wise piece', r6.steps.map((x) => x.rung).join() === '4,6' && r6.via === 4 ? 1 : 0, 1, 1);
  check('Noble from a Splendent Wise piece: one craft, no Transfer', r6w.steps.length === 1 && r6w.via === null && !r6w.guess ? 1 : 0, 1, 1);
  near('typed amounts replace the listed Curse, Mind and part; the rest of the recipe stays', r7.steps[0].cost + r7.steps[1].cost, K.MATS.curse[1] + K.MATS.fmind[1] + 2 * K.MATS.base_longsword[1] + 11 * K.MATS.stone[1] + 3 * K.MATS.will[1] + 3 * K.MATS.ego[1] + 21 * K.MATS.ore[1] + 15 * K.MATS.odyle[1], 1);
  near('the Noble craft skips the Splendent Noble craft one time in four', r7.cost, r7.steps[0].cost + 0.75 * r7.steps[1].cost, 1);
  near('a worn Noble piece pays the Splendent Noble craft in full', K.craftRoad('weapon', 'longsword', 6, 7).cost, K.rungBill('weapon', 'longsword', 7).reduce((a, x) => a + x.cost, 0), 1);
  { const nb = K.rungBill('weapon', 'longsword', 6), q = (k) => (nb.find((x) => x.key === k) || {}).qty;
    check('Noble longsword is MetaBot\'s recipe, Artisan\'s piece included', q('base_longsword') === 1 && q('stone') === 7 && q('horn3') === 58 && q('will') === 3 && q('ego') === 3 && q('curse') === 22 && q('ore') === 18 && q('odyle') === 11 && q('fmind') === 4 && !nb.some((x) => x.guess) ? 1 : 0, 1, 1);
    check('a slot MetaBot does not list yet is still a guess', K.rungBill('ring', 'longsword', 6).some((x) => x.guess) && !K.rungBill('chest', 'longsword', 7).some((x) => x.guess) ? 1 : 0, 1, 1);
    const g = K.rungBill('guard', 'longsword', 6); check('the guessed guard recipe lands on the weapon amounts', g.find((x) => x.key === 'curse').qty === 22 && g.find((x) => x.key === 'horn3').qty === 58 ? 1 : 0, 1, 1);
    const k1 = K.craftRoad('weapon', 'longsword', 3, 5), wise = K.rungBill('weapon', 'longsword', 4).reduce((a, x) => a + x.cost, 0);
    check('a crafted 86 piece Transfer crafts to 102 in one step', k1.steps.length === 1 && k1.steps[0].ilvl === 102 && k1.keep ? 1 : 0, 1, 1);
    near('and that step is the Wise craft, Artisan\'s piece included', k1.cost, wise, 1);
    check('a crafted 78 piece still pays the Splendent step', K.craftRoad('weapon', 'longsword', 2, 5).steps.length === 2 ? 1 : 0, 1, 1); }
  check('the ladder has eight rungs, 62 to 126', K.RUNG_ILVL.length * 1000 + K.RUNG_ILVL[7], 8126, 8126);
  check('a dropped Heroic piece holds five lines, a dropped Unique four', K.linesOf(false, 110) * 10 + K.linesOf(false, 102), 54, 54);
  // a gold piece onto a Heroic target: +16 and up are bought on the target
  const outs = K.metricOuts(K.syncOutcomes(A2, s, p, 'guard', { tier: 118 }), 'cp');
  const gp = K.goldPlan({ pc: K.piece('guard', { ilvl: 118, enh: 15 }), outs, held: 0, lines: 5, price: 1000000, stone: 3000000, prices: { enh: 30, amp: 100000, ampH: 200000 } });
  const g15 = gp.options.find((o) => o.level === 15 && o.rule.need === 0), g17 = gp.options.find((o) => o.level === 17 && o.rule.need === 0);
  check('gold onto Heroic: +15 comes on the bought piece, +16 and +17 are paid on the target', g15.amp === 0 && g17.amp > 0 && g17.hone === g15.hone && g15.stones === 1 ? 1 : 0, 1, 1);
}

// 2026-12-21: every stat read against Aion 2 Maps' Build Analyzer on a 297,220 Ranger (Sync tab, boards, titles)
{
  K.tune(297220);
  const cp = (d) => K.effectCp(d).cp;
  near('Accuracy +98 on a bow reads 684', K.lineCp('acc', 98), 684, 25, 0);
  near('a node of Endurance +1% reads 45', cp('Endurance +1%'), 45, 5, 0);
  near('a node of Restoration +1% reads 24', cp('Restoration +1%'), 24, 3, 0);
  near('a node of Endurance Penetration +1% reads 15', cp('Endurance Penetration +1%'), 15, 1, 0);
  near('HP increase 1.5% on an Amplify line reads 48', cp('HP increase +1.5%'), 48, 5, 0);
  near('Weapon Damage Tolerance 7.32% reads 1,368', K.lineCp('wTol', 7.32), 1368, 40, 0);
  near('Stamina +100 on a title reads 100', cp('Stamina +100'), 100, 1, 0);
  near('Block Penetration +5 reads 20', cp('Block Penetration +5'), 20, 1, 0);
  near('HP Potion Recovery increase +1.5% reads 25', cp('HP Potion Recovery increase +1.5%'), 25, 1, 0);
  near('Front Defense +30 on a title reads 3', cp('Front Defense +30'), 3, 0.5, 1);
  check('PvP, Status Effect, Power Shard and Flight Speed read 0', cp('PvP Accuracy +20') + cp('Status Effect Resist +1%') + cp('Power Shard Damage Bonus +1') + cp('Flight Speed +0.5%'), 0, 0);
  // the lines a Sync can land that add nothing: the analyzer shows the same seven at +0
  const zero = new Set(); for (const pool in K.POOLS) for (const ln of K.POOLS[pool]) if (!(K.CPL[ln.k] > 0)) zero.add(ln.k);
  check('only seven Sync lines add no Combat Power', [...zero].sort().join(' ') === 'flight heal int multiResist statusHit statusResist will' ? 1 : 0, 1, 1);
  // Soul Binding Rate: a helm at 84.5% with one line short of its top
  const helm = [{ name: 'Critical Hit', value: '39' }, { name: 'Attack increase', value: '2.1%' }, { name: 'Attack', value: '28' }, { name: 'Double Chance', value: '1.9%' }];
  const bg = K.bindGain('helm', 86, helm, 84.5);
  check('binding the helm to 100% raises only Double Chance', bg.lines.length === 1 && bg.lines[0].name === 'Double Chance' ? 1 : 0, 1, 1);
  near('and that is worth 1.9% to 2.08% of Double Chance', bg.cp, 0.18 * K.CPL.dbl, 0.01, 0);
  check('a piece at 100% gains nothing from Bind', K.bindGain('helm', 86, helm, 100).cp, 0, 0);
  // Bind cost: ten rising steps, a piece part of the way up owes the last ones
  check('a piece at 100% owes no Bind', K.bindCost(100, 0).cost, 0, 0);
  check('a piece never bound owes all ten', K.bindCost(0, 0).kinah, 2130000, 2130000);
  check('84.5% owes the last two Binds', K.bindCost(84.5, 0).kinah, 451000 + 632000, 451000 + 632000);
  check('a Soul Codex worth is added', K.bindCost(84.5, 1000).cost, 451000 + 632000 + 180000, 451000 + 632000 + 180000);
  // a gold piece is never bought to land again what the worn piece holds
  {
    K.tune(200000);
    const A2 = require('../aion2-damage-math/model.js'), Z2 = require('../aion2-damage-math/presets.js');
    const v = Z2.PRESETS[Object.keys(Z2.PRESETS)[0]].values || Z2.PRESETS[Object.keys(Z2.PRESETS)[0]], s2 = A2.toState(v), p2 = A2.toParams(v);
    const outs = K.metricOuts(K.syncOutcomes(A2, s2, p2, 'gloves', { tier: 86 }), 'cp'), cs = outs.find((x) => x.k === 'combatSpeed');
    const pc = K.piece('gloves', { ilvl: 86, enh: 5 }), base = { pc, outs, held: cs.gain, lines: 4, price: 1200000, stone: 500000, prices: { enh: 30, amp: 100000 } };
    const chase = (g) => g.options.filter((o) => o.rule.need === 1 && Math.abs(o.rule.threshold - cs.gain) < 1e-12).length;
    check('no worn Combat Speed: a gold piece may wait for one', chase(K.goldPlan(base)) > 0 ? 1 : 0, 1, 1);
    check('worn Combat Speed: no gold piece waits for Combat Speed', chase(K.goldPlan(Object.assign({ heldLines: [cs.gain, 0, 0, 0] }, base))), 0, 0);
    const b0 = K.goldPlan(base).options[0], b1 = K.goldPlan(Object.assign({ bind: 2130000 }, base)).options[0];
    check('Bind is billed on a bought piece', b1.cost - b0.cost, 2130000, 2130000);
  }
  K.tune(0);
}

console.log(fails ? `\n${fails} check(s) failed` : '\nall checks pass');
process.exit(fails ? 1 : 0);
