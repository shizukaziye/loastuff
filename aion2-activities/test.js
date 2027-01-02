/* node test.js: the activity model against its own books. */
'use strict';
const M = require('./model.js');
let fails = 0;
const ok = (name, pass, note) => { if (!pass) fails++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass || note == null ? '' : ' (' + note + ')')); };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 1e-6 : t) * Math.max(1, Math.abs(b));
const at = (cp, p, s, min) => { const r = M.evaluate(cp, p, s, min); r.by = Object.fromEntries(r.list.map((a) => [a.id, a])); return r; };

// The baseline by hand: 1,000 gathers, 1.225 items each over 0.948 finds, 12% fee, 240 minutes
const P = M.PRICES, hand = 1000 * 1.225 / 0.948 * (0.75 * P.log + 0.17 * P.logFine + 0.022 * P.logPure + 0.0057 * P.logRadiant) * 0.88 / 240;
let r = at(180000);
ok('gathering sets the baseline', near(r.base, hand) && near(r.by.gather.perMin, r.base), r.base);
ok('every row adds up', r.list.filter((a) => a.open).every((a) => near(a.value, a.rows.reduce((t, x) => t + x.value, 0))));
ok('every value is a real number', r.list.every((a) => isFinite(a.value) && a.value >= 0));

// Kina per 80 energy: 1.14M on an alt, 1.44M on Hard; 1.2M and 1.44M in Transcendence
ok('Conquest pays 1.14M Kina', near(r.by.cradle.rows[0].value, 1140000) && r.by.cradle.version === 'Conquest');
ok('Transcendence Stage 1 pays 1.2M Kina', near(r.by.trans.rows[0].value, 1200000));
const hi = at(320000);
ok('Hard pays 1.44M Kina', near(hi.by.cradle.rows[0].value, 1440000) && hi.by.cradle.version === 'Hard');
ok('Stage 3 pays 1.44M Kina', near(hi.by.trans.rows[0].value, 1440000) && hi.by.trans.version === 'Stage 3');

// Weekly Transcendence rewards: 8 syncs and 10 energy over runs 1 to 6, 4 syncs over runs 7 to 10
ok('runs 1 to 6 hold 8 syncs and 10 energy', near((r.by.trans6.value - r.by.trans.value) * 6, 8 * 300000 + 10 * r.perEnergy + 9400 * 100));
ok('runs 7 to 10 hold 4 syncs', near((r.by.trans10.value - r.by.trans.value) * 4, 4 * 300000 + 1900 * 100));

// Energy is what the best unlimited run pays past its minutes
const c = r.by.cradle, d = r.by.dramata;
ok('80 energy is the best run less its time', near(r.perEnergy * 80, Math.max(c.value - c.min * r.base, d.value - d.min * r.base)));
ok('below 180K energy is worth its cost', near(at(150000).perEnergy, M.SETTINGS.energyBuy));

// Gates
const low = at(179999), g = (cp, id) => at(cp).by[id].open;
ok('dungeons are shut below 180K', ['cradle', 'dramata', 'trans', 'trans6', 'trans10', 'ludra'].every((id) => !low.by[id].open && low.by[id].verdict === 'locked'));
ok('Ascension Trial opens at 50K', !g(49999, 'ascension') && g(50000, 'ascension'));
ok('Ludra Hard opens at 200K', at(199999).by.ludra.version === 'Conquest' && at(200000).by.ludra.version === 'Hard');
ok('clear times never rise with Combat Power', Object.values(M.TIMES).every((t) => t.every((x, i) => !i || (x[0] > t[i - 1][0] && x[1] <= t[i - 1][1]))));
ok('clear times read off the table', near(M.clearTime('cradle', 180000), 9 + 20 / 60) && near(M.clearTime('dramataHard', 400000), 5 + 51 / 60) && M.clearTime('trans3', 239999) === null);

