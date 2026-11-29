/* node test.js — the roster page's Kina maths. The page is one self-contained file, so this pulls the block
   between KINA-MATH:BEGIN and KINA-MATH:END out of index.html and runs it. */
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/\/\* KINA-MATH:BEGIN[\s\S]*?\/\* KINA-MATH:END \*\//);
if (!m) { console.error('index.html: no KINA-MATH block'); process.exit(1); }
const K = new Function('var H=3600e3, D=24*H;\n' + m[0] + '\nreturn {TIERS:TIERS,REGEN_WEEK:REGEN_WEEK,parseKina:parseKina,fmtKina:fmtKina,slotMults:slotMults,kinaFor:kinaFor,weekEnergy:weekEnergy,runKina:runKina,lastDaily:lastDaily,lastWeekly:lastWeekly,lastCycle:lastCycle,gridTick:gridTick,nmOverflow:nmOverflow};')();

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
eq('a 40-energy claim pays half the Kina per run', [K.runKina(960000, true), K.runKina(960000, false), K.runKina(0, true)], [960000, 480000, 0]);

// ---------- 3. energy a character gets in a week ----------
eq('regen is 840 a week', K.REGEN_WEEK, 840);
eq('main: 20 morphs, 20 stones, 120 pass', K.weekEnergy({ morphMax: 20, stoneMax: 20 }, true, 120), 2560);
eq('alt: 4 morphs, 4 stones, 120 pass', K.weekEnergy({ morphMax: 4, stoneMax: 4 }, true, 120), 1280);
eq('alt with no stones', K.weekEnergy({ morphMax: 4, stoneMax: 0 }, true, 120), 1120);
eq('no membership: stones do not count', K.weekEnergy({ morphMax: 4, stoneMax: 20 }, false, 0), 1000);

// ---------- 4. runs into Kina ----------
// a main and three alts at 960k, two alts at 600k: 108 runs a week, all inside the 140 full-Kina runs
const week = K.kinaFor([{ n: 32, k: 960000 }, { n: 16, k: 960000 }, { n: 16, k: 960000 }, { n: 16, k: 960000 }, { n: 14, k: 600000 }, { n: 14, k: 600000 }], null);
eq('a 108-run week pays 93.6m, nothing cut', [week.runs, week.kina, week.flat, week.full], [108, 93600000, 93600000, 108]);
const three = K.kinaFor([{ n: 28, k: 600000 }, { n: 17, k: 800000 }, { n: 25, k: 960000 }], { conq: 0, trans: 0 });
eq('28 + 17 + 25 runs in hand pay 54.4m', [three.runs, three.kina], [70, 54400000]);
const over = K.kinaFor([{ n: 150, k: 1000000 }], null);
eq('150 runs in a fresh week: 140 full, 10 at 80%', [over.full, over.kina, over.flat], [140, 148000000, 150000000]);
const mixed = K.kinaFor([{ n: 10, k: 500000 }, { n: 140, k: 1000000 }], null);
eq('the best-paying runs take the full-Kina slots', [mixed.full, mixed.kina], [140, 144000000]);
eq('one run after both pools are spent pays 80%', K.kinaFor([{ n: 1, k: 1000000 }], { conq: 84, trans: 56 }).kina, 800000);
// 48 Conquest and 41 Transcendence already played: 36 + 15 = 51 full-Kina runs left
const played = K.kinaFor([{ n: 60, k: 1000000 }], { conq: 48, trans: 41 });
eq('at 48 and 41 played, 51 of the next 60 runs pay full Kina', [played.full, played.kina], [51, 58200000]);
eq('a character with no Kina per run counts as 0', K.kinaFor([{ n: 5, k: 0 }, { n: 2, k: 960000 }], null).kina, 1920000);
eq('no runs', K.kinaFor([], null), { runs: 0, flat: 0, kina: 0, full: 0 });

// ---------- 5. resets ----------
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

// ---------- 6. the 3 h energy tick grid and the Nightmare bank ----------
eq('last tick before 22:45 UTC is 22:00', iso(K.gridTick(U(29, 22, 45))), '2026-11-29T22:00');
eq('the daily reset is a tick', iso(K.gridTick(U(29, 7))), '2026-11-29T07:00');
eq('a minute before it, the last tick was 04:00', iso(K.gridTick(U(29, 6, 59))), '2026-11-29T04:00');
eq('Nightmare 4 / 14: full after 5 resets, the 6th loses 2', K.nmOverflow(4, 14), { resets: 6, lost: 2 });
eq('Nightmare 3 / 14: the 6th reset loses 1', K.nmOverflow(3, 14), { resets: 6, lost: 1 });
eq('Nightmare 0 / 14: the 8th reset loses 2', K.nmOverflow(0, 14), { resets: 8, lost: 2 });
eq('Nightmare 1 / 12: the 6th reset loses 1', K.nmOverflow(1, 12), { resets: 6, lost: 1 });
eq('Nightmare full: the next reset loses 2', K.nmOverflow(14, 14), { resets: 1, lost: 2 });
eq('Nightmare 13 / 14: the next reset loses 1', K.nmOverflow(13, 14), { resets: 1, lost: 1 });

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
