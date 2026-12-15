/* Aion 2 KPD Chart: what each gear step costs and what it adds. Pure functions, no DOM; also runs under node (test.js).
   Damage comes from Damage Math's model (A2), handed in by the caller. Everything here is the Global client.

   Where the numbers come from (read 2026-12-14):
   - Chances, pity, and Kinah and stones per attempt: MetaBot's read of the Global client (build 0.0.4387.0). The item
     level 70, 78 and 94 cost rows are the Korean official table, which matches Global at 62, 86 and 102 and reproduces
     MetaBot's Global totals within 0.04%.
   - Stats per level: NC's own character lookup, which returns any worn piece at any level. Read for item levels 70, 86
     and 102 (weapon, guard), 86 and 102 (necklace, earrings, ring), 86 (bracelet, armour). Item level 62 weapons are
     MetaBot's. Other item levels are worked out from the levels either side and marked `est`.
   - Soul Binding pools: aion2data's read of the client (weights) and Damage Math's ranges. */
(function (root) {
  'use strict';

  const ILVLS = [62, 70, 78, 86, 94, 102];

  /* ---------- chances ---------- */
  // [chance, added to the next try after each fail]. A fail keeps the level and the piece.
  const ENH_ODDS = { 11: [0.65, 0.05], 12: [0.50, 0.05], 13: [0.35, 0.05], 14: [0.25, 0.05], 15: [0.20, 0.05] };
  const AMP_ODDS = [[0.66, 0.05], [0.50, 0.04], [0.33, 0.03], [0.25, 0.02], [0.20, 0.01]];
  const enhOdds = (n) => ENH_ODDS[n] || [1, 0];

  /* expected tries and the most it can take, with the chance rising by `add` after each fail */
  function tries(p, add) {
    let e = 0, alive = 1, n = 0;
    for (;;) {
      const q = Math.min(1, p + n * add);
      e += alive; n++;
      alive *= 1 - q;
      if (q >= 1 || alive < 1e-12 || n > 5000) break;
    }
    return { mean: e, max: add > 0 ? Math.ceil((1 - p) / add - 1e-9) + 1 : (p >= 1 ? 1 : Infinity) };
  }

  /* ---------- cost per attempt ---------- */
  // +1 to +15, by item level: [Kinah, Enhance Stones]
  const ENH_COST = {
    62: [[7750, 310], [11000, 440], [20300, 810], [31000, 1240], [44000, 1740], [57000, 2280], [72000, 2880], [88000, 3510], [105000, 4190], [123000, 4910], [218000, 5660], [330000, 6450], [520000, 7270], [820000, 8120], [1130000, 9010]],
    70: [[8750, 350], [12500, 500], [22800, 910], [35000, 1400], [49000, 1960], [65000, 2580], [82000, 3250], [99000, 3960], [119000, 4730], [139000, 5540], [246000, 6390], [370000, 7280], [590000, 8210], [920000, 9170], [1280000, 10170]],
    78: [[9750, 390], [14000, 560], [25500, 1020], [39000, 1560], [55000, 2190], [72000, 2870], [91000, 3620], [111000, 4420], [132000, 5270], [155000, 6170], [274000, 7120], [410000, 8110], [660000, 9150], [1030000, 10220], [1420000, 11330]],
    86: [[10800, 430], [15300, 610], [28000, 1120], [43000, 1720], [61000, 2410], [79000, 3160], [100000, 3990], [122000, 4870], [146000, 5810], [170000, 6800], [310000, 7850], [450000, 8940], [720000, 10080], [1130000, 11270], [1570000, 12500]],
    94: [[11800, 470], [16800, 670], [30800, 1230], [47000, 1880], [66000, 2630], [87000, 3460], [109000, 4360], [133000, 5320], [159000, 6350], [186000, 7440], [330000, 8580], [490000, 9770], [790000, 11020], [1240000, 12320], [1710000, 13660]],
    102: [[12800, 510], [18300, 730], [33300, 1330], [51000, 2040], [72000, 2860], [94000, 3750], [119000, 4730], [145000, 5770], [173000, 6890], [202000, 8070], [360000, 9310], [540000, 10610], [860000, 11960], [1340000, 13360], [1860000, 14820]]
  };
  // Amplify 1 to 5, the same for every slot and item level: [Kinah, Amplify Stone (Unique)]
  const AMP_COST = [[600000, 6], [900000, 9], [1400000, 12], [2000000, 15], [3000000, 20]];
  const ampCap = (ilvl) => (ilvl >= 78 ? 5 : ilvl >= 62 ? 3 : ilvl >= 54 ? 1 : 0);

  /* ---------- what a level adds ---------- */
  // Running totals. `enh` has 15 entries (+1 to +15), `amp` has up to 5.
  const cum = (steps) => { let t = 0; return steps.map((x) => (t += x)); };
  const rep = (v, n) => Array(n).fill(v);
  const GAINS = {
    // weapon and guard share one table
    weapon: {
      atk: {
        62: { enh: cum(rep(7, 15)), amp: [9, 19, 29] },
        70: { enh: cum([7].concat(rep(8, 14))), amp: [10, 20, 30] },
        86: { enh: cum(rep(9, 4).concat(rep(10, 11))), amp: [12, 24, 36, 48, 61] },
        102: { enh: cum(rep(11, 6).concat(rep(12, 9))), amp: [14, 28, 43, 58, 73] }
      },
      ampDb: 1
    },
    // necklace, earrings and rings share one table
    jewel: {
      atk: {
        86: { enh: cum(rep(4, 3).concat(rep(5, 12))), amp: [6, 12, 18, 24, 30] },
        102: { enh: cum(rep(5, 4).concat(rep(6, 11))), amp: [7, 14, 21, 28, 36] }
      },
      def: {
        86: { enh: cum(rep(12, 11).concat(rep(13, 4))), amp: [12, 24, 36, 49, 62] },
        102: { enh: cum(rep(14, 7).concat(rep(15, 8))), amp: [14, 28, 43, 58, 73] }
      },
      ampDb: 0.5
    },
    // armour adds no damage: Defense and HP, and Damage Tolerance from Amplify
    armour: {
      def: { 86: { enh: cum(rep(25, 15)), amp: [25, 50, 75, 100, 125] } },
      hp: { 86: { enh: cum(rep(20, 11).concat(rep(21, 4))), amp: [25, 50, 75, 100, 125] } },
      ampDb: 0
    }
  };
  // a bracelet enhances like jewellery, but its Amplify adds HP and Damage Tolerance where jewellery adds Damage Boost
  GAINS.bracelet = { atk: GAINS.jewel.atk, def: GAINS.jewel.def, ampDb: 0 };

  /* a running-total table for any item level: read where it was read, else a straight line through the two nearest
     item levels that were (rounded to whole points) */
  function table(fam, stat, ilvl) {
    const t = GAINS[fam] && GAINS[fam][stat];
    if (!t) return { enh: rep(0, 15), amp: rep(0, 5), est: false };
    if (t[ilvl]) return { enh: t[ilvl].enh, amp: t[ilvl].amp.concat(), est: false };
    const known = Object.keys(t).map(Number).sort((a, b) => a - b);
    if (known.length === 1) { const k = known[0], f = ilvl / k; return { enh: t[k].enh.map((v) => Math.round(v * f)), amp: t[k].amp.map((v) => Math.round(v * f)), est: true }; }
    let lo = known[0], hi = known[1];
    for (let i = 1; i < known.length; i++) if (known[i - 1] <= ilvl || i === 1) { lo = known[i - 1]; hi = known[i]; }
    const f = (ilvl - lo) / (hi - lo);
    const mix = (a, b) => Math.max(0, Math.round(a + (b - a) * f));
    // an item level whose Amplify stops early still needs a figure for every level of the line through it
    const ext = (a) => { const out = a.concat(); while (out.length < 5) out.push(out[out.length - 1] + (out[out.length - 1] - (out[out.length - 2] || 0))); return out; };
    const A = ext(t[lo].amp), B = ext(t[hi].amp);
    return { enh: t[lo].enh.map((v, i) => mix(v, t[hi].enh[i])), amp: A.map((v, i) => mix(v, B[i])), est: true };
  }

  /* ---------- slots ---------- */
  const SLOTS = [
    { key: 'weapon', name: 'Weapon', fam: 'weapon', pos: [1], pool: 'weapon' },
    { key: 'guard', name: 'Guard', fam: 'weapon', pos: [2], pool: 'guard' },
    { key: 'necklace', name: 'Necklace', fam: 'jewel', pos: [10], pool: 'necklace' },
    { key: 'earring1', name: 'Earring 1', fam: 'jewel', pos: [11], pool: 'earrings' },
    { key: 'earring2', name: 'Earring 2', fam: 'jewel', pos: [12], pool: 'earrings' },
    { key: 'ring1', name: 'Ring 1', fam: 'jewel', pos: [13], pool: 'ring' },
    { key: 'ring2', name: 'Ring 2', fam: 'jewel', pos: [14], pool: 'ring' },
    { key: 'bracelet1', name: 'Bracelet 1', fam: 'bracelet', pos: [15], pool: 'bracelet' },
    { key: 'bracelet2', name: 'Bracelet 2', fam: 'bracelet', pos: [16], pool: 'bracelet' },
    { key: 'helm', name: 'Helm', fam: 'armour', pos: [3], pool: 'helm' },
    { key: 'shoulders', name: 'Pauldrons', fam: 'armour', pos: [4], pool: 'shoulders' },
    { key: 'chest', name: 'Breastplate', fam: 'armour', pos: [5], pool: 'chest' },
    { key: 'legs', name: 'Greaves', fam: 'armour', pos: [6], pool: 'legs' },
    { key: 'gloves', name: 'Gloves', fam: 'armour', pos: [7], pool: 'gloves' },
    { key: 'boots', name: 'Boots', fam: 'armour', pos: [8], pool: 'boots' },
    { key: 'cloak', name: 'Cloak', fam: 'armour', pos: [19], pool: 'cloak' }
  ];
  const SLOT = {}; for (const s of SLOTS) SLOT[s.key] = s;
  const nearestIlvl = (x) => ILVLS.reduce((b, v) => (Math.abs(v - x) < Math.abs(b - x) ? v : b), ILVLS[0]);

  /* a piece as the page holds it: { slot, ilvl, enh 0-15, amp 0-cap, cap } */
  function piece(slot, o) {
    o = o || {};
    const ilvl = ILVLS.indexOf(Number(o.ilvl)) >= 0 ? Number(o.ilvl) : 86;
    const cap = Math.max(0, Math.min(5, o.cap == null ? ampCap(ilvl) : Math.round(Number(o.cap) || 0)));
    const enh = Math.max(0, Math.min(15, Math.round(Number(o.enh) || 0)));
    const amp = enh < 15 ? 0 : Math.max(0, Math.min(cap, Math.round(Number(o.amp) || 0)));
    return { slot, ilvl, enh, amp, cap, name: o.name || '' };
  }

  /* Combat Power: the game publishes no formula. These weights fit what Aion 2 Maps' planner showed step by step for
     one Cleric at 172,000 Combat Power (Dec 2026): about 20 a point of Attack, 180 for 1% Damage Boost, 0.75 a point
     of Defense, 0.1 a point of HP, and 88 for an armour Amplify level's two 0.5% lines. A rough guide only. */
  const CPW = { atk: 20, db: 180, def: 0.75, hp: 0.1, armourAmp: 88 };

  /* every step still open on a piece, in order */
  function steps(pc) {
    const s = SLOT[pc.slot], fam = s.fam;
    const atk = table(fam, 'atk', pc.ilvl), def = table(fam, 'def', pc.ilvl), hp = table(fam, 'hp', pc.ilvl);
    const est = atk.est || def.est || hp.est;
    const at = (t, level) => (level <= 0 ? 0 : level <= 15 ? t.enh[level - 1] : t.enh[14] + t.amp[level - 16]);
    const out = [];
    for (let lv = pc.enh + pc.amp + 1; lv <= 15 + pc.cap; lv++) {
      const isAmp = lv > 15, n = isAmp ? lv - 15 : lv;
      const [p, add] = isAmp ? AMP_ODDS[n - 1] : enhOdds(n);
      const [kinah, stones] = isAmp ? AMP_COST[n - 1] : ENH_COST[pc.ilvl][n - 1];
      const d = {
        atk: at(atk, lv) - at(atk, lv - 1), def: at(def, lv) - at(def, lv - 1), hp: at(hp, lv) - at(hp, lv - 1),
        db: isAmp ? GAINS[fam].ampDb : 0
      };
      const t = tries(p, add);
      out.push({ level: lv, amp: isAmp, n, label: isAmp ? 'Amplify ' + n : '+' + n, chance: p, pity: add, tries: t.mean, maxTries: t.max,
        kinah, stones, stone: isAmp ? 'amp' : 'enh', d, est,
        cp: d.atk * CPW.atk + d.db * CPW.db + d.def * CPW.def + d.hp * CPW.hp + (isAmp && fam === 'armour' ? CPW.armourAmp : 0) });
    }
    return out;
  }

  /* prices: { enh: Kinah an Enhance Stone is worth to you, amp: Kinah for one Amplify Stone (Unique) } */
  const attemptCost = (st, prices) => st.kinah + st.stones * Math.max(0, Number(prices[st.stone]) || 0);

  /* One piece's road from where it stands: each step's expected cost, damage and Combat Power, alone and added up.
     `A2`, `s`, `p` are Damage Math's model, state and parameters for the sheet; the sheet already holds the piece as
     it stands, so every gain is counted from today. */
  function track(A2, s, p, pc, prices) {
    const base = A2.dmg(s, p);
    let atk = 0, db = 0, cost = 0, cp = 0, prev = 0, worst = 0;
    const rows = steps(pc).map((st) => {
      atk += st.d.atk; db += st.d.db;
      const one = attemptCost(st, prices);
      const c = st.tries * one;
      const g = A2.gain(s, p, [{ stat: 'atk', amount: atk }, { stat: 'db', amount: db }], base); // from today, as a fraction
      const step = g - prev; // a share of today's damage, so steps on one piece add up
      prev = g; cost += c; cp += st.cp; worst += st.maxTries * one;
      return Object.assign({}, st, { attempt: one, cost: c, worstCost: st.maxTries * one, gain: step, sumCost: cost, sumGain: g, sumCp: cp, sumWorst: worst,
        kinahOnly: st.tries * st.kinah, stonesExp: st.tries * st.stones });
    });
    return { piece: pc, slot: SLOT[pc.slot], rows };
  }

  /* Stretches: runs of steps you would not stop inside. A step that is dearer for its damage than the one after it
     is only worth taking as the way to that later step, so the two are priced together. What comes out has a rising
     price, which is what lets one cut-off price pick a stopping level. `metric` is 'dmg' (per 1% damage) or 'cp'
     (per 100 Combat Power). */
  const unitGain = (row, metric) => (metric === 'cp' ? row.cp / 100 : row.gain * 100);
  function stretches(tr, metric) {
    const out = [];
    for (const r of tr.rows) {
      let cur = { from: r, to: r, rows: [r], cost: r.cost, gain: unitGain(r, metric) };
      while (out.length) {
        const last = out[out.length - 1];
        const rateLast = last.gain > 0 ? last.cost / last.gain : Infinity, rateCur = cur.gain > 0 ? cur.cost / cur.gain : Infinity;
        if (rateLast < rateCur) break;
        out.pop();
        cur = { from: last.from, to: cur.to, rows: last.rows.concat(cur.rows), cost: last.cost + cur.cost, gain: last.gain + cur.gain };
      }
      out.push(cur);
    }
    for (const x of out) { x.rate = x.gain > 0 ? x.cost / x.gain : Infinity; x.piece = tr.piece; x.slot = tr.slot; }
    return out.filter((x) => isFinite(x.rate));
  }

  /* Everything worth buying at `lam` Kinah for one unit (1% damage, or 100 Combat Power), piece by piece */
  function plan(tracks, lam, metric) {
    const picks = [], all = [];
    let cost = 0, gain = 0, cp = 0;
    for (const tr of tracks) {
      const ss = stretches(tr, metric);
      let stop = null, next = null;
      for (const x of ss) { all.push(x); if (x.rate <= lam && !next) stop = x; else if (!next) next = x; }
      const last = stop ? stop.to : null;
      if (last) { cost += last.sumCost; gain += last.sumGain; cp += last.sumCp; }
      picks.push({ track: tr, stop, next, last, stretches: ss });
    }
    all.sort((a, b) => a.rate - b.rate);
    return { picks, ladder: all, cost, gain, cp };
  }

  /* ---------- Soul Binding: one Sync ---------- */
  /* Each pool: [stat key in Damage Math or null, name, weight, low, high] at item level 94. Weights sum to 100 and a
     stat's chance on one Sync is 0.8 x weight %, because one roll in five is a +1 skill line (bracelets roll none).
     Ranges marked `e` are not read: Critical Hit is taken as 1.5 x the piece's Attack range (the ratio rings show),
     and a guard's unread lines as 0.8 x the weapon's. */
  const e = true;
  const W = (k, name, w, lo, hi, est) => ({ k, name, w, lo: lo || 0, hi: hi || 0, est: !!est });
  const armour = (atkLo, atkHi, extras) => [W('atk', 'Attack', 4, atkLo, atkHi), W('critHit', 'Critical Hit', 5, Math.round(atkLo * 1.5), Math.round(atkHi * 1.5), e)].concat(extras);
  const POOLS = {
    weapon: [W('db', 'Damage Boost', 2, 5.95, 6.91), W('combatSpeed', 'Combat Speed', 4, 10.63, 12.29), W('wdb', 'Weapon Damage Boost', 4, 7.87, 9.12),
      W('might', 'Might', 6, 21, 31), W('multiHit', 'Multi-hit Chance', 6, 7.87, 9.12), W('atk', 'Attack', 7, 36, 48), W('precision', 'Precision', 7, 21, 31, e),
      W('critHit', 'Critical Hit', 7, 54, 72, e), W('flatPos', 'Back or Front Attack, your side', 7, 79, 97), W('flatCrit', 'Critical Attack', 8, 79, 97)],
    guard: [W('db', 'Damage Boost', 2, 4.76, 5.54), W('combatSpeed', 'Combat Speed', 4, 8.26, 9.57), W('wdb', 'Weapon Damage Boost', 4, 6.3, 7.32),
      W('might', 'Might', 6, 16, 25), W('multiHit', 'Multi-hit Chance', 6, 6.3, 7.3, e), W('atk', 'Attack', 7, 29, 38, e), W('precision', 'Precision', 7, 16, 25, e),
      W('critHit', 'Critical Hit', 7, 43, 58, e), W('flatPos', 'Back or Front Attack, your side', 7, 63, 78, e), W('flatCrit', 'Critical Attack', 8, 63, 78, e)],
    helm: armour(18, 28, [W('dbl', 'Double Chance', 1.2, 1.75, 2.08), W('atkInc', 'Attack Increase', 1.2, 1.75, 2.08)]),
    shoulders: armour(14, 23, [W('critDmg', 'Critical Damage Boost', 3, 10.5, 12.15), W('dbl', 'Double Chance', 1.2, 1.4, 1.68)]),
    chest: armour(22, 32, [W('db', 'Damage Boost', 3, 5.35, 6.22), W('perfect', 'Perfect Chance', 1.2, 4.72, 5.5)]),
    gloves: armour(12, 21, [W('combatSpeed', 'Combat Speed', 3, 5.9, 6.86), W('perfect', 'Perfect Chance', 1.2, 2.75, 3.23)]),
    legs: armour(20, 30, [W('perfect', 'Perfect Chance', 1.2, 4.33, 5.05), W('atkInc', 'Attack Increase', 1.2, 1.92, 2.28)]),
    boots: armour(16, 25, [W('perfect', 'Perfect Chance', 1.2, 3.54, 4.14)]),
    cloak: armour(14, 23, [W('dbl', 'Double Chance', 1.2, 1.4, 1.68), W('atkInc', 'Attack Increase', 1.2, 1.4, 1.68)]),
    necklace: [W('combatSpeed', 'Combat Speed', 2, 3.54, 4.14), W('might', 'Might', 2, 10, 19), W('precision', 'Precision', 2, 10, 19), W('atk', 'Attack', 6, 25, 36), W('critHit', 'Critical Hit', 6, 38, 54, e)],
    earrings: [W('might', 'Might', 2, 8, 16), W('precision', 'Precision', 2, 8, 16), W('atk', 'Attack', 6, 22, 32), W('critHit', 'Critical Hit', 6, 33, 48, e)],
    ring: [W('might', 'Might', 2, 6, 14), W('precision', 'Precision', 2, 6, 14), W('atk', 'Attack', 6, 17, 27), W('critHit', 'Critical Hit', 6, 27, 38)],
    // eight deity stats at 12.5 each; Damage Math prices six of them. Ranges are the item level 86 ones and do not scale.
    bracelet: [W('time', 'Time [Siel]', 12.5, 7, 15), W('wisdom', 'Wisdom [Lumiel]', 12.5, 7, 15), W('destruction', 'Destruction [Zikel]', 12.5, 7, 15), W('death', 'Death [Triniel]', 12.5, 7, 15),
      W('illusion', 'Illusion [Kaisinel]', 12.5, 7, 15), W('justice', 'Justice [Nezekan]', 12.5, 7, 15)]
  };
  const POOL_NAMES = { weapon: 'Weapon', guard: 'Guard', helm: 'Helm', shoulders: 'Pauldrons', chest: 'Breastplate', gloves: 'Gloves', legs: 'Greaves',
    boots: 'Boots', cloak: 'Cloak', necklace: 'Necklace', earrings: 'Earrings', ring: 'Ring', bracelet: 'Bracelet' };
  // line ranges against item level 94: 78 and 102 are read (weapon lines), 86 sits between
  const TIER = { 78: 0.916, 86: 0.958, 94: 1, 102: 1.055 };
  // below 78 nothing is read: the same slope carried down (0.874 at 70, 0.832 at 62)
  const tierOf = (ilvl) => TIER[ilvl] || (ilvl < 78 ? 0.916 - 0.042 * (78 - ilvl) / 8 : 1);
  const PCT = { db: 1, combatSpeed: 1, wdb: 1, multiHit: 1, dbl: 1, atkInc: 1, critDmg: 1, perfect: 1 };

  /* every outcome of one Sync on a slot: lines at the top of their range (what a piece bound to 100% reads).
     opts: { tier, skill: damage a +1 skill line is worth, as a fraction } */
  function syncOutcomes(A2, s, p, pool, opts) {
    const o = opts || {}, f = pool === 'bracelet' ? 1 : tierOf(Number(o.tier) || 94), share = pool === 'bracelet' ? 1 : 0.8;
    const base = A2.dmg(s, p), out = [];
    let used = 0;
    for (const ln of POOLS[pool]) {
      const hi = PCT[ln.k] ? Math.round(ln.hi * f * 100) / 100 : Math.round(ln.hi * f);
      const lo = PCT[ln.k] ? Math.round(ln.lo * f * 100) / 100 : Math.round(ln.lo * f);
      const prob = share * ln.w / 100; used += prob;
      out.push({ k: ln.k, label: ln.name, lo, hi, unit: PCT[ln.k] ? '%' : '', prob, est: ln.est, gain: A2.gain1(s, p, ln.k, hi, base), gainLo: A2.gain1(s, p, ln.k, lo, base) });
    }
    if (share < 1) { out.push({ k: null, skill: true, label: '+1 to a skill', prob: 1 - share, gain: Math.max(0, Number(o.skill) || 0), gainLo: Math.max(0, Number(o.skill) || 0) }); used += 1 - share; }
    out.push({ k: null, label: 'A line that adds no damage', prob: Math.max(0, 1 - used), gain: 0, gainLo: 0 });
    return out.sort((a, b) => b.gain - a.gain);
  }

  /* "Keep syncing until the line is worth at least this" for every sensible bar. `held` is what the line you give up
     is worth (a fraction); a Sync replaces it whatever lands. */
  function syncRules(outcomes, cost, held) {
    const h = Math.max(0, Number(held) || 0);
    const levels = [...new Set(outcomes.filter((x) => x.gain > h + 1e-12).map((x) => x.gain))].sort((a, b) => b - a);
    return levels.map((th) => {
      const acc = outcomes.filter((x) => x.gain >= th - 1e-15);
      const pAcc = acc.reduce((a, x) => a + x.prob, 0);
      const eGain = acc.reduce((a, x) => a + x.prob * x.gain, 0) / pAcc - h;
      const syncs = 1 / pAcc, kinah = syncs * cost;
      return { threshold: th, accept: acc, pAcc, eGain, syncs, kinah, rate: eGain > 0 ? kinah / (eGain * 100) : Infinity };
    });
  }
  /* the rule that leaves the most behind when 1% damage is worth `lam` Kinah to you; null when none pays */
  function bestSync(rules, lam) {
    let best = null;
    for (const r of rules) { const net = r.eGain * 100 * lam - r.kinah; if (net > 0 && (!best || net > best.net)) best = Object.assign({ net }, r); }
    return best;
  }
  const cheapestSync = (rules) => rules.reduce((b, r) => (!b || r.rate < b.rate ? r : b), null);

  /* NC's name for a Soul Binding line -> Damage Math's stat. A line with any other name is counted as no damage.
     Front and Back Attack are both taken as the side you fight from. */
  const LINE_KEYS = { 'attack': 'atk', 'critical hit': 'critHit', 'damage boost': 'db', 'combat speed': 'combatSpeed', 'weapon damage boost': 'wdb',
    'might': 'might', 'precision': 'precision', 'multi-hit chance': 'multiHit', 'front attack': 'flatPos', 'back attack': 'flatPos',
    'critical attack': 'flatCrit', 'double chance': 'dbl', 'attack increase': 'atkInc', 'critical damage boost': 'critDmg', 'perfect chance': 'perfect',
    'time [siel]': 'time', 'wisdom [lumiel]': 'wisdom', 'destruction [zikel]': 'destruction', 'death [triniel]': 'death',
    'illusion [kaisinel]': 'illusion', 'justice [nezekan]': 'justice' };

  /* The Sync plan for one piece: which line to give up, where to set the bar, and a rough rating of how much it
     matters. o: { tier (the piece's item level), skill, cost (Kinah a Sync), lam (Kinah you pay for 1% damage),
     lines: [{ name, value }] as the lookup read them, or null when the piece was set by hand,
     held: what the line you give up is worth (a fraction), used only when lines is null }.
     The line to give up is the stat line worth least. Like the lines a Sync can land, it counts at the top of its
     range (what it reads at 100% Soul Binding) when the slot's list holds it, so like is weighed against like.
     +1 skill lines are never offered up: the page cannot price them.
     No piece read so far holds the same stat twice, so the stats on the lines you keep are taken off the list and
     the rest share their chance.
     urgency: 'high' when the best bar costs half your price or less for 1%, 'medium' when a bar pays at your price,
     'low' when the cheapest bar costs up to four times your price, 'none' past that or when nothing on the list
     beats what you hold. */
  function syncAdvice(A2, s, p, pool, o) {
    let outs = syncOutcomes(A2, s, p, pool, { tier: o.tier, skill: o.skill });
    const base = A2.dmg(s, p), known = Array.isArray(o.lines);
    let give = null;
    const mine = !known ? [] : o.lines.map((ln) => {
      const key = LINE_KEYS[String(ln.name || '').trim().toLowerCase()] || null, v = Number(ln.value) || 0;
      const top = key && outs.find((x) => x.k === key);
      const now = key ? A2.gain1(s, p, key, v, base) : 0;
      return { name: ln.name, value: ln.value, key, gain: Math.max(0, top ? Math.max(top.gain, now) : now) };
    });
    for (const ln of mine) if (!give || ln.gain < give.gain) give = ln;
    if (give) {
      const kept = new Set(mine.filter((ln) => ln !== give && ln.key).map((ln) => ln.key));
      const gone = outs.filter((x) => x.k && kept.has(x.k)).reduce((a, x) => a + x.prob, 0);
      const stats = outs.filter((x) => !x.skill).reduce((a, x) => a + x.prob, 0);
      if (gone > 0 && stats - gone > 1e-9) outs = outs.filter((x) => !(x.k && kept.has(x.k))).map((x) => (x.skill ? x : Object.assign({}, x, { prob: x.prob * stats / (stats - gone) })));
    }
    if (known && !give) return { known, give: null, held: 0, outs, rules: [], best: null, cheapest: null, pick: null, urgency: 'none' };
    const held = known ? give.gain : Math.max(0, Number(o.held) || 0);
    const rules = syncRules(outs, o.cost, held);
    const best = bestSync(rules, o.lam), cheapest = cheapestSync(rules);
    const urgency = best ? (best.rate <= o.lam / 2 ? 'high' : 'medium') : cheapest && cheapest.rate <= 4 * o.lam ? 'low' : 'none';
    return { known, give, held, outs, rules, best, cheapest, pick: best || cheapest, urgency };
  }

  // Raising a Unique piece's Soul Binding Rate to 100%: ten Binds
  const BIND_STEPS = [[30000, 10], [42000, 12], [59000, 16], [83000, 21], [117000, 27], [164000, 36], [230000, 46], [322000, 60], [451000, 78], [632000, 102]];

  const api = { ILVLS, ENH_ODDS, AMP_ODDS, ENH_COST, AMP_COST, GAINS, SLOTS, SLOT, CPW, POOLS, POOL_NAMES, TIER, tierOf, LINE_KEYS, BIND_STEPS,
    tries, enhOdds, ampCap, table, nearestIlvl, piece, steps, attemptCost, track, stretches, plan, syncOutcomes, syncRules, bestSync, cheapestSync, syncAdvice };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2K = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
