/* node test.js — the roster page's maths. The page is one self-contained file, so this pulls the block
   between KINA-MATH:BEGIN and KINA-MATH:END out of index.html and runs it. */
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/\/\* KINA-MATH:BEGIN[\s\S]*?\/\* KINA-MATH:END \*\//);
if (!m) { console.error('index.html: no KINA-MATH block'); process.exit(1); }
const K = new Function('var H=3600e3, D=24*H;\n' + m[0] + '\nreturn {TIERS:TIERS,REGEN_WEEK:REGEN_WEEK,parseKina:parseKina,fmtKina:fmtKina,slotMults:slotMults,claimKina:claimKina,kinaKind:kinaKind,planConquest:planConquest,planTrans:planTrans,weekEnergy:weekEnergy,lastDaily:lastDaily,lastWeekly:lastWeekly,lastCycle:lastCycle,nextCycle:nextCycle,gridTick:gridTick,ticksBefore:ticksBefore,bankOverflow:bankOverflow,nmOverflow:nmOverflow};')();

let fails = 0;
function eq(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(62)} ${JSON.stringify(got)}${ok ? '' : '   want ' + JSON.stringify(want)}`);
}

// ---------- 1. typing and showing Kina ----------
eq('parse 960k', K.parseKina('960k'), 960000);
eq('parse 4.2m', K.parseKina('4.2m'), 4200000);
eq('parse 1.1B', K.parseKina('1.1B'), 1100000000);
eq('parse 4,200,000', K.parseKina('4,200,000'), 4200000);
eq('parse 800 m (space)', K.parseKina('800 m'), 800000000);
eq('parse junk', [K.parseKina('abc'), K.parseKina(''), K.parseKina('12x')], [null, null, null]);
eq('show', [960000, 54400000, 93600000, 1243100000, 800000000, 4500, 950].map(K.fmtKina), ['960k', '54.4m', '93.6m', '1.24b', '800m', '4.5k', '950']);
eq('show then parse comes back', K.parseKina(K.fmtKina(800000000)), 800000000);

// ---------- 2. the weekly Kina tiers ----------
const c85 = K.slotMults('conq', 0, 85);
eq('conquest: 84 runs at full Kina, the 85th at 80%', [c85.filter((x) => x === 1).length, c85[84]], [84, 0.8]);
eq('transcendence: run 56 is full, run 57 pays 80%', K.slotMults('trans', 55, 2), [1, 0.8]);
eq('conquest runs 105 to 107', K.slotMults('conq', 104, 3), [0.8, 0.6, 0.6]);
eq('conquest 80%, 60% and 40% last 21 runs each', [0.8, 0.6, 0.4].map((p) => K.slotMults('conq', 84, 70).filter((x) => x === p).length), [21, 21, 21]);
eq('transcendence 80%, 60% and 40% last 14 runs each', [0.8, 0.6, 0.4].map((p) => K.slotMults('trans', 56, 50).filter((x) => x === p).length), [14, 14, 14]);
eq('conquest floor is 20%', K.slotMults('conq', 147, 2), [0.2, 0.2]);
eq('a 40-energy claim pays half the Kina per run', [K.claimKina(960000, 80), K.claimKina(960000, 40), K.claimKina(0, 80)], [960000, 480000, 0]);

// ---------- 3. energy a character gets in a week ----------
eq('regen is 840 a week', K.REGEN_WEEK, 840);
eq('20 morphs, 20 stones, 120 pass', K.weekEnergy({ morphMax: 20, stoneMax: 20 }, true, 120), 2560);
eq('4 morphs, 4 stones, 120 pass', K.weekEnergy({ morphMax: 4, stoneMax: 4 }, true, 120), 1280);
eq('4 morphs, no stones', K.weekEnergy({ morphMax: 4, stoneMax: 0 }, true, 120), 1120);
eq('no membership: stones do not count', K.weekEnergy({ morphMax: 4, stoneMax: 20 }, false, 0), 1000);

// ---------- 4. runs of one kind into Kina ----------
const wk = K.kinaKind([{ n: 32, k: 960000 }, { n: 16, k: 960000 }, { n: 14, k: 600000 }], 'conq', 0);
eq('62 Conquest runs in a fresh week, nothing cut', [wk.runs, wk.kina, wk.flat, wk.full], [62, 54480000, 54480000, 62]);
const over = K.kinaKind([{ n: 100, k: 1000000 }], 'conq', 0);
eq('100 Conquest runs: 84 full, 16 at 80%', [over.full, over.kina, over.flat], [84, 96800000, 100000000]);
const mixed = K.kinaKind([{ n: 10, k: 500000 }, { n: 84, k: 1000000 }], 'conq', 0);
eq('the best-paying runs take the full-Kina slots', [mixed.full, mixed.kina], [84, 88000000]);
eq('Conquest at 48 played: 36 of the next 40 pay full', (() => { const o = K.kinaKind([{ n: 40, k: 1000000 }], 'conq', 48); return [o.full, o.kina]; })(), [36, 39200000]);
eq('Transcendence at 41 played: 15 of the next 18 pay full', (() => { const o = K.kinaKind([{ n: 18, k: 480000 }], 'trans', 41); return [o.full, o.kina]; })(), [15, 8352000]);
eq('a run past both pools pays 80%', [K.kinaKind([{ n: 1, k: 1000000 }], 'conq', 84).kina, K.kinaKind([{ n: 1, k: 1000000 }], 'trans', 56).kina], [800000, 800000]);
eq('a character with no Kina per run counts as 0', K.kinaKind([{ n: 5, k: 0 }, { n: 2, k: 960000 }], 'conq', 0).kina, 1920000);
eq('no runs', K.kinaKind([], 'conq', 0), { runs: 0, flat: 0, kina: 0, full: 0 });

// ---------- 5. who runs the full-Kina Conquest runs that are left ----------
// six characters, 36 full-Kina Conquest runs left, 80-energy Conquest, 40-energy Transcendence
const roster = [
  { id: 'main', k: 960000, e: 1935, t: 0, u: 5 },
  { id: 'chanter', k: 960000, e: 1335, t: 0, u: 6 },
  { id: 'cleric', k: 960000, e: 1080, t: 0, u: 4 },
  { id: 'ranger2', k: 960000, e: 2050, t: 0, u: 3 },
  { id: 'chanter2', k: 600000, e: 2315, t: 10, u: 2 },
  { id: 'templar', k: 800000, e: 1385, t: 8, u: 6 },
];
const p = K.planConquest(roster, 36, 80, 40);
eq('each can run what is left after its Transcendence', ['main', 'chanter', 'cleric', 'ranger2', 'chanter2', 'templar'].map((id) => p[id].can), [24, 16, 13, 25, 23, 13]);
eq('960k characters get the 36 full runs, soonest-filling bar first', ['ranger2', 'cleric', 'main', 'chanter', 'templar', 'chanter2'].map((id) => p[id].full), [25, 11, 0, 0, 0, 0]);
eq('the planned runs never exceed the full-Kina runs left', Object.values(p).reduce((s, x) => s + x.full, 0), 36);
const p2 = K.planConquest(roster, 100, 80, 40);
eq('with 100 left, 960k first, then 800k, then 600k', ['ranger2', 'cleric', 'main', 'chanter', 'templar', 'chanter2'].map((id) => p2[id].full), [25, 13, 24, 16, 13, 9]);
eq('nothing is planned once the full-Kina runs are gone', Object.values(K.planConquest(roster, 0, 80, 40)).map((x) => x.full), [0, 0, 0, 0, 0, 0]);
// the player sets targets on four characters: they get exactly those, and the rest share what is left
const fixed = roster.map((c) => Object.assign({}, c, { fix: { ranger2: 14, chanter: 10, cleric: 8, main: 4 }[c.id] }));
const pf = K.planConquest(fixed, 36, 80, 40);
eq('chosen targets are used as typed', ['ranger2', 'chanter', 'cleric', 'main'].map((id) => [pf[id].full, pf[id].fixed]), [[14, true], [10, true], [8, true], [4, true]]);
eq('targets that use every full-Kina run leave the others none', [pf.templar.full, pf.chanter2.full], [0, 0]);
const pf2 = K.planConquest(roster.map((c) => Object.assign({}, c, { fix: c.id === 'ranger2' ? 5 : undefined })), 36, 80, 40);
eq('one small target: the other 31 runs are shared out', ['ranger2', 'cleric', 'main', 'chanter'].map((id) => pf2[id].full), [5, 13, 18, 0]);
eq('a target of 0 keeps a character out', K.planConquest([{ id: 'a', k: 9, e: 800, t: 0, fix: 0 }, { id: 'b', k: 1, e: 800, t: 0 }], 84, 80, 40), { a: { full: 0, can: 10, fixed: true }, b: { full: 10, can: 10 } });
eq('a target may go past the full-Kina runs left', K.planConquest([{ id: 'a', k: 1, e: 8000, t: 0, fix: 50 }, { id: 'b', k: 9, e: 800, t: 0 }], 36, 80, 40), { a: { full: 50, can: 100, fixed: true }, b: { full: 0, can: 10 } });
// a priority puts a character at the front of the queue for the full-Kina runs
const starred = roster.map((c) => Object.assign({}, c, { p: { chanter: 100, templar: 200 }[c.id] }));
const ps = K.planConquest(starred, 36, 80, 40);
eq('starred Conquest: Chanter first (all 16), then Templar (13), then the rest', ['chanter', 'templar', 'ranger2', 'cleric', 'main', 'chanter2'].map((id) => ps[id].full), [16, 13, 7, 0, 0, 0]);
const ps2 = K.planConquest(roster.map((c) => Object.assign({}, c, { p: { chanter: 200, templar: 100 }[c.id] })), 20, 80, 40);
eq('stars rank in the order they were set', ['templar', 'chanter', 'ranger2'].map((id) => ps2[id].full), [13, 7, 0]);
const pm = K.planConquest(roster.map((c) => Object.assign({}, c, { p: c.id === 'chanter2' ? 1 : undefined, fix: c.id === 'ranger2' ? 30 : undefined })), 36, 80, 40);
eq('a typed target still comes before a star', [pm.ranger2.full, pm.chanter2.full, pm.cleric.full], [30, 6, 0]);
// Transcendence: 15 full-Kina runs left, Templar owes 8 and Chanter2 owes 10
const owed = [{ id: 'templar', k: 800000, t: 8 }, { id: 'chanter2', k: 600000, t: 10 }, { id: 'main', k: 960000, t: 0 }];
eq('full-Kina Transcendence goes to the better-paying character', K.planTrans(owed, 15), { main: { full: 0, owed: 0 }, templar: { full: 8, owed: 8 }, chanter2: { full: 7, owed: 10 } });
const pt = K.planTrans(owed.map((c) => Object.assign({}, c, { p: c.id === 'chanter2' ? 5 : undefined })), 15);
eq('a starred Transcendence takes them first', [pt.chanter2.full, pt.templar.full], [10, 5]);
eq('no full-Kina Transcendence left', K.planTrans(owed, 0).templar, { full: 0, owed: 8 });
eq('Kina follows the priority order, not the best payer', [K.kinaKind([{ n: 10, k: 300000, o: 1 }, { n: 8, k: 400000 }], 'trans', 41).kina, K.kinaKind([{ n: 10, k: 300000 }, { n: 8, k: 400000 }], 'trans', 41).kina], [5960000, 6020000]);
eq('energy owed to Transcendence is kept back', K.planConquest([{ id: 'a', k: 1, e: 400, t: 10 }], 84, 80, 40).a, { full: 0, can: 0 });
eq('an 80-energy Transcendence keeps back twice as much', K.planConquest([{ id: 'a', k: 1, e: 1000, t: 5 }], 84, 80, 80).a, { full: 7, can: 7 });

// ---------- 6. resets ----------
const U = (d, h, mi) => Date.UTC(2026, 10, d, h, mi || 0);       // November 2026; the 29th is a Sunday
const iso = (t) => new Date(t).toISOString().slice(0, 16);
eq('daily reset before Sun 29 Nov 22:45 UTC', iso(K.lastDaily(U(29, 22, 45))), '2026-11-29T07:00');
eq('daily reset before Sun 29 Nov 06:59 UTC', iso(K.lastDaily(U(29, 6, 59))), '2026-11-28T07:00');
eq('weekly reset is Wednesday 07:00 UTC', iso(K.lastWeekly(U(29, 22, 45))), '2026-11-25T07:00');
eq('corridor: on Sunday the last clear was Saturday', iso(K.lastCycle(U(29, 22, 45))), '2026-11-28T07:00');
eq('corridor: Wednesday still counts from Saturday', iso(K.lastCycle(U(32, 12))), '2026-11-28T07:00');
eq('corridor: a minute before Thursday reset', iso(K.lastCycle(U(33, 6, 59))), '2026-11-28T07:00');
eq('corridor: clears at Thursday reset', iso(K.lastCycle(U(33, 7))), '2026-12-03T07:00');
eq('corridor: Friday counts from Thursday', iso(K.lastCycle(U(34, 20))), '2026-12-03T07:00');
eq('corridor: clears at Saturday reset', iso(K.lastCycle(U(35, 7))), '2026-12-05T07:00');
eq('corridor: from Sunday the next clear is Thursday', iso(K.nextCycle(U(29, 22, 45))), '2026-12-03T07:00');
eq('corridor: from Thursday reset the next clear is Saturday', iso(K.nextCycle(U(33, 7))), '2026-12-05T07:00');
eq('corridor: from Saturday reset the next clear is Thursday', iso(K.nextCycle(U(35, 7))), '2026-12-10T07:00');

// ---------- 7. the 3 h energy tick grid and the banks ----------
eq('last tick before 22:45 UTC is 22:00', iso(K.gridTick(U(29, 22, 45))), '2026-11-29T22:00');
eq('the daily reset is a tick', iso(K.gridTick(U(29, 7))), '2026-11-29T07:00');
eq('a minute before it, the last tick was 04:00', iso(K.gridTick(U(29, 6, 59))), '2026-11-29T04:00');
eq('Sunday 22:45 UTC to the Wednesday reset: 18 energy ticks', K.ticksBefore(U(29, 22, 45), U(32, 7)), 18);
eq('the tick at the reset itself does not count', [K.ticksBefore(U(32, 4, 30), U(32, 7)), K.ticksBefore(U(32, 3, 59), U(32, 7))], [0, 1]);
eq('a full week has 55 ticks before the next reset', K.ticksBefore(U(25, 7), U(32, 7)), 55);
eq('Nightmare 4 / 14: full after 5 resets, the 6th loses 2', K.nmOverflow(4, 14), { resets: 6, lost: 2 });
eq('Nightmare 3 / 14: the 6th reset loses 1', K.nmOverflow(3, 14), { resets: 6, lost: 1 });
eq('Nightmare 0 / 14: the 8th reset loses 2', K.nmOverflow(0, 14), { resets: 8, lost: 2 });
eq('Nightmare 1 / 12: the 6th reset loses 1', K.nmOverflow(1, 12), { resets: 6, lost: 1 });
eq('Nightmare full: the next reset loses 2', K.nmOverflow(14, 14), { resets: 1, lost: 2 });
eq('Nightmare 13 / 14: the next reset loses 1', K.nmOverflow(13, 14), { resets: 1, lost: 1 });
eq('Shugo keys 10 / 21 at +3 a day: the 4th reset loses 1', K.bankOverflow(10, 21, 3), { resets: 4, lost: 1 });
eq('Invasion keys 7 / 7: the next reset loses 1', K.bankOverflow(7, 7, 1), { resets: 1, lost: 1 });

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