// Field bosses
ok('the Kashapa train is 150 scraps and two 25% golds', near(r.by.kashapa.value, 150 * 4000 + 0.5 * 300000));
ok('the Demiros train is scraps alone', near(r.by.demiros.value, 480000));
const f = at(180000, {}, { damageForce: true });
ok('the highest damage force adds 1/20 of the artwork and gold', near(f.by.gartua.value - r.by.gartua.value, (0.25 * 90e6 / 20 + 2 / 20 * (0.742 * 1.5e6 + 0.258 * 3e6) + 2 / 20 * (0.467 * P.refining + 0.117 * P.expert + 0.0583 * P.artisan)) * 0.88));

ok('dungeons name what Kina misses', ['cradle', 'dramata', 'trans', 'trans6', 'trans10', 'ludra'].every((id) => r.by[id].also));

const tk = Object.fromEntries(r.tickets.map((t) => [t.id, t.worth]));
ok('tickets are worth what they open less the time', near(tk.ascension, r.by.ascension.value - 1.5 * r.base) && near(tk.cube, r.by.cube.value - r.base) && near(tk.e10 * 8, tk.e80) && near(tk.e80, r.perEnergy * 80));

ok('the cube counts energy, bundle, Silentium, wings and emotes', near(r.by.cube.value, 5 * r.perEnergy + 1000 * 240 + 5 * 5500 + 10 * P.odyle + 1.95 * P.odyleFine + 0.5 * P.odylePure + 0.05 * P.odyleRadiant + 55000 + (0.01 * 5e6 + 0.001 * 1.5e6 + 0.01 * 1.35e6) * 0.88));

// Shugo: the first ten clears share the week's shops and goals
const off = at(180000, {}, { eventOn: false }), gap = r.by.shugo10.value - r.by.shugokey.value;
ok('ten first clears add the coin shop, the Radiant Odyle and the weekly goal', near(gap * 10, 160 * r.perEnergy + 2 * tk.ascension + 1000 * 240 + 3 * P.odyleRadiant - 750 / 300 * 250000 + 60000 * 10 + 600 * 100));
ok('the coin shop ends with the event', near(r.by.shugo10.value - off.by.shugo10.value, (160 * r.perEnergy + 2 * tk.ascension + 240000) / 10) && near(off.by.shugokey.value, r.by.shugokey.value));
ok('the first train of the week adds 7 syncs and 2,700 Oath Coins', near(r.by.kashapa1.value - r.by.kashapa.value, 7 * 300000 + 2700 * 100));
ok('Kina cap drops follow the golds', near(at(180000, {}, { golds: 3 }).by.kinacap.value - 1e6, 2 * (r.by.kinacap.value - 1e6)));

// Settings
ok('one loot roll halves the loot, not the Kina', near(at(180000, {}, { lootRolls: 1 }).by.cradle.value - 1140000, (c.value - 1140000) / 2));
ok('the Kina rate cuts Conquest, not Ludra', near(c.value - at(180000, {}, { kinaRate: 60 }).by.cradle.value, 0.4 * 1140000) && near(at(180000, {}, { kinaRate: 60 }).by.ludra.value, r.by.ludra.value));
const nb = at(180000, {}, { countBound: false });
ok('unticking bound materials takes only them out', near(r.by.ludra.value - nb.by.ludra.value, 2 * 0.233 * 3 * M.SETTINGS.boundMat) && near(c.value - nb.by.cradle.value, 2 * 0.015 * M.SETTINGS.boundMat));
ok('their value does not follow the market', near(at(180000, { ego: 1, mind: 1, will: 1 }).by.ludra.rows[2].value, r.by.ludra.rows[2].value));
ok('your own minutes count', near(at(180000, {}, {}, { cradle: 20 }).by.cradle.perMin, c.value / 20));
ok('open activities come first, best first', at(150000).list.every((a, i, l) => !i || (l[i - 1].open ? !a.open || l[i - 1].perMin >= a.perMin : !a.open)));

console.log(fails ? '\n' + fails + ' failed' : '\nall passed');
process.exit(fails ? 1 : 0);
