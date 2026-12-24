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

  /* Season 2 (16 December 2026): item level 98 is the tier 4 Unique drop (Afflicted Bakarma), 110 the Heroic drop
     (Ancient Spirit), 118 and 126 the crafted Heroic rungs (Noble and Splendent Noble Dragon Lord). A Heroic piece
     Enhances to +20 and then Amplifies five times; NC's lookup shows both caps. One level number runs through both
     grades: 16 is Amplify 1 on a Unique piece and +16 on a Heroic one, which is also how a Superior Transfer or a
     Transfer craft carries levels over (NC's patch notes: Unique Amplify 5 becomes Heroic +20, Amplify 1 becomes +16). */
  const ILVLS = [62, 70, 78, 86, 94, 98, 102, 110, 118, 126];
  const RUNG_ILVL = [62, 70, 78, 86, 94, 102, 118, 126]; // the crafted ladder, one rung each
  const HEROIC_FROM = 110;
  const isHeroic = (ilvl) => Number(ilvl) >= HEROIC_FROM;
  const enhMax = (ilvl) => (isHeroic(ilvl) ? 20 : 15);

  /* ---------- chances ---------- */
  // [chance, added to the next try after each fail]. A fail keeps the level and the piece.
  // +16 to +20 exist on Heroic gear only. ASSUMED from the Asian release's table as Aion 2 Maps' Enhancement calculator
  // carries it (5, 4, 3, 2, 1%, each fail adds 2%); nobody has published the Global client's Season 2 odds yet.
  const ENH_ODDS = { 11: [0.65, 0.05], 12: [0.50, 0.05], 13: [0.35, 0.05], 14: [0.25, 0.05], 15: [0.20, 0.05],
    16: [0.05, 0.02], 17: [0.04, 0.02], 18: [0.03, 0.02], 19: [0.02, 0.02], 20: [0.01, 0.02] };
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
    // item level 36 (the Wisdom and Fantasy sets): charted only as the piece you Enhance and then Transfer (goldPlan)
    36: [[4500, 180], [6500, 260], [11800, 470], [18000, 720], [25300, 1010], [33300, 1330], [42000, 1670], [51000, 2040], [61000, 2430], [72000, 2850], [127000, 3290], [188000, 3750], [302000, 4220], [480000, 4720], [660000, 5230]],
    62: [[7750, 310], [11000, 440], [20300, 810], [31000, 1240], [44000, 1740], [57000, 2280], [72000, 2880], [88000, 3510], [105000, 4190], [123000, 4910], [218000, 5660], [330000, 6450], [520000, 7270], [820000, 8120], [1130000, 9010]],
    70: [[8750, 350], [12500, 500], [22800, 910], [35000, 1400], [49000, 1960], [65000, 2580], [82000, 3250], [99000, 3960], [119000, 4730], [139000, 5540], [246000, 6390], [370000, 7280], [590000, 8210], [920000, 9170], [1280000, 10170]],
    78: [[9750, 390], [14000, 560], [25500, 1020], [39000, 1560], [55000, 2190], [72000, 2870], [91000, 3620], [111000, 4420], [132000, 5270], [155000, 6170], [274000, 7120], [410000, 8110], [660000, 9150], [1030000, 10220], [1420000, 11330]],
    86: [[10800, 430], [15300, 610], [28000, 1120], [43000, 1720], [61000, 2410], [79000, 3160], [100000, 3990], [122000, 4870], [146000, 5810], [170000, 6800], [310000, 7850], [450000, 8940], [720000, 10080], [1130000, 11270], [1570000, 12500]],
    94: [[11800, 470], [16800, 670], [30800, 1230], [47000, 1880], [66000, 2630], [87000, 3460], [109000, 4360], [133000, 5320], [159000, 6350], [186000, 7440], [330000, 8580], [490000, 9770], [790000, 11020], [1240000, 12320], [1710000, 13660]],
    102: [[12800, 510], [18300, 730], [33300, 1330], [51000, 2040], [72000, 2860], [94000, 3750], [119000, 4730], [145000, 5770], [173000, 6890], [202000, 8070], [360000, 9310], [540000, 10610], [860000, 11960], [1340000, 13360], [1860000, 14820]],
    // item level 98: the Asian release's row (Aion 2 Maps), which matches Global at every item level both list
    98: [[12300, 490], [17500, 700], [32000, 1280], [49000, 1960], [69000, 2740], [91000, 3610], [114000, 4540], [139000, 5550], [166000, 6620], [194000, 7750], [350000, 8940], [510000, 10190], [830000, 11490], [1290000, 12840], [1780000, 14240]],
    // Heroic item levels: a straight line through the Asian rows either side (108 and 112, 114 and 128). The same sum
    // lands on Global's 102 row exactly. A try at +16 to +20 costs what a +15 try does there (ENH_HIGH below).
    110: [[13800, 550], [19600, 780], [35900, 1440], [55000, 2200], [77500, 3080], [102000, 4040], [128000, 5100], [156000, 6220], [186000, 7420], [222000, 8700], [390000, 10040], [580000, 11440], [925000, 12900], [1440000, 14410], [2000000, 15980]],
    118: [[14800, 590], [21000, 840], [38600, 1540], [59000, 2360], [82900, 3300], [109000, 4340], [137000, 5470], [168000, 6680], [200000, 7970], [239000, 9330], [414000, 10770], [620000, 12270], [994000, 13830], [1550000, 15460], [2140000, 17140]],
    126: [[15800, 630], [22400, 900], [41200, 1640], [63000, 2520], [88600, 3520], [116000, 4640], [147000, 5840], [179000, 7140], [213000, 8510], [256000, 9960], [443000, 11500], [660000, 13100], [1060000, 14770], [1650000, 16510], [2290000, 18310]]
  };
  for (const il of ILVLS) if (isHeroic(il)) for (let n = 16; n <= 20; n++) ENH_COST[il].push(ENH_COST[il][14].concat());
  const COST_EST = { 110: true, 118: true, 126: true };
  // Amplify 1 to 5, the same for every slot and item level: [Kinah, Amplify Stone (Unique)]. A Heroic piece takes
  // Amplify Stone (Heroic) instead (NC's patch notes; two Unique stones transmute into one). ASSUMED: the same Kinah,
  // stone count and chances as Unique.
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
        102: { enh: cum(rep(11, 6).concat(rep(12, 9))), amp: [14, 28, 43, 58, 73] },
        // Heroic, read 2026-12-17 on a Noble and a Splendent Noble Dragon Lord Longsword: 20 Enhance levels
        118: { enh: cum(rep(14, 15).concat(rep(15, 5))), amp: [16, 33, 50, 67, 84] },
        126: { enh: cum(rep(15, 16).concat(rep(16, 4))), amp: [18, 36, 54, 72, 90] }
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
      // 102 read on a Splendent Wise Dragon Lord Breastplate, 110 (Heroic) on Ancient Spirit pieces, 2026-12-17
      def: { 86: { enh: cum(rep(25, 15)), amp: [25, 50, 75, 100, 125] }, 102: { enh: cum(rep(29, 5).concat(rep(30, 10))), amp: [29, 59, 89, 119, 149] },
        110: { enh: cum(rep(32, 20)), amp: [32, 64, 96, 128, 160] } },
      hp: { 86: { enh: cum(rep(20, 11).concat(rep(21, 4))), amp: [25, 50, 75, 100, 125] }, 102: { enh: cum(rep(24, 15)), amp: [29, 59, 89, 119, 149] },
        110: { enh: cum(rep(25, 3).concat(rep(26, 17))), amp: [32, 64, 96, 128, 160] } },
      ampDb: 0
    }
  };
  // a bracelet enhances like jewellery, but its Amplify adds 0.5% HP increase and 0.5% Damage Tolerance a level, as
  // armour's does, where jewellery adds Damage Boost (NC's lookup on Ludra's Bracelet; the analyzer prices an Amplify
  // level on one at 282 for a 290,000 character, 100 of it these two)
  GAINS.bracelet = { atk: GAINS.jewel.atk, def: GAINS.jewel.def, ampDb: 0 };
  const ampTol = (fam) => fam === 'armour' || fam === 'bracelet';

  /* a running-total table for any item level: read where it was read, else a straight line through the two nearest
     item levels that were (rounded to whole points) */
  function table(fam, stat, ilvl) {
    const t = GAINS[fam] && GAINS[fam][stat], E = enhMax(ilvl);
    if (!t) return { enh: rep(0, E), amp: rep(0, 5), est: false };
    // a Unique table carried past +15 (to sit beside a Heroic one) keeps its last step
    const grow = (a, n) => { const out = a.concat(); while (out.length < n) out.push(out[out.length - 1] + (out[out.length - 1] - (out[out.length - 2] || 0))); return out.slice(0, n); };
    if (t[ilvl]) return { enh: grow(t[ilvl].enh, E), amp: t[ilvl].amp.concat(), est: false };
    const known = Object.keys(t).map(Number).sort((a, b) => a - b);
    if (known.length === 1) { const k = known[0], f = ilvl / k; return { enh: grow(t[k].enh, E).map((v) => Math.round(v * f)), amp: t[k].amp.map((v) => Math.round(v * f)), est: true }; }
    let lo = known[0], hi = known[1];
    for (let i = 1; i < known.length; i++) if (known[i - 1] <= ilvl || i === 1) { lo = known[i - 1]; hi = known[i]; }
    const f = (ilvl - lo) / (hi - lo);
    const mix = (a, b) => Math.max(0, Math.round(a + (b - a) * f));
    // an item level whose Amplify stops early still needs a figure for every level of the line through it
    const ext = (a) => grow(a, 5);
    const A = ext(t[lo].amp), B = ext(t[hi].amp), a = grow(t[lo].enh, E), b = grow(t[hi].enh, E);
    return { enh: a.map((v, i) => mix(v, b[i])), amp: A.map((v, i) => mix(v, B[i])), est: true };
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

  /* a piece as the page holds it: { slot, ilvl, enh 0-15 (0-20 when Heroic), amp 0-cap, cap } */
  function piece(slot, o) {
    o = o || {};
    const ilvl = ILVLS.indexOf(Number(o.ilvl)) >= 0 ? Number(o.ilvl) : 86;
    const cap = Math.max(0, Math.min(5, o.cap == null ? ampCap(ilvl) : Math.round(Number(o.cap) || 0))), E = enhMax(ilvl);
    const enh = Math.max(0, Math.min(E, Math.round(Number(o.enh) || 0)));
    const amp = enh < E ? 0 : Math.max(0, Math.min(cap, Math.round(Number(o.amp) || 0)));
    return { slot, ilvl, enh, amp, cap, name: o.name || '' };
  }

  /* Combat Power. NCSOFT publishes no formula; this is what Aion 2 Maps' Build Analyzer shows, READ 2026-12-15 on 30
     public characters from 40,000 to 408,000 (all eight classes: its Stats tab) and on 12 of them line by line (its
     Sync tab, which prices every line a slot can roll). The shape that fits all of them:

       offence = 10 x E x (1 + Attack increase) x M
       E = Attack + Attack Bonus + about 0.46 x Max Attack + part of PvE and Boss Attack + a base near 230
       M = 1 + Combat Speed + Double Chance + 0.645 Damage Boost + 0.66 PvE Damage Boost + 0.31 Boss Damage Boost
             + 0.6 Weapon Damage Boost + 0.3 Critical Damage Boost + 0.3 Front or Back Damage Boost
             + 0.26 Multi-hit + 0.2 Perfect                                   (each as a fraction: 10% = 0.1)

     So a point of Attack is worth 10 x (1 + Attack increase) x M, and 1% of anything inside M is worth its
     coefficient x E x (1 + Attack increase) / 10. With the character's own numbers this gives Attack's figure to
     about 1% on all 30. Outside that product sits a list of flat stats that read the same on every character:
     Cooldown Reduction and Move Speed 300 for 1%, Penetration 2 a point, Front and Back Attack 5, MP 0.256,
     Critical Hit Resist 1.05, Evasion 0.8, Block 0.85, Double Resist 88 and Perfect Resist 19.7 for 1%.
     Min Attack, Power Shard stats, Intelligence, Willpower, Flight Power, Status Effect stats and Multi-hit Resist
     add nothing. Defence looks like a second product of the same kind (Defense, Defense increase, the Tolerances).

     The page knows only the character's total Combat Power, not E and M, so tune(cp) uses straight lines fitted to
     those characters. Typical miss 7% (Attack) to 10% (Attack increase), worst 15 to 25%: two characters at one
     Combat Power differ by that much, and one at 408,000 read like a 215,000 one (most of its total sits in
     titles, pets and the rest, which add little to E). Main and Pantheon stats are sums of their two effects at
     0.1% a point: Might is a tenth of 1% Attack increase, Wisdom a tenth of 1% Double plus 15, and so on.
     GUESSED (CPL_GUESS): Time and Space only. No slot the Sync tab prices can roll them, so they are built from
     the same rule (Time = a tenth of 1% Combat Speed and of 1% Double Resist). With no figure typed the weights
     are those of a character at 172,000. */
  const CPW = { atk: 0, db: 0, def: 0, hp: 0, armourAmp: 0 };
  const CPL_GUESS = { time: true, space: true };
  const CPL = {};
  function tune(cp) {
    const k = Number(cp) > 0 ? Number(cp) / 1000 : 172;
    const spd = 20 + 1.57 * k;                       // 1% Combat Speed or Double Chance: E x (1 + Attack increase) / 10
    const inc = Math.max(20, 3.15 * k - 59);         // 1% Attack increase: E x M / 10
    const defInc = Math.max(15, 0.6 * k - 19.5);     // 1% Defense increase
    const tol = Math.min(190, 51 + 0.495 * k);       // 1% Damage Tolerance (all, weapon or PvE): none read above 188 (a 297,000 Ranger, 2026-12-21)
    const critInc = 28 + 0.17 * k, con = 1.94 + 0.0049 * k, endure = 13.3 + 0.12 * k, resto = 6.3 + 0.062 * k;
    const precision = 6.8 + 0.0177 * k;
    Object.assign(CPL, {
      atk: 8.1 + 0.074 * k, pveAtk: 9.4 + 0.036 * k, bossAtk: 4.4 + 0.017 * k, maxAtk: 3.9 + 0.037 * k,
      combatSpeed: spd, dbl: spd, db: 0.645 * spd, pveDb: 0.66 * spd, bossDb: 0.31 * spd, wdb: 0.6 * spd, critDmg: 0.3 * spd,
      posDb: 0.3 * spd, multiHit: 0.26 * spd, perfect: 0.2 * spd,
      atkInc: inc, might: inc / 10, destruction: inc / 10 + 2, wisdom: spd / 10 + 15, time: spd / 10 + 8.8, illusion: 31.5,
      death: critInc / 10 + 2, justice: defInc / 10 + 0.02 * spd, life: con + resto / 10, destiny: 0.7 + endure / 10,
      freedom: precision - critInc / 10 + 0.1, space: 30.5,
      critHit: 7 + 0.004 * k, critInc, flatCrit: 5.1 + 0.0014 * k, flatPos: 5, flatPosCrit: 3, acc: 5.86 + 0.0041 * k, precision,
      pen: 2, cdr: 300, moveSpeed: 300,
      def: 0.19 + 0.00335 * k, defInc, tol, critTol: tol / 2, bossTol: 0.67 * tol, hp: 0.164 + 0.00016 * k, con, dex: 0.7, mp: 0.256,
      critResist: 1.05, evasion: 0.8, block: 0.85, posDef: 0.107, hpRegen: 0.13, mpRegen: 0.5, dblResist: 88, perfectResist: 19.7,
      endure, resto, endurePen: 14.8, pveDef: 0.2, bossDef: 0.1,
      // Sync lines under their own keys: Front and Back Attack are separate lines, Weapon Damage Tolerance reads as
      // Damage Tolerance (179 for 1% at 290,000), the three positional Defenses read alike (0.107 a point)
      flatFront: 5, flatBack: 5, wTol: tol, frontDef: 0.107, backDef: 0.107, critDef: 0.107,
      hpInc: 10 * con, // 1% HP increase is ten points of Constitution's HP half: an armour Amplify line reads 32 at 297,000
      // small stats titles and the Belt carry, READ 2026-12-21 as "for owning it" on titles a 297,000 Ranger lacks:
      // Stamina +100 adds 100, Block Penetration +5 adds 20, HP Potion Recovery increase +1.5% adds 25 (+1%: 17),
      // HP Potion Recovery +4 adds 3. Flat on the one character read.
      stamina: 1, blockPen: 4, potionInc: 16.7, potion: 1
    });
    CPW.atk = CPL.atk; CPW.db = CPL.db; CPW.def = CPL.def; CPW.hp = CPL.hp;
    CPW.armourAmp = 0.5 * tol + 5 * con; // an armour Amplify level: 0.5% Damage Tolerance and 0.5% HP increase
    return CPW;
  }
  tune(0);
  const lineCp = (k, v) => (CPL[k] || 0) * v;

  /* every step still open on a piece, in order */
  function steps(pc) {
    const s = SLOT[pc.slot], fam = s.fam;
    const atk = table(fam, 'atk', pc.ilvl), def = table(fam, 'def', pc.ilvl), hp = table(fam, 'hp', pc.ilvl);
    const est = atk.est || def.est || hp.est;
    const E = enhMax(pc.ilvl), hero = isHeroic(pc.ilvl);
    const at = (t, level) => (level <= 0 ? 0 : level <= E ? t.enh[level - 1] : t.enh[E - 1] + t.amp[level - E - 1]);
    const out = [];
    for (let lv = pc.enh + pc.amp + 1; lv <= E + pc.cap; lv++) {
      const isAmp = lv > E, n = isAmp ? lv - E : lv;
      const [p, add] = isAmp ? AMP_ODDS[n - 1] : enhOdds(n);
      const [kinah, stones] = isAmp ? AMP_COST[n - 1] : ENH_COST[pc.ilvl][n - 1];
      const d = {
        atk: at(atk, lv) - at(atk, lv - 1), def: at(def, lv) - at(def, lv - 1), hp: at(hp, lv) - at(hp, lv - 1),
        db: isAmp ? GAINS[fam].ampDb : 0
      };
      const t = tries(p, add);
      out.push({ level: lv, amp: isAmp, n, label: isAmp ? 'Amplify ' + n : '+' + n, chance: p, pity: add, tries: t.mean, maxTries: t.max,
        kinah, stones, stone: isAmp ? (hero ? 'ampH' : 'amp') : 'enh', d, est, guess: hero && (isAmp || n > 15), costEst: !isAmp && !!COST_EST[pc.ilvl],
        cp: d.atk * CPW.atk + d.db * CPW.db + d.def * CPW.def + d.hp * CPW.hp + (isAmp && ampTol(fam) ? CPW.armourAmp : 0) });
    }
    return out;
  }

  /* prices: { enh: Kinah an Enhance Stone is worth to you, amp: Kinah for one Amplify Stone (Unique), ampH: for one
     Amplify Stone (Heroic) } */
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
  /* Each pool: [stat key, name, weight, low, high] at item level 86 (94 reads the same). Weights sum to 100 and a
     stat's chance on one Sync is 0.8 x weight %, because one roll in five is a +1 skill line (bracelets roll none).
     READ 2026-12-17 from Aion 2 Maps' Build Analyzer, whose Sync tab lists every line a slot can draw with the client's
     weight and the value it reaches at 100% Soul Binding, on three Nezekan Rangers (weapons at item level 70 and 102,
     guards and accessories at 86 and 102, armour at 86). Its stat-lines guide gives the same odds from the datamine.
     Every line is listed, the ones that add no Combat Power too: a piece cannot hold a stat twice, so each line a
     piece holds changes the odds of the rest. Ranges marked `e` have a read top and an ESTIMATED low (0.865 of the
     top for a percent line, 0.72 for a flat one, the ratios the read ranges show). Front and Back Attack are two
     lines; the damage model takes either as the side you fight from. */
  const e = true;
  const W = (k, name, w, lo, hi, est) => ({ k, name, w, lo: lo || 0, hi: hi || 0, est: !!est });
  const POOLS = {
    weapon: [W('acc', 'Accuracy', 8, 67, 93, e), W('flatCrit', 'Critical Attack', 8, 79, 97), W('hp', 'HP', 8, 284, 395, e), W('mp', 'MP', 8, 144, 200, e), W('atk', 'Attack', 7, 36, 48), W('flatBack', 'Back Attack', 7, 79, 97), W('block', 'Block', 7, 42, 59, e), W('critHit', 'Critical Hit', 7, 54, 72, e), W('flatFront', 'Front Attack', 7, 79, 97), W('precision', 'Precision', 7, 21, 31, e), W('might', 'Might', 6, 21, 31), W('multiHit', 'Multi-hit Chance', 6, 7.87, 9.12), W('combatSpeed', 'Combat Speed', 4, 10.63, 12.29), W('statusHit', 'Status Effect Chance', 4, 20.95, 24.22, e), W('wdb', 'Weapon Damage Boost', 4, 7.87, 9.12), W('db', 'Damage Boost', 2, 5.95, 6.91)],
    guard: [W('acc', 'Accuracy', 8, 55, 76, e), W('flatCrit', 'Critical Attack', 8, 64, 79, e), W('hp', 'HP', 8, 229, 318, e), W('mp', 'MP', 8, 116, 161, e), W('atk', 'Attack', 7, 31, 41, e), W('flatBack', 'Back Attack', 7, 64, 79, e), W('block', 'Block', 7, 35, 48, e), W('critHit', 'Critical Hit', 7, 43, 58, e), W('flatFront', 'Front Attack', 7, 64, 79, e), W('precision', 'Precision', 7, 16, 25, e), W('might', 'Might', 6, 16, 25), W('multiHit', 'Multi-hit Chance', 6, 6.32, 7.32, e), W('combatSpeed', 'Combat Speed', 4, 8.26, 9.57), W('statusHit', 'Status Effect Chance', 4, 16.77, 19.39, e), W('wdb', 'Weapon Damage Boost', 4, 6.3, 7.32), W('db', 'Damage Boost', 2, 4.76, 5.54)],
    helm: [W('block', 'Block', 6, 23, 32, e), W('critDef', 'Critical Damage Defense', 6, 191, 265, e), W('critResist', 'Critical Hit Resist', 6, 37, 52, e), W('hp', 'HP', 6, 144, 200, e), W('mp', 'MP', 6, 75, 104, e), W('hpRegen', 'Natural HP Regen', 6, 37, 52, e), W('mpRegen', 'Natural MP Regen', 6, 22, 30, e), W('acc', 'Accuracy', 5, 36, 50, e), W('backDef', 'Back Defense', 5, 191, 265, e), W('critHit', 'Critical Hit', 5, 25, 39, e), W('def', 'Defense', 5, 186, 258, e), W('evasion', 'Evasion', 5, 22, 31, e), W('frontDef', 'Front Defense', 5, 191, 265, e), W('atk', 'Attack', 4, 18, 28), W('con', 'Constitution', 4, 18, 25, e), W('dex', 'Dexterity', 4, 14, 19, e), W('will', 'Willpower', 4, 14, 19, e), W('heal', 'Incoming Heal', 3, 15.73, 18.18, e), W('statusResist', 'Status Effect Resist', 3, 5.65, 6.53, e), W('atkInc', 'Attack Increase', 1.2, 1.75, 2.08), W('dbl', 'Double Chance', 1.2, 1.75, 2.08), W('endure', 'Endurance', 1.2, 2.66, 3.08, e), W('perfectResist', 'Perfect Resist', 1.2, 3.32, 3.84, e), W('wTol', 'Weapon Damage Tolerance', 1.2, 6.33, 7.32, e)],
    shoulders: [W('block', 'Block', 6, 20, 28, e), W('critDef', 'Critical Damage Defense', 6, 153, 213, e), W('critResist', 'Critical Hit Resist', 6, 31, 43, e), W('hp', 'HP', 6, 117, 162, e), W('mp', 'MP', 6, 60, 84, e), W('hpRegen', 'Natural HP Regen', 6, 31, 43, e), W('mpRegen', 'Natural MP Regen', 6, 18, 25, e), W('acc', 'Accuracy', 5, 30, 42, e), W('backDef', 'Back Defense', 5, 153, 213, e), W('critHit', 'Critical Hit', 5, 19, 32, e), W('def', 'Defense', 5, 150, 208, e), W('evasion', 'Evasion', 5, 19, 27, e), W('frontDef', 'Front Defense', 5, 153, 213, e), W('atk', 'Attack', 4, 14, 23), W('con', 'Constitution', 4, 12, 17, e), W('dex', 'Dexterity', 4, 17, 23, e), W('will', 'Willpower', 4, 20, 28, e), W('critDmg', 'Critical Damage Boost', 3, 10.5, 12.15), W('statusResist', 'Status Effect Resist', 3, 4.54, 5.25, e), W('defInc', 'Defense Increase', 1.2, 2.15, 2.49, e), W('dbl', 'Double Chance', 1.2, 1.4, 1.68), W('endurePen', 'Endurance Penetration', 1.2, 1.63, 1.88, e), W('perfectResist', 'Perfect Resist', 1.2, 2.66, 3.08, e), W('resto', 'Restoration', 1.2, 1.63, 1.88, e)],
    chest: [W('block', 'Block', 6, 27, 38, e), W('critDef', 'Critical Damage Defense', 6, 228, 316, e), W('critResist', 'Critical Hit Resist', 6, 44, 61, e), W('hp', 'HP', 6, 172, 239, e), W('mp', 'MP', 6, 88, 122, e), W('hpRegen', 'Natural HP Regen', 6, 44, 61, e), W('mpRegen', 'Natural MP Regen', 6, 25, 35, e), W('acc', 'Accuracy', 5, 42, 59, e), W('backDef', 'Back Defense', 5, 228, 316, e), W('critHit', 'Critical Hit', 5, 33, 48, e), W('def', 'Defense', 5, 222, 308, e), W('evasion', 'Evasion', 5, 27, 37, e), W('frontDef', 'Front Defense', 5, 228, 316, e), W('atk', 'Attack', 4, 22, 32), W('con', 'Constitution', 4, 20, 28, e), W('dex', 'Dexterity', 4, 14, 20, e), W('will', 'Willpower', 4, 12, 17, e), W('db', 'Damage Boost', 3, 5.35, 6.22), W('statusResist', 'Status Effect Resist', 3, 6.77, 7.83, e), W('defInc', 'Defense Increase', 1.2, 3.19, 3.69, e), W('dblResist', 'Double Resist', 1.2, 3.19, 3.69, e), W('perfect', 'Perfect Chance', 1.2, 4.72, 5.5), W('resto', 'Restoration', 1.2, 2.4, 2.78, e), W('wTol', 'Weapon Damage Tolerance', 1.2, 7.89, 9.12, e)],
    gloves: [W('block', 'Block', 6, 17, 24, e), W('critDef', 'Critical Damage Defense', 6, 135, 188, e), W('critResist', 'Critical Hit Resist', 6, 27, 38, e), W('hp', 'HP', 6, 103, 143, e), W('mp', 'MP', 6, 53, 74, e), W('hpRegen', 'Natural HP Regen', 6, 27, 38, e), W('mpRegen', 'Natural MP Regen', 6, 17, 23, e), W('acc', 'Accuracy', 5, 27, 37, e), W('backDef', 'Back Defense', 5, 135, 188, e), W('critHit', 'Critical Hit', 5, 16, 29, e), W('def', 'Defense', 5, 132, 183, e), W('evasion', 'Evasion', 5, 17, 24, e), W('frontDef', 'Front Defense', 5, 135, 188, e), W('atk', 'Attack', 4, 12, 21), W('con', 'Constitution', 4, 15, 21, e), W('dex', 'Dexterity', 4, 15, 21, e), W('will', 'Willpower', 4, 15, 21, e), W('combatSpeed', 'Combat Speed', 3, 5.9, 6.86), W('statusResist', 'Status Effect Resist', 3, 3.97, 4.59, e), W('defInc', 'Defense Increase', 1.2, 1.88, 2.17, e), W('endurePen', 'Endurance Penetration', 1.2, 1.43, 1.65, e), W('multiResist', 'Multi-hit Resist', 1.2, 2.79, 3.23, e), W('perfect', 'Perfect Chance', 1.2, 2.75, 3.23), W('resto', 'Restoration', 1.2, 1.43, 1.65, e)],
    legs: [W('block', 'Block', 6, 26, 36, e), W('critDef', 'Critical Damage Defense', 6, 210, 291, e), W('critResist', 'Critical Hit Resist', 6, 40, 56, e), W('hp', 'HP', 6, 158, 220, e), W('mp', 'MP', 6, 81, 113, e), W('hpRegen', 'Natural HP Regen', 6, 40, 56, e), W('mpRegen', 'Natural MP Regen', 6, 23, 32, e), W('acc', 'Accuracy', 5, 39, 54, e), W('backDef', 'Back Defense', 5, 210, 291, e), W('critHit', 'Critical Hit', 5, 28, 42, e), W('def', 'Defense', 5, 204, 283, e), W('evasion', 'Evasion', 5, 25, 35, e), W('frontDef', 'Front Defense', 5, 210, 291, e), W('atk', 'Attack', 4, 20, 30), W('con', 'Constitution', 4, 17, 23, e), W('dex', 'Dexterity', 4, 12, 17, e), W('will', 'Willpower', 4, 14, 20, e), W('tol', 'Damage Tolerance', 3, 9.46, 10.94, e), W('statusResist', 'Status Effect Resist', 3, 6.21, 7.18, e), W('atkInc', 'Attack Increase', 1.2, 1.92, 2.28), W('dblResist', 'Double Resist', 1.2, 2.92, 3.38, e), W('endure', 'Endurance', 1.2, 2.92, 3.38, e), W('multiResist', 'Multi-hit Resist', 1.2, 4.37, 5.05, e), W('perfect', 'Perfect Chance', 1.2, 4.33, 5.05)],
    boots: [W('block', 'Block', 6, 22, 30, e), W('critDef', 'Critical Damage Defense', 6, 172, 239, e), W('critResist', 'Critical Hit Resist', 6, 34, 47, e), W('hp', 'HP', 6, 130, 181, e), W('mp', 'MP', 6, 67, 93, e), W('hpRegen', 'Natural HP Regen', 6, 34, 47, e), W('mpRegen', 'Natural MP Regen', 6, 20, 28, e), W('acc', 'Accuracy', 5, 32, 45, e), W('backDef', 'Back Defense', 5, 172, 239, e), W('critHit', 'Critical Hit', 5, 23, 36, e), W('def', 'Defense', 5, 167, 232, e), W('evasion', 'Evasion', 5, 21, 29, e), W('frontDef', 'Front Defense', 5, 172, 239, e), W('atk', 'Attack', 4, 16, 25), W('con', 'Constitution', 4, 14, 20, e), W('dex', 'Dexterity', 4, 20, 28, e), W('will', 'Willpower', 4, 17, 23, e), W('moveSpeed', 'Move Speed', 3, 8.43, 9.73, e), W('statusResist', 'Status Effect Resist', 3, 5.09, 5.89, e), W('defInc', 'Defense Increase', 1.2, 2.4, 2.78, e), W('endurePen', 'Endurance Penetration', 1.2, 1.83, 2.11, e), W('perfect', 'Perfect Chance', 1.2, 3.54, 4.14), W('perfectResist', 'Perfect Resist', 1.2, 2.99, 3.46, e), W('resto', 'Restoration', 1.2, 1.83, 2.11, e)],
    cloak: [W('block', 'Block', 6, 20, 28, e), W('critDef', 'Critical Damage Defense', 6, 153, 213, e), W('critResist', 'Critical Hit Resist', 6, 31, 43, e), W('hp', 'HP', 6, 117, 162, e), W('mp', 'MP', 6, 60, 84, e), W('hpRegen', 'Natural HP Regen', 6, 31, 43, e), W('mpRegen', 'Natural MP Regen', 6, 18, 25, e), W('acc', 'Accuracy', 5, 30, 42, e), W('backDef', 'Back Defense', 5, 153, 213, e), W('critHit', 'Critical Hit', 5, 19, 32, e), W('def', 'Defense', 5, 150, 208, e), W('evasion', 'Evasion', 5, 19, 27, e), W('frontDef', 'Front Defense', 5, 153, 213, e), W('atk', 'Attack', 4, 14, 23), W('con', 'Constitution', 4, 14, 19, e), W('dex', 'Dexterity', 4, 18, 25, e), W('will', 'Willpower', 4, 18, 25, e), W('critTol', 'Critical Damage Tolerance', 3, 10.51, 12.15, e), W('statusResist', 'Status Effect Resist', 3, 4.54, 5.25, e), W('atkInc', 'Attack Increase', 1.2, 1.4, 1.68), W('dbl', 'Double Chance', 1.2, 1.4, 1.68), W('endure', 'Endurance', 1.2, 2.15, 2.49, e), W('endurePen', 'Endurance Penetration', 1.2, 1.63, 1.88, e), W('wTol', 'Weapon Damage Tolerance', 1.2, 7.89, 9.12, e)],
    necklace: [W('hpRegen', 'Natural HP Regen', 10, 50, 70, e), W('mpRegen', 'Natural MP Regen', 10, 28, 39, e), W('block', 'Block', 9, 31, 43, e), W('critResist', 'Critical Hit Resist', 9, 50, 70, e), W('hp', 'HP', 9, 200, 278, e), W('mp', 'MP', 9, 102, 142, e), W('acc', 'Accuracy', 6, 48, 67, e), W('atk', 'Attack', 6, 25, 36), W('critHit', 'Critical Hit', 6, 37, 52, e), W('def', 'Defense', 6, 258, 359, e), W('evasion', 'Evasion', 6, 30, 42, e), W('flight', 'Flight Power', 6, 243, 338, e), W('combatSpeed', 'Combat Speed', 2, 3.54, 4.14), W('int', 'Intelligence', 2, 17, 23, e), W('might', 'Might', 2, 10, 19), W('precision', 'Precision', 2, 10, 19)],
    earrings: [W('hpRegen', 'Natural HP Regen', 10, 44, 61, e), W('mpRegen', 'Natural MP Regen', 10, 25, 35, e), W('block', 'Block', 9, 27, 38, e), W('critResist', 'Critical Hit Resist', 9, 44, 61, e), W('hp', 'HP', 9, 172, 239, e), W('mp', 'MP', 9, 88, 122, e), W('acc', 'Accuracy', 6, 42, 59, e), W('atk', 'Attack', 6, 22, 32), W('critHit', 'Critical Hit', 6, 31, 45, e), W('def', 'Defense', 6, 222, 308, e), W('evasion', 'Evasion', 6, 27, 37, e), W('flight', 'Flight Power', 6, 209, 290, e), W('int', 'Intelligence', 2, 15, 21, e), W('might', 'Might', 2, 8, 16), W('moveSpeed', 'Move Speed', 2, 5.3, 6.2, e), W('precision', 'Precision', 2, 8, 16)],
    ring: [W('hpRegen', 'Natural HP Regen', 10, 37, 52, e), W('mpRegen', 'Natural MP Regen', 10, 22, 30, e), W('block', 'Block', 9.5, 23, 32, e), W('critResist', 'Critical Hit Resist', 9.5, 37, 52, e), W('hp', 'HP', 9.5, 144, 200, e), W('mp', 'MP', 9.5, 75, 104, e), W('acc', 'Accuracy', 6, 36, 50, e), W('atk', 'Attack', 6, 17, 27), W('critHit', 'Critical Hit', 6, 27, 38), W('def', 'Defense', 6, 186, 258, e), W('evasion', 'Evasion', 6, 22, 31, e), W('flight', 'Flight Power', 6, 174, 242, e), W('int', 'Intelligence', 2, 14, 19, e), W('might', 'Might', 2, 6, 13, e), W('precision', 'Precision', 2, 6, 14)],
    // Eight deity stats at 12.5 each: a bracelet cannot roll Time or Space (Shizu, 2026-12-15; the analyzer lists the
    // same eight). Ranges do not scale with item level.
    bracelet: [W('wisdom', 'Wisdom [Lumiel]', 12.5, 7, 15), W('destruction', 'Destruction [Zikel]', 12.5, 7, 15), W('death', 'Death [Triniel]', 12.5, 7, 15),
      W('illusion', 'Illusion [Kaisinel]', 12.5, 7, 15), W('justice', 'Justice [Nezekan]', 12.5, 7, 15), W('freedom', 'Freedom [Vaizel]', 12.5, 7, 15),
      W('life', 'Life [Yustiel]', 12.5, 7, 15), W('destiny', 'Destiny [Marchutan]', 12.5, 7, 15)]
  };
  const POOL_NAMES = { weapon: 'Weapon', guard: 'Guard', helm: 'Helm', shoulders: 'Pauldrons', chest: 'Breastplate', gloves: 'Gloves', legs: 'Greaves',
    boots: 'Boots', cloak: 'Cloak', necklace: 'Necklace', earrings: 'Earrings', ring: 'Ring', bracelet: 'Bracelet' };
  /* Line ranges against item level 86. READ 2026-12-17 in Aion 2 Maps' Build Analyzer: a 70 bow's lines top out at
     0.916 of an 86 piece's (Weapon Damage Boost 8.35% against 9.12%), an 86 guard and 86 armour read the list as it
     stands (and the lines worn at 86 agree: Combat Speed 6.9% on gloves, 9.6% on a guard), 102 reads 1.055. Its
     stat-lines guide gives a crafted breastplate's Damage Boost as 5.16% at 62 and 6.58% at 102 (0.83 and 1.058).
     94 is 1: the list was first read as the item level 94 one, and the analyzer adds nothing for lines when an 86
     piece moves to 94. 78 was read as 0.916 on a weapon. 98 is an ESTIMATE (the analyzer adds about 1% for it).
     Season 2, read off worn pieces: 110 (Ancient Spirit Pauldrons bound to 100%: Critical Damage Boost 14.6% against
     12.15%) is 1.2; a Splendent Noble (126) at 88% bound holds Weapon Damage Boost 11.6%, so 1.27 or a little more;
     118 is taken as 110's. Main stats (Might, Precision) scale less than this (31 to 32 from 86 to 102). */
  const TIER = { 62: 0.83, 70: 0.916, 78: 0.916, 86: 1, 94: 1, 98: 1.01, 102: 1.055, 110: 1.2, 118: 1.2, 126: 1.27 };
  // below 62 nothing is read: the 62 to 70 slope carried down
  const tierOf = (ilvl) => TIER[ilvl] || (ilvl < 62 ? Math.max(0.4, 0.83 - 0.086 * (62 - ilvl) / 8) : 1);
  const PCT = { moveSpeed: 1, db: 1, combatSpeed: 1, wdb: 1, multiHit: 1, dbl: 1, atkInc: 1, critDmg: 1, perfect: 1, tol: 1, wTol: 1, critTol: 1, defInc: 1,
    dblResist: 1, perfectResist: 1, endure: 1, resto: 1, endurePen: 1, statusResist: 1, statusHit: 1, multiResist: 1, heal: 1 };
  // what the damage model calls a line: Front and Back Attack are both its "your side" stat
  const DMG_KEY = { flatFront: 'flatPos', flatBack: 'flatPos' };
  const dmgKey = (k) => DMG_KEY[k] || k;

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
      out.push({ k: ln.k, label: ln.name, lo, hi, unit: PCT[ln.k] ? '%' : '', prob, est: ln.est, gain: A2.gain1(s, p, dmgKey(ln.k), hi, base), gainLo: A2.gain1(s, p, dmgKey(ln.k), lo, base),
        cp: lineCp(ln.k, hi), cpLo: lineCp(ln.k, lo), cpEst: !!CPL_GUESS[ln.k] });
    }
    const sk = Math.max(0, Number(o.skill) || 0), skCp = Math.max(0, Number(o.skillCp) || 0);
    if (share < 1) { out.push({ k: null, skill: true, label: '+1 to a skill', prob: 1 - share, gain: sk, gainLo: sk, cp: skCp, cpLo: skCp }); used += 1 - share; }
    // the lists are complete, so nothing is left over; kept for a list that ever falls short of 100
    if (1 - used > 1e-9) out.push({ k: null, rest: true, label: 'Any other line', prob: 1 - used, gain: 0, gainLo: 0, cp: 0, cpLo: 0, cpEst: true });
    return out.sort((a, b) => b.gain - a.gain);
  }
  /* The same outcomes on the page's scale. Every Sync sum below reads `gain` as a fraction, where 0.01 is one unit
     (1% damage). For Combat Power one unit is 100, so `gain` becomes Combat Power / 10,000. */
  const CP_UNIT = 10000;
  function metricOuts(outs, metric) {
    if (metric !== 'cp') return outs;
    return outs.map((x) => Object.assign({}, x, { gain: x.cp / CP_UNIT, gainLo: x.cpLo / CP_UNIT, est: x.est || x.cpEst })).sort((a, b) => b.gain - a.gain);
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

  /* NC's name for a Soul Binding line -> the stat key its list uses (POOLS, CPL). Front and Back Attack are two
     lines; the damage model takes both as the side you fight from (dmgKey). A name not listed here is priced as a
     board node of that name would be (effectCp), or 0. The second block is spelled as NC's lookup and Aion 2 Maps
     show them; names the lookup has not shown yet are the analyzer's. */
  const LINE_KEYS = { 'attack': 'atk', 'critical hit': 'critHit', 'damage boost': 'db', 'combat speed': 'combatSpeed', 'weapon damage boost': 'wdb',
    'might': 'might', 'precision': 'precision', 'multi-hit chance': 'multiHit', 'front attack': 'flatFront', 'back attack': 'flatBack',
    'critical attack': 'flatCrit', 'double chance': 'dbl', 'attack increase': 'atkInc', 'critical damage boost': 'critDmg', 'perfect chance': 'perfect',
    'time [siel]': 'time', 'space [israphel]': 'space', 'wisdom [lumiel]': 'wisdom', 'destruction [zikel]': 'destruction', 'death [triniel]': 'death',
    'illusion [kaisinel]': 'illusion', 'justice [nezekan]': 'justice', 'freedom [vaizel]': 'freedom', 'life [yustiel]': 'life', 'destiny [marchutan]': 'destiny',
    'move speed': 'moveSpeed',
    'accuracy': 'acc', 'hp': 'hp', 'mp': 'mp', 'block': 'block', 'defense': 'def', 'evasion': 'evasion', 'critical hit resist': 'critResist',
    'natural hp regen': 'hpRegen', 'natural mp regen': 'mpRegen', 'constitution': 'con', 'dexterity': 'dex', 'willpower': 'will', 'intelligence': 'int',
    'front defense': 'frontDef', 'back defense': 'backDef', 'critical damage defense': 'critDef', 'damage tolerance': 'tol',
    'weapon damage tolerance': 'wTol', 'critical damage tolerance': 'critTol', 'defense increase': 'defInc', 'double resist': 'dblResist',
    'perfect resist': 'perfectResist', 'endurance': 'endure', 'restoration': 'resto', 'endurance penetration': 'endurePen',
    'status effect resist': 'statusResist', 'status effect chance': 'statusHit', 'multi-hit resist': 'multiResist', 'incoming heal': 'heal',
    'flight power': 'flight' };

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
  /* Outcomes with some stats struck out (a piece cannot roll a stat it already holds); the rest share their odds. */
  function dropKeys(outs, keys) {
    const kept = new Set(keys);
    const gone = outs.filter((x) => x.k && kept.has(x.k)).reduce((a, x) => a + x.prob, 0);
    const stats = outs.filter((x) => !x.skill).reduce((a, x) => a + x.prob, 0);
    if (!(gone > 0) || stats - gone <= 1e-9) return outs;
    return outs.filter((x) => !(x.k && kept.has(x.k))).map((x) => (x.skill ? x : Object.assign({}, x, { prob: x.prob * stats / (stats - gone) })));
  }
  /* the stat a rule is chasing: the best line it accepts */
  const chased = (rule) => { const t = rule && rule.accept.filter((x) => x.k).sort((a, b) => b.gain - a.gain)[0]; return t ? t.k : null; };
  function syncAdvice(A2, s, p, pool, o) {
    const metric = o.metric === 'cp' ? 'cp' : 'dmg';
    let outs = metricOuts(syncOutcomes(A2, s, p, pool, { tier: o.tier, skill: o.skill, skillCp: o.skillCp }), metric);
    const base = A2.dmg(s, p), known = Array.isArray(o.lines);
    const worth = (key, v) => (metric === 'cp' ? lineCp(key, v) / CP_UNIT : A2.gain1(s, p, dmgKey(key), v, base));
    // a held line the Sync list does not carry (Defense, HP, resists ...) still has Combat Power: priced as on a board node
    const other = (ln) => (metric === 'cp' ? effectCp(`${ln.name} +${parseFloat(ln.value) || 0}`).cp / CP_UNIT : 0);
    const mine = !known ? [] : o.lines.map((ln, i) => {
      const key = LINE_KEYS[String(ln.name || '').trim().toLowerCase()] || null, v = Number(ln.value) || 0;
      const top = key && outs.find((x) => x.k === key);
      const now = key ? worth(key, v) : other(ln);
      return { name: ln.name, value: ln.value, pct: !!ln.pct, key, i, gain: Math.max(0, top ? Math.max(top.gain, now) : now) };
    });
    // +1 skill lines the piece holds (o.skillLines: [{ name, cp }], Combat Power only: the level each one gives is
    // priced from the character's own skill list). A weak one is a line to reroll like any other.
    if (known && metric === 'cp') for (const sk of o.skillLines || []) mine.push({ name: sk.name + ' +1', value: 1, pct: false, key: null, skill: true, i: mine.length, gain: Math.max(0, Number(sk.cp) || 0) / CP_UNIT });
    // weakest first; o.rank picks the line to give up (0 = the weakest, 1 = the next, ...)
    const order = mine.slice().sort((a, b) => a.gain - b.gain || a.i - b.i);
    const give = order[Math.max(0, Math.round(Number(o.rank) || 0))] || null;
    if (give) {
      // A piece holds each stat once, and a reroll cannot land the stat it replaces (the analyzer's list for a line
      // leaves out every stat on the piece, that line's own too): none of the piece's stats, nor the one an earlier
      // reroll is after (o.taken)
      outs = dropKeys(outs, mine.filter((ln) => ln.key).map((ln) => ln.key).concat(o.taken || []));
    }
    if (known && !give) return { known, give: null, held: 0, outs, rules: [], best: null, cheapest: null, pick: null, urgency: 'none', count: mine.length, mine, keys: mine.map((ln) => ln.key).filter(Boolean) };
    const held = known ? give.gain : Math.max(0, Number(o.held) || 0);
    const rules = syncRules(outs, o.cost, held);
    const best = bestSync(rules, o.lam), cheapest = cheapestSync(rules);
    const urgency = best ? (best.rate <= o.lam / 2 ? 'high' : 'medium') : cheapest && cheapest.rate <= 4 * o.lam ? 'low' : 'none';
    return { known, give, held, outs, rules, best, cheapest, pick: best || cheapest, urgency, count: mine.length, mine, keys: mine.map((ln) => ln.key).filter(Boolean) };
  }

  /* A line that arrives already rolled (the extra line on a crafted piece): keep it, or Sync until it clears a bar.
     The first roll is free, so a bar costs (1 - p) / p Syncs. Returns one entry per bar, "take what comes" first. */
  function freshLine(outs, cost) {
    const levels = [...new Set(outs.map((x) => x.gain))].sort((a, b) => a - b);
    return levels.map((th) => {
      const acc = outs.filter((x) => x.gain >= th - 1e-15), pAcc = acc.reduce((a, x) => a + x.prob, 0);
      const syncs = Math.max(0, (1 - pAcc) / pAcc);
      return { threshold: th, accept: acc, pAcc, syncs, kinah: syncs * cost, eGain: acc.reduce((a, x) => a + x.prob * x.gain, 0) / pAcc };
    });
  }
  const bestFresh = (rules, lam) => rules.reduce((b, r) => (!b || r.eGain * 100 * lam - r.kinah > b.eGain * 100 * lam - b.kinah ? r : b), null);

  /* ---------- gear: base stats, and the crafted ladder ---------- */
  /* What a Unique piece holds at +0, by item level 62, 70, 78, 86, 94, 102. Read from MetaBot's item pages on
     2026-12-15 (the crafted Dragon Lord line; the dropped necklace, ring and breastplate read at 86 hold the same).
     A weapon's figure is the middle of a longsword's Attack range: other weapon types sit a little higher or lower,
     but the step between item levels is what a swap is priced on. */
  const BASE = {
    weapon: { atk: [285.5, 323, 360, 398, 435.5, 472.5] }, guard: { atk: [127, 144, 160, 177, 194, 210] },
    necklace: { atk: [95, 108, 120, 133, 145, 158], def: [228, 259, 288, 318, 349, 378] },
    earrings: { atk: [79, 90, 100, 111, 121, 131], def: [190, 216, 240, 265, 291, 315] },
    ring: { atk: [63, 72, 80, 88, 97, 105], def: [152, 172, 192, 212, 232, 252] },
    chest: { def: [457, 517, 576, 637, 697, 756], hp: [248, 280, 312, 344, 376, 408] },
    legs: { def: [381, 431, 480, 531, 581, 630], hp: [186, 210, 234, 258, 282, 306] },
    helm: { def: [342, 388, 432, 477, 523, 567], hp: [155, 175, 195, 215, 235, 255] },
    gloves: { def: [304, 345, 384, 424, 465, 504], hp: [124, 140, 156, 172, 188, 204] }
  };
  BASE.shoulders = BASE.helm; BASE.boots = BASE.gloves; BASE.cloak = BASE.gloves;
  // No Unique bracelet was read above item level 51. The Ascension Bracelet there (Attack 65, Defense 156) sits on the
  // earrings' line carried down, so a bracelet is taken to follow the earrings. An estimate.
  BASE.bracelet = BASE.earrings;
  const BASE_ILVL = [62, 70, 78, 86, 94, 102];
  /* base stats at any item level: read where it was read, else a straight line (see inside) */
  function baseAt(pool, ilvl) {
    const b = BASE[pool]; if (!b) return null;
    const L = Number(ilvl), i = BASE_ILVL.indexOf(L);
    // between two read item levels: the line through them (98). Past 102: the 94 to 102 line carried up, which is what
    // NC shows on Heroic pieces (a 110 breastplate 817 Defense against 815 here, 440 HP exactly; longswords at 118 and
    // 126 sit on the 102 one's line). Below 62: the 62 to 70 line carried down.
    const v = (a) => { if (!a) return 0; if (i >= 0) return a[i];
      const k = L > 102 ? 4 : L < 62 ? 0 : Math.max(0, Math.min(4, Math.floor((L - 62) / 8)));
      return Math.max(0, a[k] + (a[k + 1] - a[k]) * (L - BASE_ILVL[k]) / 8); };
    return { atk: v(b.atk), def: v(b.def), hp: v(b.hp), est: L < 62 || pool === 'bracelet' };
  }
  /* what a piece's Enhance and Amplify levels hold, at any item level (worked out below 62, like the tables) */
  function heldAt(fam, ilvl, level) {
    const E = enhMax(ilvl);
    const at = (t) => (level <= 0 ? 0 : level <= E ? t.enh[level - 1] : t.enh[E - 1] + t.amp[Math.min(5, level - E) - 1]);
    const amps = Math.max(0, level - E);
    return { atk: at(table(fam, 'atk', ilvl)), def: at(table(fam, 'def', ilvl)), hp: at(table(fam, 'hp', ilvl)), db: amps * GAINS[fam].ampDb, extra: ampTol(fam) ? amps * CPW.armourAmp : 0 };
  }
  function baseOf(pool, ilvl) {
    if (!BASE[pool] || ILVLS.indexOf(Number(ilvl)) < 0) return null;
    const b = baseAt(pool, ilvl);
    return { atk: b.atk, def: b.def, hp: b.hp };
  }
  // Soul Binding stat lines on a Unique piece: a crafted Dragon Lord piece rolls five, the dropped pieces read roll four
  // (the Enraged Kromede weapon three). MetaBot's item pages, 2026-12-15.
  // Season 2: a dropped Heroic piece (Ancient Spirit) shows five as well, and so do the crafted Heroic longswords read.
  const LINES_CRAFTED = 5, LINES_DROPPED = 4;
  const linesOf = (crafted, ilvl) => (crafted || isHeroic(ilvl) ? LINES_CRAFTED : LINES_DROPPED);

  /* The crafted ladder, one rung per item level: 62 True, 70 Splendent True, 78 White, 86 Splendent White, 94 Wise,
     102 Splendent Wise Dragon Lord (Asmodian names differ, recipes do not). MetaBot's read of the client's recipes.
     Each rung: [Artisan's Ultimate Refining Stone, Balaur part, Wrathful Mind, Wrathful Will, Wrathful Ego, ore / log /
     gem, Radiant Odyle]. The even rungs (62, 78, 94) also eat one Artisan's Splendent piece for the slot and have a
     25% great success that hands over the Splendent rung above for nothing. */
  const CRAFT = {
    weapon: [[4, 22, 10, 0, 0, 9, 5], [0, 11, 4, 0, 0, 0, 0], [5, 29, 3, 15, 0, 12, 7], [0, 15, 0, 5, 0, 1, 2], [6, 41, 3, 3, 20, 15, 9], [2, 21, 0, 0, 7, 2, 3]],
    helm: [[2, 9, 4, 0, 0, 3, 2], [0, 5, 2, 0, 0, 0, 0], [2, 12, 2, 6, 0, 5, 3], [0, 6, 0, 2, 0, 1, 1], [4, 17, 2, 2, 8, 7, 4], [1, 9, 0, 0, 3, 2, 2]],
    chest: [[3, 15, 7, 0, 0, 6, 3], [0, 8, 3, 0, 0, 0, 0], [3, 19, 2, 10, 0, 8, 5], [0, 10, 0, 4, 0, 1, 1], [4, 27, 2, 2, 13, 10, 6], [1, 14, 0, 0, 5, 2, 2]],
    legs: [[2, 11, 5, 0, 0, 4, 2], [0, 6, 2, 0, 0, 0, 0], [2, 14, 2, 8, 0, 6, 4], [0, 7, 0, 3, 0, 1, 1], [4, 20, 2, 2, 11, 8, 5], [1, 10, 0, 0, 4, 2, 2]],
    gloves: [[2, 7, 3, 0, 0, 2, 2], [0, 4, 1, 0, 0, 0, 0], [2, 10, 2, 5, 0, 4, 2], [0, 5, 0, 2, 0, 1, 1], [2, 14, 2, 2, 7, 6, 3], [1, 7, 0, 0, 3, 2, 2]],
    boots: [[2, 9, 5, 0, 0, 2, 2], [0, 5, 2, 0, 0, 0, 0], [3, 12, 2, 8, 0, 5, 3], [0, 6, 0, 3, 0, 1, 1], [3, 17, 2, 2, 11, 8, 4], [1, 9, 0, 0, 4, 2, 2]],
    necklace: [[3, 14, 6, 0, 0, 6, 2], [0, 7, 2, 0, 0, 0, 0], [3, 19, 2, 9, 0, 8, 5], [0, 10, 0, 3, 0, 1, 1], [4, 26, 2, 2, 12, 8, 7], [1, 13, 0, 0, 4, 2, 2]],
    earrings: [[2, 11, 5, 0, 0, 5, 2], [0, 6, 2, 0, 0, 0, 0], [3, 15, 2, 8, 0, 6, 4], [0, 8, 0, 3, 0, 1, 1], [3, 21, 2, 2, 11, 7, 5], [1, 11, 0, 0, 4, 2, 2]],
    ring: [[2, 8, 4, 0, 0, 3, 2], [0, 4, 2, 0, 0, 0, 0], [2, 11, 2, 6, 0, 5, 3], [0, 6, 0, 2, 0, 1, 1], [2, 16, 2, 2, 8, 5, 3], [1, 8, 0, 0, 3, 2, 2]]
  };
  CRAFT.guard = CRAFT.weapon; CRAFT.shoulders = CRAFT.helm; CRAFT.cloak = CRAFT.gloves;
  const RUNGS = ['True Dragon Lord', 'Splendent True Dragon Lord', 'White Dragon Lord', 'Splendent White Dragon Lord', 'Wise Dragon Lord', 'Splendent Wise Dragon Lord',
    'Noble Dragon Lord', 'Splendent Noble Dragon Lord'];
  /* Season 2, the Heroic rungs (6: Noble Dragon Lord, item level 118; 7: Splendent Noble, 126; Asmodian: Horned Dragon).
     NC's patch notes of 2026-12-16: both are Transfer crafts made from the Wise Dragon piece, they "additionally
     require Wrathful Curse and Rampaging Fearsome Mind", and the Splendent rung "additionally requires Artisan's
     Splendent gear". A Noble longsword read on NC's lookup holds +20 and a 102 piece's top lines at 13.6% bound, so
     the craft carries the levels and lines over with no Transfer Stone.
     MetaBot's crafting page (read 2026-12-19) lists the real recipes for the weapons, the breastplate and the
     pauldrons: HERO_REAL, each rung [Artisan's Ultimate Refining Stone, Robust Balaur part, Wrathful Will, Wrathful
     Ego, Wrathful Curse, ore / log / gem, Radiant Odyle, Rampaging Fearsome Mind], and both rungs also eat one
     Artisan's Splendent piece. Shizu (2026-12-19): a Transfer craft is one step of regular crafting and still uses
     the Artisan's piece. The other slots are not listed yet: theirs are GUESSED from their Wise recipes by the ratios
     the three real ones show, and the page lets you type Curse, Fearsome Mind and part over them.
     Also assumed: Noble takes a Wise or Splendent Wise piece, Splendent Noble takes the Noble piece. Shizu (2026-12-19):
     the Noble craft has the same 25% great success that skips the Splendent Noble craft. */
  const HERO_REAL = { weapon: [[7, 58, 3, 3, 22, 18, 11, 4], [4, 29, 0, 0, 8, 3, 4, 1]], chest: [[5, 39, 2, 2, 14, 12, 8, 4], [2, 20, 0, 0, 5, 3, 3, 1]],
    shoulders: [[6, 24, 2, 2, 9, 9, 5, 4], [2, 14, 0, 0, 4, 3, 3, 1]] };
  const heroFull = (pool) => {
    if (HERO_REAL[pool]) return HERO_REAL[pool];
    const w = CRAFT[pool][4], x = CRAFT[pool][5];
    return [[w[0] + 1, Math.round(1.42 * w[1]), w[3], w[3], Math.round(1.1 * w[4]), Math.ceil(1.2 * w[5]), Math.round(1.25 * w[6]), 4],
      [2 * x[0], Math.round(1.42 * x[1]), 0, 0, Math.round(1.1 * x[4]), x[5] + 1, x[6] + 1, 1]];
  };
  // [Curse, Fearsome Mind, part] per rung: the three amounts a card lets you type over
  const HERO_CRAFT = {}; for (const pool in CRAFT) HERO_CRAFT[pool] = heroFull(pool).map((r) => [r[4], r[7], r[1]]);
  const HERO_TYPED = [4, 7, 1]; // where those three sit in a full recipe
  const heroQty = (pool, rung, qty) => { const d = HERO_CRAFT[pool][rung - 6], q = qty && qty[rung];
    return d.map((v, i) => (q && q[i] != null && q[i] !== '' && Number(q[i]) >= 0 ? Number(q[i]) : v)); };
  // which Balaur part and which raw material a slot's recipes take; a weapon's depend on its type
  const WEAPONS = { greatsword: ['Greatsword', 'horn', 'ore'], longsword: ['Longsword', 'horn', 'ore'], dagger: ['Dagger', 'horn', 'ore'], mace: ['Mace', 'horn', 'ore'],
    bow: ['Bow', 'scale', 'log'], staff: ['Staff', 'scale', 'log'], orb: ['Orb', 'scale', 'sapphire'], spellbook: ['Spellbook', 'scale', 'ruby'] };
  const CRAFT_OF = { guard: ['horn', 'ore'], necklace: ['scale', 'ruby'], earrings: ['scale', 'diamond'], ring: ['scale', 'sapphire'] };
  /* Lowest listing on Nezekan (NA East, Elyos), aion2.exchange: the first row and the Balaur parts on 2026-12-17 (the
     day after Season 2 opened), the rest on 2026-12-15. `base_*` is the Artisan's Splendent piece the even rungs eat.
     prices.json carries the first row and the parts per server (`mats`), which the page uses before these. Robust
     Leather had no listing: its figure is a guess between the Horn and the Scale. */
  const MATS = {
    stone: ["Artisan's Ultimate Refining Stone", 264997], mind: ['Wrathful Mind', 2850000], will: ['Wrathful Will', 1899999], ego: ['Wrathful Ego', 3898888], odyle: ['Radiant Odyle', 777777],
    curse: ['Maddened Wrathful Curse', 9888888], fmind: ['Rampaging Fearsome Mind', 48000000],
    horn3: ['Fine Robust Balaur Horn', 235000], leather3: ['Tanned Robust Balaur Leather', 200000], scale3: ['Enhanced Robust Balaur Scale', 175000],
    ore: ['Radiant Orichalcum Ore', 800000], log: ['Radiant Yggdrasil Log', 1499999], sapphire: ['Radiant Sapphire Gemstone', 939997], ruby: ['Radiant Ruby Gemstone', 990000], diamond: ['Radiant Diamond Gemstone', 944962],
    horn0: ['Fine Thick Balaur Horn', 45000], horn1: ['Fine Hard Balaur Horn', 90000], horn2: ['Fine Durable Balaur Horn', 89999],
    leather0: ['Tanned Thick Balaur Leather', 54999], leather1: ['Tanned Hard Balaur Leather', 18000], leather2: ['Tanned Durable Balaur Leather', 36666],
    scale0: ['Enhanced Thick Balaur Scale', 34997], scale1: ['Enhanced Hard Balaur Scale', 79990], scale2: ['Enhanced Durable Balaur Scale', 70000],
    base_greatsword: ["Artisan's Splendent Orichalcum Greatsword", 19999999], base_longsword: ["Artisan's Splendent Orichalcum Longsword", 18000000], base_dagger: ["Artisan's Splendent Orichalcum Dagger", 14000000],
    base_mace: ["Artisan's Splendent Orichalcum Mace", 15990000], base_bow: ["Artisan's Splendent Yggdrasil Bow", 25000000], base_staff: ["Artisan's Splendent Yggdrasil Staff", 19499999],
    base_orb: ["Artisan's Splendent Truth Orb", 13999999], base_spellbook: ["Artisan's Splendent Truth Spellbook", 21999998], base_guard: ["Artisan's Splendent Orichalcum Guard", 16800000],
    base_chest: ["Artisan's Splendent Orichalcum Breastplate", 11111111], base_legs: ["Artisan's Splendent Orichalcum Greaves", 13888888], base_helm: ["Artisan's Splendent Orichalcum Helm", 9799974],
    base_shoulders: ["Artisan's Splendent Orichalcum Pauldrons", 11499999], base_gloves: ["Artisan's Splendent Orichalcum Gloves", 13900000], base_boots: ["Artisan's Splendent Orichalcum Boots", 11500000],
    base_cloak: ["Artisan's Splendent Orichalcum Cloak", 10000000], base_necklace: ["Artisan's Splendent Ruby Necklace", 13999975], base_earrings: ["Artisan's Splendent Diamond Earrings", 14400000],
    base_ring: ["Artisan's Splendent Sapphire Ring", 8250000]
  };
  const rungOf = (ilvl) => RUNG_ILVL.indexOf(Number(ilvl));
  // the first rung at or above an item level: where a dropped piece's ladder starts
  const rungFrom = (ilvl) => { const i = RUNG_ILVL.findIndex((v) => v >= Number(ilvl)); return i < 0 ? RUNG_ILVL.length : i; };
  /* One rung's bill for a slot: [{ key, name, qty, price, cost }]. `mats` overrides MATS prices by key. */
  function rungBill(pool, wtype, rung, mats, qty) {
    const rec = CRAFT[pool]; if (!rec || (rung < 6 ? !rec[rung] : rung > 7 || !HERO_CRAFT[pool])) return null;
    const w = pool === 'weapon' ? (WEAPONS[wtype] || WEAPONS.longsword) : null;
    const [part, raw] = w ? [w[1], w[2]] : CRAFT_OF[pool] || ['leather', 'ore'];
    const keys = ['stone', part + (rung >> 1), 'mind', 'will', 'ego', raw, 'odyle'], out = [];
    const px = (k) => (mats && mats[k] >= 0 && mats[k] !== null && mats[k] !== '' ? Number(mats[k]) : MATS[k][1]);
    if (rung >= 6) { // Heroic: a full recipe with the Artisan's piece; real for HERO_REAL slots, else a guess unless typed
      const bk = 'base_' + (w ? wtype in WEAPONS ? wtype : 'longsword' : pool); out.push({ key: bk, name: MATS[bk][0], qty: 1, price: px(bk), cost: px(bk) });
      const full = heroFull(pool)[rung - 6].slice(), typed = heroQty(pool, rung, qty), real = !!HERO_REAL[pool], hk = ['stone', part + 3, 'will', 'ego', 'curse', raw, 'odyle', 'fmind'];
      HERO_TYPED.forEach((at, i) => { full[at] = typed[i]; });
      full.forEach((q, i) => { const k = hk[i], ti = HERO_TYPED.indexOf(i), isTyped = ti >= 0 && qty && qty[rung] && qty[rung][ti] != null && qty[rung][ti] !== '';
        if (q > 0) out.push({ key: k, name: MATS[k][0], qty: q, price: px(k), cost: q * px(k), guess: !real && !isTyped }); });
      return out;
    }
    if (rung % 2 === 0) { const k = 'base_' + (w ? wtype in WEAPONS ? wtype : 'longsword' : pool); out.push({ key: k, name: MATS[k][0], qty: 1, price: px(k), cost: px(k) }); }
    rec[rung].forEach((q, i) => { if (q > 0) out.push({ key: keys[i], name: MATS[keys[i]][0], qty: q, price: px(keys[i]), cost: q * px(keys[i]) }); });
    return out;
  }
  /* The road to a rung from the rung held (from = -1 for a slot with no crafted piece). The base rungs (True, White,
     Wise) are each crafted from an Artisan's Splendent piece, not from the rung below, so the road to a rung is its
     own base craft and, for a Splendent rung, the upgrade on top: nothing lower is billed. Each step: its bill, its
     cost, and the cost you expect to pay: a Splendent rung reached right after its base craft is skipped one time in
     four. */
  function craftRoad(pool, wtype, from, to, mats, qty) {
    const steps = []; let total = 0;
    // a Heroic rung is made from the Wise piece: craft Wise first when the slot holds less, then Noble, then Splendent
    const list = [];
    if (to >= 6) { if (from < 4) list.push(4); if (from < 6) list.push(6); if (to === 7) list.push(7); }
    else for (let r = Math.max(from + 1, to - (to % 2)); r <= to; r++) list.push(r);
    // A Splendent piece Transfer crafts straight to the Splendent rung of a higher tier for one base craft (Shizu,
    // 2026-12-19: "i can craft my 86 bow to 102 using only the 86 to 102 step", and it still eats the Artisan's piece)
    const one = to < 6 && from >= 0 && from % 2 === 1 && to % 2 === 1 && to > from;
    if (one) list.length = 1;
    for (const r of list) {
      const bill = rungBill(pool, wtype, r, mats, qty); if (!bill) return null;
      const cost = bill.reduce((a, x) => a + x.cost, 0), exp = r % 2 === 1 && r - 1 > from ? 0.75 * cost : cost; // great success on the base craft skips the Splendent one (Heroic too: Shizu, 2026-12-19)
      total += exp;
      steps.push({ rung: r, ilvl: RUNG_ILVL[r], name: RUNGS[r], bill, cost, expected: exp, guess: bill.some((x) => x.guess) });
    }
    // `keep`: a crafted piece is held (from >= 0), so the road continues from it: each craft is a Transfer craft that
    // carries its levels and lines up, with no Transfer Stone and no line to bind again (Shizu, 2026-12-19).
    // `via`: the rung a dropped piece must be Transferred onto (a Heroic rung is Transfer crafted from Wise); null on a kept road
    if (one) Object.assign(steps[0], { rung: to, ilvl: RUNG_ILVL[to], name: RUNGS[to], one: true });
    const keep = from >= 0;
    return { steps, cost: total, keep, via: keep ? null : to >= 6 ? 4 : to, guess: steps.some((s) => s.guess) };
  }

  /* A different piece in a slot: what each of its levels would add over the piece worn today, and the Enhance and
     Amplify bill to get there. `start` is the level the new piece arrives at: 0 for a new piece, or the worn piece's
     own level when an upgrade recipe is taken to carry it over. Rows: level, label, stat changes d, cp, gain, cost.
     `pc` needs only slot, ilvl, enh and amp, and its item level may be one the page does not chart (a 51 bracelet). */
  function swap(A2, s, p, pc, toIlvl, prices, start) {
    const slot = SLOT[pc.slot], b0 = baseAt(slot.pool, pc.ilvl), b1 = baseAt(slot.pool, toIlvl);
    if (!b0 || !b1) return null;
    const held = heldAt(slot.fam, pc.ilvl, pc.enh + pc.amp);
    const fresh = piece(pc.slot, { ilvl: toIlvl, enh: 0 }), from = Math.min(Math.max(0, Math.round(Number(start) || 0)), enhMax(toIlvl) + fresh.cap);
    const base = A2.dmg(s, p), now = { atk: 0, def: 0, hp: 0, db: 0, extra: 0 }, rows = [];
    let cost = 0;
    const row = (level, label, st) => {
      const d = { atk: b1.atk - b0.atk + now.atk - held.atk, def: b1.def - b0.def + now.def - held.def, hp: b1.hp - b0.hp + now.hp - held.hp, db: now.db - held.db };
      rows.push({ level, label, d, cost, est: st ? st.est : false, guess: st ? !!st.guess && st.level > from : false,
        cp: d.atk * CPW.atk + d.db * CPW.db + d.def * CPW.def + d.hp * CPW.hp + now.extra - held.extra,
        gain: A2.gain(s, p, [{ stat: 'atk', amount: d.atk }, { stat: 'db', amount: d.db }], base) });
    };
    if (from === 0) row(0, '+0', null);
    for (const st of steps(fresh)) {
      now.atk += st.d.atk; now.def += st.d.def; now.hp += st.d.hp; now.db += st.d.db; now.extra += st.amp && ampTol(slot.fam) ? CPW.armourAmp : 0;
      if (st.level < from) continue;
      if (st.level > from) cost += st.tries * attemptCost(st, prices);
      row(st.level, st.label, st);
    }
    return { piece: fresh, slot, from, rows, est: b0.est || b1.est || ILVLS.indexOf(Number(pc.ilvl)) < 0, guess: rows.some((r) => r.guess) };
  }

  /* ---------- Gear Transfer ---------- */
  /* Transfer moves a piece's Enhance and Amplify levels and its Soul Binding lines onto another Unique piece of the
     same slot (Shizu, 2026-12-15). The target keeps its own Manastones. When the target holds more or fewer lines,
     one is added or removed at random.
     READ 2026-12-15 from MetaBot's Enhancement page (Global client): a Transfer always succeeds and costs no Kinah,
     only Transfer Stone (Unique) (Bound): 2 onto an item level 86 to 102 piece (its "tier 3"), 1 onto anything lower.
     The stone is not traded, so its worth is yours to set (TRANSFER_WORTH: half a default Sync).
     ASSUMED: the piece the levels leave is used up; a line reads at the target's item level once it has moved; item
     level 78, which the tier table skips, takes 2. */
  const TRANSFER_WORTH = 500000;
  /* Season 2 (NC's patch notes, 2026-12-16): a Superior Transfer moves a Unique piece onto a Heroic one for 1 Transfer
     Stone (Heroic) (Bound), with no limit on how often. Levels carry as one number (Amplify 5 becomes +20). The stone
     comes from the Ancient Treasure Selection Chest, where it is picked instead of a Rampaging Fearsome Mind, so its
     worth is yours to set (TRANSFER_HEROIC_WORTH is a placeholder). ASSUMED: Heroic onto Heroic costs the same. */
  const TRANSFER_HEROIC_WORTH = 3000000;
  const transferStones = (toIlvl) => (isHeroic(toIlvl) ? 1 : Number(toIlvl) >= 78 ? 2 : 1);
  // prices: { transfer, transferH }
  const transferCost = (toIlvl, prices) => transferStones(toIlvl) * Math.max(0, Number((prices || {})[isHeroic(toIlvl) ? 'transferH' : 'transfer']) || 0);

  /* The gold piece: an item level 36 Unique piece (the Wisdom and Fantasy sets) bought off the market, Enhanced where
     a try costs about a third of an item level 102 try, then Transferred onto the worn piece. It arrives with four
     fresh Soul Binding lines, so buying one is also four rolls at the slot's list. Weapon, guard and armour only:
     no accessory is sold at that item level. Lowest listings on Nezekan, aion2.exchange, 2026-12-15. */
  const GOLD_ILVL = 36, GOLD_LINES = 4;
  const GOLD_PRICE = { guard: 1199999, helm: 1349997, shoulders: 1248885, chest: 1249996, legs: 1398888, gloves: 1332206, boots: 1248881, cloak: 1339989,
    greatsword: 1199989, longsword: 1312338, dagger: 1300000, mace: 1299991, bow: 1250000, staff: 1299000, orb: 1299987, spellbook: 1150000 };
  const goldKey = (pool, wtype) => (pool === 'weapon' ? (WEAPONS[wtype] ? wtype : 'longsword') : pool);
  const isGoldSlot = (pool) => pool === 'weapon' || GOLD_PRICE[pool] != null;

  /* Enhance from one level to another at an item level: the Kinah and stones you expect to pay */
  function enhanceBill(ilvl, from, to, prices) {
    let kinah = 0, stones = 0;
    for (let n = Math.max(0, from) + 1; n <= Math.min(enhMax(ilvl), to); n++) { const t = tries(...enhOdds(n)).mean, c = ENH_COST[ilvl][n - 1]; kinah += t * c[0]; stones += t * c[1]; }
    return { kinah, stones, cost: kinah + stones * Math.max(0, Number((prices || {}).enh) || 0) };
  }

  /* Every way to settle on a bought piece. `outs` are one line's outcomes (syncOutcomes, on the page's scale); a
     piece rolls `n` of them and holds each stat once. A rule is "keep buying until the piece holds at least `need`
     lines as good as this one": p is the share of pieces that pass, pieces the number you buy on average, eGain what
     the lines of a piece that passes are worth together. The first rule takes whatever the first piece holds. */
  /* The full lists hold some twenty lines worth little or nothing. For the sums that walk every piece of four lines,
     the stat lines worth under a twentieth of the best one are folded into one outcome at their average (it can
     repeat, which a real stat cannot: the error is a fraction of a small line). */
  function foldSmall(outs) {
    const top = outs.reduce((m, x) => Math.max(m, x.gain), 0), small = outs.filter((x) => x.k && x.gain < top / 20);
    if (small.length < 2) return outs;
    const prob = small.reduce((a, x) => a + x.prob, 0), gain = small.reduce((a, x) => a + x.prob * x.gain, 0) / prob;
    return outs.filter((x) => small.indexOf(x) < 0).concat({ k: null, rest: true, label: 'Any small line', prob, gain, gainLo: gain, cp: gain * CP_UNIT, cpLo: gain * CP_UNIT });
  }
  /* pieceRules walks every piece of n lines, which is the dearest sum on the page, and its answer depends only on
     each outcome's stat, chance and worth. So the bars it finds are kept by those figures (the last 200 lists) and a
     repeat call only rebuilds `accept` from the list it was handed. */
  const RULE_MEMO = new Map();
  function pieceRules(outs, n) {
    n = n || GOLD_LINES;
    outs = foldSmall(outs);
    const memoKey = n + '|' + outs.map((x) => (x.k || '') + (x.skill ? '!' : '') + ':' + x.prob + ':' + x.gain).join(';');
    const hit = RULE_MEMO.get(memoKey);
    if (hit) return hit.map((r) => Object.assign({}, r, { accept: r.need ? outs.filter((x) => x.gain >= r.threshold - 1e-15) : [] }));
    const bars = [...new Set(outs.filter((x) => x.gain > 1e-12).map((x) => x.gain))].sort((a, b) => b - a);
    const P = bars.map(() => [0, 0, 0, 0, 0]), S = bars.map(() => [0, 0, 0, 0, 0]), cnt = bars.map(() => 0);
    let all = 0;
    (function walk(left, prob, sum, taken) {
      if (!left) {
        all += prob * sum;
        for (let j = 0; j < bars.length; j++) for (let m = 1; m <= Math.min(n, cnt[j]); m++) { P[j][m] += prob; S[j][m] += prob * sum; }
        return;
      }
      for (const x of dropKeys(outs, taken)) {
        if (!(x.prob > 0)) continue;
        for (let j = 0; j < bars.length; j++) if (x.gain >= bars[j] - 1e-15) cnt[j]++;
        walk(left - 1, prob * x.prob, sum + x.gain, x.k ? taken.concat(x.k) : taken);
        for (let j = 0; j < bars.length; j++) if (x.gain >= bars[j] - 1e-15) cnt[j]--;
      }
    })(n, 1, 0, []);
    const rules = [{ need: 0, threshold: 0, accept: [], p: 1, pieces: 1, eGain: all }];
    for (let m = 1; m <= Math.min(4, n); m++) bars.forEach((th, j) => {
      const p = P[j][m]; if (!(p > 1e-6)) return; // past a million pieces nobody is buying
      rules.push({ need: m, threshold: th, accept: outs.filter((x) => x.gain >= th - 1e-15), p, pieces: 1 / p, eGain: S[j][m] / p });
    });
    if (RULE_MEMO.size >= 200) RULE_MEMO.delete(RULE_MEMO.keys().next().value);
    RULE_MEMO.set(memoKey, rules.map((r) => Object.assign({}, r, { accept: null })));
    return rules;
  }

  /* The lines a bought piece is left with once it passes a rule, and what a Sync on each can add. A piece that
     passes holds `need` lines at the bar; the other lines are taken as average for what is left, and each can be
     rerolled like any line. A piece holds each stat once, so a later line is priced without the best stat the
     earlier ones are after. Returns one list of Sync rules per leftover line (syncRules, against the average). */
  function leftoverSync(outs, rule, n, cost) {
    n = n || GOLD_LINES;
    const m = rule.need, left = n - m; if (left <= 0) return [];
    const pa = rule.accept.reduce((a, x) => a + x.prob, 0), kept = m && pa > 0 ? rule.accept.reduce((a, x) => a + x.prob * x.gain, 0) / pa : 0;
    const avg = Math.max(0, (rule.eGain - m * kept) / left), top = (list) => { const x = list.filter((y) => y.k).sort((a, b) => b.gain - a.gain)[0]; return x ? x.k : null; };
    const taken = m ? [top(rule.accept)].filter(Boolean) : [], out = [];
    for (let i = 0; i < left; i++) {
      const o = dropKeys(outs, taken), rules = syncRules(o, cost, avg);
      if (rules.length) out.push(rules);
      const k = top(o); if (k) taken.push(k);
    }
    return out;
  }

  /* Buy a gold piece, Enhance it, Transfer it onto the worn piece. Every level to stop on, with every rule to
     settle by. o: { pc (the worn piece), outs (one line's outcomes at the worn item level, Combat Power scale),
     held (what the worn piece's lines are worth together, same scale), lines (lines the worn piece holds: a fifth is
     added at random on arrival), price (one gold piece), stone (a Transfer Stone's worth), prices }.
     The worn piece's lines and levels are replaced, so the gain is counted against both; its Manastones stay.
     o.bind is the Soul Binding the swap costs on top: the bought piece's lines arrive low in their ranges and have to
     be bound to 100% from nothing, where the worn piece only owed what it still lacked (Shizu, 2026-12-24). Every
     line on the page counts at the top of its range, so without this a gold piece looked free to bind.
     The bought piece is always Enhanced to +15 before it moves. A 36 piece cannot Amplify, so Amplify levels are
     bought on the worn piece after the Transfer, at the usual cost.
     Each option: rule, level, label, the four costs (buy, hone, amp, stones), cost, cp (levelCp + lineCp), and `same`,
     what the same Enhance levels cost on the worn piece's own item level. */
  function goldPlan(o) {
    const pc = o.pc, slot = SLOT[pc.slot], prices = o.prices || {};
    // Never buy a piece to land again what the worn one holds (Shizu, 2026-12-24: no swapping Combat Speed gloves for
    // Combat Speed gloves). A rule stays only when the lines it waits for beat the worn piece's best lines, one for one;
    // "any lines" stays only when the worn piece holds nothing better than an average roll, so a good line is never
    // thrown away for cheap levels and then Synced back.
    const mine = (o.heldLines || []).slice().sort((a, b) => b - a), avg = o.outs.reduce((a, x) => a + x.prob * x.gain, 0);
    const rules = pieceRules(o.outs, GOLD_LINES).filter((r) => (r.need ? r.need * r.threshold > mine.slice(0, r.need).reduce((a, x) => a + x, 0) + 1e-12 : !(mine[0] > avg + 1e-12)));
    const extra = Math.max(0, (Number(o.lines) || GOLD_LINES) - GOLD_LINES);
    const one = o.outs.reduce((a, x) => a + x.prob * x.gain, 0); // a line added at random on arrival
    const road = steps(piece(pc.slot, { ilvl: pc.ilvl, enh: 0, cap: pc.cap })), cur = pc.enh + pc.amp;
    const stones = transferStones(pc.ilvl), stoneCost = stones * Math.max(0, Number(o.stone) || 0), bind = Math.max(0, Number(o.bind) || 0);
    let heldCp = 0; for (const st of road) if (st.level <= cur) heldCp += st.cp;
    const options = [];
    let cp = 0, amp = 0;
    for (const st of road) {
      cp += st.cp; if (st.level > 15) amp += st.tries * attemptCost(st, prices); // past +15 is bought on the target: Amplify, or +16 on on a Heroic one
      if (st.level < Math.max(cur, 15)) continue; // a bought piece always goes to +15: the tries are cheap there (Shizu, 2026-12-16)
      const hone = enhanceBill(GOLD_ILVL, 0, st.level, prices), same = enhanceBill(pc.ilvl, 0, Math.min(15, st.level), prices).cost;
      for (const rule of rules) {
        const buy = rule.pieces * o.price, lineCp = (rule.eGain + extra * one - o.held) * CP_UNIT, levelCp = cp - heldCp;
        options.push({ rule, level: st.level, label: st.label, pieces: rule.pieces, buy, hone: hone.cost, honeKinah: hone.kinah, honeStones: hone.stones, amp, stones, stoneCost, same, bind,
          cost: buy + hone.cost + amp + stoneCost + bind, cp: levelCp + lineCp, levelCp, lineCp });
      }
    }
    return { slot, rules, options, stones, extra, bind, est: road.some((st) => st.est) };
  }

  /* The cheapest way to add at least `need` Combat Power. groups: [{ options: [{ cost, cp, ... }] }]; at most one
     option is taken from each group (a piece stops on one level; a line settles on one bar). Exact for the figures
     it is given, to within `unit` Combat Power. Returns reach (the most the groups can add) and at(need). */
  /* The table is the dear part and depends only on each option's cost and its Combat Power in units, so it is kept
     by those figures: a redraw that changes none of them (a new target, a tab, a price that moves no step) reads the
     table it built before. Up to 24 MB of tables are kept, the oldest dropped first. */
  const DP_MEMO = new Map(); let dpBytes = 0; const DP_MAX = 24e6;
  function cheapest(groups, maxNeed, unit) {
    unit = unit || 10;
    const reach = groups.reduce((a, g) => a + g.options.reduce((m, o) => Math.max(m, o.cp), 0), 0);
    const G = Math.max(0, Math.ceil(Math.min(maxNeed, reach) / unit));
    const us = groups.map((g) => g.options.map((o) => { const u = Math.floor(o.cp / unit); return !(u > 0) || !(o.cost >= 0) || !isFinite(o.cost) ? 0 : u; }));
    let key = unit + '|' + G;
    for (let gi = 0; gi < groups.length; gi++) { key += '/'; const opts = groups[gi].options, u = us[gi]; for (let i = 0; i < opts.length; i++) key += u[i] ? u[i] + ':' + opts[i].cost + ',' : ','; }
    let memo = DP_MEMO.get(key);
    if (memo) { DP_MEMO.delete(key); DP_MEMO.set(key, memo); } // most recently used last
    else {
      let best = new Float64Array(G + 1).fill(Infinity); best[0] = 0;
      const choice = [];
      for (let gi = 0; gi < groups.length; gi++) {
        const opts = groups[gi].options, nb = Float64Array.from(best), ch = new Int16Array(G + 1).fill(-1);
        for (let i = 0; i < opts.length; i++) {
          const u = us[gi][i]; if (!u) continue;
          const cost = opts[i].cost, top = Math.min(u, G);
          // up to u units the option alone is enough (best[0] is 0); past it, it sits on the best road to c - u
          for (let c = 1; c <= top; c++) if (cost < nb[c]) { nb[c] = cost; ch[c] = i; }
          for (let c = u + 1; c <= G; c++) { const v = best[c - u] + cost; if (v < nb[c]) { nb[c] = v; ch[c] = i; } }
        }
        best = nb; choice.push(ch);
      }
      memo = { best, choice, bytes: (G + 1) * (8 + 2 * groups.length) + 2 * key.length };
      DP_MEMO.set(key, memo); dpBytes += memo.bytes;
      while (dpBytes > DP_MAX && DP_MEMO.size > 1) { const k0 = DP_MEMO.keys().next().value; dpBytes -= DP_MEMO.get(k0).bytes; DP_MEMO.delete(k0); }
    }
    const best = memo.best, choice = memo.choice;
    function at(need) {
      let c = Math.ceil(Math.max(0, need) / unit);
      if (c > G || !isFinite(best[c])) return { ok: false, need, reach };
      const picks = []; let cost = 0, cp = 0;
      for (let gi = groups.length - 1; gi >= 0; gi--) {
        const i = choice[gi][c]; if (i < 0) continue;
        const o = groups[gi].options[i];
        picks.push({ group: groups[gi], option: o }); cost += o.cost; cp += o.cp;
        c = Math.max(0, c - Math.floor(o.cp / unit));
      }
      return { ok: true, need, reach, cost, cp, picks: picks.reverse() };
    }
    return { reach, at };
  }

  /* ---------- skill levels, Stigma and the Daevanion boards ---------- */
  /* Combat Power for one skill level. READ 2026-12-15 in Aion 2 Maps' Build Analyzer on one Cleric at 180,000 by
     stepping a skill up and down; a Ranger at 276,000 shows the same 1,000 for level 20, so these look flat.
     - Active: 100 a level to 15 and 200 from 16, plus 400 at 12, 700 at 16 and 800 at 20 (the Specialty steps).
     - Passive: 100 a level to 14, 200 from 15 to 20, 300 from 21.
     - Stigma: 100 for each Stigma point the level costs (1, 2, 4, 8 a level in each block of five), plus 1,000, 1,500
       and 2,000 at levels 10, 15 and 20 (the perks), and 500 at level 5. Levels 5 to 20 were stepped one by one on a
       Ranger's Stigma (4 to 5 is 600, 5 to 9 are 200 each, 9 to 10 is 1,200); levels 1 to 4 follow the same rule. */
  const STIGMA_CAP = 20, STIGMA_SLOTS = 5, STIGMA_POINTS = 350, SHARD_KINAH = 250000, SHARDS_FOR_KINAH = 20;
  const stigmaPts = (n) => (n <= 5 ? 1 : n <= 10 ? 2 : n <= 15 ? 4 : 8);
  const SKILL_BONUS = { active: { 12: 400, 16: 700, 20: 800 }, passive: {}, stigma: { 5: 500, 10: 1000, 15: 1500, 20: 2000 } };
  function skillStep(kind, n) {
    if (n < 1) return 0;
    const base = kind === 'stigma' ? 100 * stigmaPts(n) : kind === 'passive' ? (n >= 21 ? 300 : n >= 15 ? 200 : 100) : (n >= 16 ? 200 : 100);
    return base + ((SKILL_BONUS[kind] || {})[n] || 0);
  }
  function skillCp(kind, level) { let t = 0; for (let n = 1; n <= level; n++) t += skillStep(kind, n); return t; }
  const stigmaCost = (from, to) => { let t = 0; for (let n = from + 1; n <= to; n++) t += stigmaPts(n); return t; };

  /* Stigma for one character. `skills` is the lookup's list; the five highest count as the slotted ones.
     `points` is the most Stigma points the character can hold (350 with a membership on 2026-12-15, 375 fills five).
     best: the levels that add the most Combat Power inside that budget (exact, a small knapsack). */
  function stigmaPlan(skills, points) {
    const mine = (skills || []).filter((k) => k.kind === 'stigma' && k.level > 0).sort((a, b) => b.level - a.level).slice(0, STIGMA_SLOTS);
    const rows = mine.map((k) => ({ name: k.name, level: Math.min(STIGMA_CAP, k.level) }));
    while (rows.length < STIGMA_SLOTS) rows.push({ name: '', level: 0, empty: true });
    let cp = 0, spent = 0;
    for (const r of rows) { r.cp = skillCp('stigma', r.level); r.gain = skillCp('stigma', STIGMA_CAP) - r.cp; r.pts = stigmaCost(r.level, STIGMA_CAP); cp += r.cp; spent += stigmaCost(0, r.level); }
    const full = { gain: rows.reduce((a, r) => a + r.gain, 0), pts: rows.reduce((a, r) => a + r.pts, 0) };
    const B = Math.max(0, Math.min(full.pts, Math.round((Number(points) || 0) - spent)));
    let best = new Float64Array(B + 1), pick = [];
    for (const r of rows) {
      const nb = Float64Array.from(best), ch = new Int8Array(B + 1).fill(-1);
      for (let to = r.level + 1; to <= STIGMA_CAP; to++) {
        const c = stigmaCost(r.level, to), g = skillCp('stigma', to) - r.cp;
        for (let b = c; b <= B; b++) if (best[b - c] + g > nb[b]) { nb[b] = best[b - c] + g; ch[b] = to; }
      }
      best = nb; pick.push(ch);
    }
    let b = 0; for (let i = 1; i <= B; i++) if (best[i] > best[b]) b = i;
    const out = { gain: best[b], pts: b, levels: rows.map((r) => r.level) };
    for (let i = rows.length - 1, left = b; i >= 0; i--) { const to = pick[i][left]; if (to > 0) { out.levels[i] = to; left -= stigmaCost(rows[i].level, to); } }
    rows.forEach((r, i) => { r.to = out.levels[i]; });
    return { rows, cp, spent, full, best: out, budget: B };
  }

  /* Daevanion. A node costs crystals by its grade; the four stat boards spend one pool, Ariel and Azphel their own.
     BOARD_W: the weight (a key of CPL, set by tune) for each stat a node can give. Aion 2 Maps prices a node with
     the same weight it gives that stat on gear: read on four characters' unopened nodes, 2026-12-15. PvE Damage
     Tolerance stands at Damage Tolerance's weight (a Rune's own steps show it: +54 for 0.5% at 114,000) and Boss
     Damage Tolerance at 0.67 of it (one Cleric). PvP and Status Effect stats and Multi-hit Resist add nothing, which
     is why Azphel's board is worth almost no Combat Power. Checked again 2026-12-21 on a 297,000 Ranger's boards:
     every PvP node and both Status Effect nodes read +0, and nothing else on them does. */
  const NODE_COST = { Common: 1, Rare: 2, Legend: 3, Unique: 4 };
  const BOARD_W = {
    'attack bonus': 'atk', 'pve attack': 'pveAtk', 'boss attack': 'bossAtk', 'critical hit': 'critHit', 'critical hit resist': 'critResist',
    'defense bonus': 'def', 'hp': 'hp', 'mp': 'mp', 'damage boost': 'db', 'pve damage boost': 'pveDb', 'boss damage boost': 'bossDb',
    'critical damage boost': 'critDmg', 'multi-hit chance': 'multiHit', 'combat speed': 'combatSpeed', 'double chance': 'dbl', 'perfect chance': 'perfect',
    'cooldown reduction': 'cdr', 'damage tolerance': 'tol', 'pve damage tolerance': 'tol', 'boss damage tolerance': 'bossTol',
    'critical damage tolerance': 'critTol', 'pve defense': 'pveDef', 'boss defense': 'bossDef', 'pve evasion': 'evasion', 'pve accuracy': 'acc',
    'weapon damage boost': 'wdb', 'attack increase': 'atkInc', 'penetration': 'pen',
    // names titles and wings use for stats the boards name differently (same weights)
    'accuracy bonus': 'acc', 'evasion bonus': 'evasion', 'block': 'block', 'defense (other)': 'def', 'front attack': 'flatPos', 'back attack': 'flatPos',
    'critical attack': 'flatCrit', 'front attack critical hit': 'flatPosCrit', 'back attack critical hit': 'flatPosCrit', 'natural hp regen': 'hpRegen',
    'natural mp regen': 'mpRegen', 'move speed': 'moveSpeed',
    // Marchutan (Season 2). READ 2026-12-21 in the Build Analyzer on a 297,000 Ranger: a node of Endurance +1% adds 45,
    // Restoration +1% 24, Endurance Penetration +1% 15; Weapon Damage Tolerance reads 187 for 1% on a Sync line and
    // HP increase 32 on an Amplify line. Restoration Penetration is NOT read (its nodes were only seen summed with
    // the road to them) and counts as 0.
    'weapon damage tolerance': 'wTol', 'hp increase': 'hpInc', 'endurance': 'endure', 'restoration': 'resto', 'endurance penetration': 'endurePen',
    // spellings gear, stones and Sync lines use, so a title, wing or node that names a stat this way is not dropped
    'attack': 'atk', 'defense': 'def', 'accuracy': 'acc', 'evasion': 'evasion', 'front defense': 'frontDef', 'back defense': 'backDef',
    'critical damage defense': 'critDef', 'defense increase': 'defInc', 'double resist': 'dblResist', 'perfect resist': 'perfectResist',
    'front attack damage boost': 'posDb', 'back attack damage boost': 'posDb', 'max attack': 'maxAtk', 'critical hit increase': 'critInc',
    'constitution': 'con', 'dexterity': 'dex', 'might': 'might', 'precision': 'precision',
    // titles (2026-12-21). The same read gives +0 for Power Shard Damage Bonus, Flight Speed, Combat and Out-of-Combat
    // Natural HP Regen, Out-of-Combat Natural MP and Stamina Regen: those stay out of the table on purpose.
    'stamina': 'stamina', 'block penetration': 'blockPen', 'hp potion recovery increase': 'potionInc', 'hp potion recovery': 'potion',
    'combat natural mp regen': 'mpRegen'
  };
  /* The pools, by the board's name: board ids differ by class (a Cleric's are 71 to 77, a Ranger's 31 to 37). */
  const BOARD_GROUPS = { stat: ['Nezekan', 'Zikel', 'Vaizel', 'Triniel'], ariel: ['Ariel'], azphel: ['Azphel'], marchutan: ['Marchutan'] };
  // what the game hands out today (Aion 2 Maps: stat, Ariel, Azphel 2026-12-15; Marchutan 2026-12-17, 90 once Dying Dramata's Nest opens)
  const CRYSTALS = { stat: 416, ariel: 180, azphel: 146, marchutan: 45 };
  const boardIds = (boards, group) => (boards || []).filter((b) => (BOARD_GROUPS[group] || []).indexOf(b.name) >= 0).map((b) => b.id);
  function effectCp(desc) {
    const m = /^(.*?)\s*\+\s*([\d.,]+)\s*(%?)$/.exec(String(desc || ''));
    if (!m) return { cp: 0, guess: false };
    const w = BOARD_W[m[1].trim().toLowerCase()];
    if (!w) return { cp: 0, guess: false };
    const key = Array.isArray(w) ? w[0] : w, f = Array.isArray(w) ? w[1] : 1; // [key, factor] is a guess
    return { cp: (CPL[key] || 0) * f * Number(m[2].replace(/,/g, '')), guess: Array.isArray(w) || !!CPL_GUESS[key] };
  }

  /* One pool of boards as a graph. `boards` and `skills` come from the lookup. A skill node is worth the level it
     adds, so it depends on how many of that skill's nodes are open: `lv0` is the skill's level with none of this
     pool's nodes. Neighbours are up, down, left and right (every open node NC lists reaches the start that way). */
  function boardModel(boards, skills, ids) {
    const byName = {}; for (const k of skills || []) byName[k.name] = k;
    const nodes = [], lv0 = {}, kindOf = {};
    for (const b of boards || []) {
      if (ids.indexOf(b.id) < 0 || !b.nodes) continue;
      const at = {};
      for (const n of b.nodes) {
        const start = n.t === 'Start', sk = n.t === 'SkillLevel' ? String(n.e[0] || '').replace(/\s*\+\s*\d+$/, '') : null;
        let cp = 0, guess = false;
        if (!sk) for (const d of n.e) { const x = effectCp(d); cp += x.cp; guess = guess || x.guess; }
        const nd = { i: nodes.length, board: b.id, boardName: b.name, id: n.id, r: n.r, c: n.c, grade: n.g, start, cost: start ? 0 : NODE_COST[n.g] || 1,
          was: start || !!n.o, skill: sk, stat: cp, guess, label: sk ? sk + ' +1' : n.e.join(', '), nb: [] };
        nodes.push(nd); at[n.r + ',' + n.c] = nd;
        if (sk) { kindOf[sk] = byName[sk] ? byName[sk].kind : n.g === 'Rare' ? 'passive' : 'active'; if (!(sk in lv0)) lv0[sk] = byName[sk] ? byName[sk].level : 0; if (n.o) lv0[sk]--; }
      }
      for (const nd of nodes) if (nd.board === b.id) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = at[(nd.r + dr) + ',' + (nd.c + dc)]; if (m) nd.nb.push(m.i); }
    }
    for (const k in lv0) lv0[k] = Math.max(0, lv0[k]);
    const M = { nodes, lv0, kindOf, ids };
    M.state = (open) => { const cnt = {}; let spent = 0; for (const n of nodes) if (open[n.i] && !n.start) { spent += n.cost; if (n.skill) cnt[n.skill] = (cnt[n.skill] || 0) + 1; } return { open, cnt, spent }; };
    M.now = () => M.state(nodes.map((n) => n.was));
    M.value = (s) => { let t = 0; for (const n of nodes) if (s.open[n.i] && !n.skill) t += n.stat; for (const k in s.cnt) t += skillCp(kindOf[k], lv0[k] + s.cnt[k]) - skillCp(kindOf[k], lv0[k]); return t; };
    M.total = nodes.reduce((a, n) => a + n.cost, 0);
    return M;
  }
  /* what opening one node adds. For a skill node it is the best average over the levels still to come, so a cheap
     level on the way to a dear one (19 on the way to 20) is not passed over. `exact` gives the next level alone. */
  function nodeGain(M, s, n, exact) {
    if (!n.skill) return n.stat;
    const kind = M.kindOf[n.skill], lv = M.lv0[n.skill] + (s.cnt[n.skill] || 0);
    if (exact) return skillStep(kind, lv + 1);
    let left = 0; for (const m of M.nodes) if (m.skill === n.skill && !s.open[m.i]) left++;
    let best = 0, sum = 0; for (let k = 1; k <= left; k++) { sum += skillStep(kind, lv + k); best = Math.max(best, sum / k); }
    return best;
  }
  const nodeLoss = (M, s, n) => (n.skill ? skillStep(M.kindOf[n.skill], M.lv0[n.skill] + (s.cnt[n.skill] || 0)) : n.stat);
  /* the cheapest way to every unopened node from what is open: crystals first, then the most Combat Power on the way */
  function reach(M, s, board) {
    const N = M.nodes, cost = new Float64Array(N.length).fill(Infinity), gain = new Float64Array(N.length), prev = new Int32Array(N.length).fill(-1), done = new Uint8Array(N.length);
    const idx = []; for (const n of N) if (board == null || n.board === board) { idx.push(n.i); if (s.open[n.i]) cost[n.i] = 0; }
    for (;;) {
      let u = -1; for (const i of idx) if (!done[i] && isFinite(cost[i]) && (u < 0 || cost[i] < cost[u] || (cost[i] === cost[u] && gain[i] > gain[u]))) u = i;
      if (u < 0) break; done[u] = 1;
      for (const v of N[u].nb) {
        if (s.open[v] || done[v]) continue;
        const c = cost[u] + N[v].cost, g = gain[u] + nodeGain(M, s, N[v]);
        if (c < cost[v] || (c === cost[v] && g > gain[v])) { cost[v] = c; gain[v] = g; prev[v] = u; }
      }
    }
    const out = [];
    for (const i of idx) if (!s.open[i] && isFinite(cost[i])) { const path = []; for (let v = i; v >= 0 && !s.open[v]; v = prev[v]) path.push(v); out.push({ node: N[i], cost: cost[i], gain: gain[i], path: path.reverse() }); }
    return out;
  }
  const openNode = (M, s, i) => { const n = M.nodes[i]; if (s.open[i]) return; s.open[i] = true; s.spent += n.cost; if (n.skill) s.cnt[n.skill] = (s.cnt[n.skill] || 0) + 1; };
  const shutNode = (M, s, i) => { const n = M.nodes[i]; s.open[i] = false; s.spent -= n.cost; if (n.skill) s.cnt[n.skill]--; };
  /* spend up to `budget` crystals, always on the road with the most Combat Power a crystal */
  function grow(M, s, budget) {
    const boards = [...new Set(M.nodes.map((n) => n.board))], cand = {};
    for (const b of boards) cand[b] = reach(M, s, b);
    for (;;) {
      let best = null;
      for (const b of boards) for (const x of cand[b]) if (x.gain > 0 && x.cost <= budget - s.spent + 1e-9 && (!best || x.gain / x.cost > best.gain / best.cost + 1e-12)) best = x;
      if (!best) break;
      for (const i of best.path) openNode(M, s, i);
      // a skill's nodes sit on several boards, so every board is read again after a skill node
      if (best.path.some((i) => M.nodes[i].skill)) for (const b of boards) cand[b] = reach(M, s, b); else cand[best.node.board] = reach(M, s, best.node.board);
    }
    return s;
  }
  /* can this open node be closed and leave every other open node on its board joined to the start? */
  function canShut(M, s, i) {
    const n = M.nodes[i]; if (n.start || !s.open[i]) return false;
    const seen = new Set(), st = []; let want = 0;
    for (const m of M.nodes) if (m.board === n.board && s.open[m.i] && m.i !== i) { want++; if (m.start) { st.push(m.i); seen.add(m.i); } }
    while (st.length) for (const v of M.nodes[st.pop()].nb) if (v !== i && s.open[v] && !seen.has(v)) { seen.add(v); st.push(v); }
    return seen.size === want;
  }
  /* The best board found for `budget` crystals (never fewer than are spent): keep what is open, or first close every
     end node worth less than a bar per crystal and spend what that frees; the bar that ends highest wins. A search,
     not a proof: `gain` is what it found, and 0 means it found nothing better. */
  function bestBoard(M, budget) {
    const now = M.now(), base = M.value(now), B = Math.max(budget || 0, now.spent);
    const copy = (s) => ({ open: s.open.slice(), cnt: Object.assign({}, s.cnt), spent: s.spent });
    const bars = [0, ...new Set(M.nodes.filter((n) => n.was && !n.start).map((n) => Math.round(nodeLoss(M, now, n) / n.cost * 100) / 100 + 0.01))].sort((a, b) => a - b);
    let best = null;
    for (const bar of bars) {
      const s = copy(now);
      for (let again = bar > 0; again;) {
        again = false;
        const weak = M.nodes.filter((n) => s.open[n.i] && !n.start && nodeLoss(M, s, n) / n.cost < bar).sort((a, b) => nodeLoss(M, s, a) / a.cost - nodeLoss(M, s, b) / b.cost);
        for (const n of weak) if (canShut(M, s, n.i)) { shutNode(M, s, n.i); again = true; break; }
      }
      grow(M, s, B);
      const v = M.value(s);
      if (!best || v > best.cp + 1e-9) best = { state: s, cp: v, bar };
    }
    const s = best.state, drop = [], take = [];
    for (const n of M.nodes) { if (n.was && !s.open[n.i]) drop.push(n); if (!n.was && s.open[n.i]) take.push(n); }
    return { cp: best.cp, base, gain: best.cp - base, spent: s.spent, was: now.spent, budget: B, drop, take, state: s };
  }
  /* everything on one pool: what is open, what every node would add, the best board at the crystals that exist */
  function boardPlan(boards, skills, group, crystals) {
    const M = boardModel(boards, skills, boardIds(boards, group));
    if (!M.nodes.length) return null;
    const now = M.now(), all = M.state(M.nodes.map(() => true)), base = M.value(now);
    const cap = Math.max(0, Number(crystals) || 0);
    // what each road adds for certain: its nodes opened in order, each skill level at its own price
    const buys = reach(M, now).map((x) => {
      const s = { open: now.open.slice(), cnt: Object.assign({}, now.cnt), spent: now.spent }; let g = 0;
      for (const i of x.path) { g += nodeGain(M, s, M.nodes[i], true); openNode(M, s, i); }
      return Object.assign(x, { gain: g });
    }).filter((x) => x.gain > 0).sort((a, b) => b.gain / b.cost - a.gain / a.cost);
    const pvp = group === 'azphel'; // a PvP board is not laid out for Combat Power, so no route is offered for it
    return { M, group, now, cp: base, spent: now.spent, total: M.total, full: { gain: M.value(all) - base, crystals: M.total - now.spent },
      same: pvp ? null : bestBoard(M, now.spent), best: pvp ? null : bestBoard(M, Math.max(cap, now.spent)), buys };
  }


  // Raising a Unique piece's Soul Binding Rate to 100%: ten Binds
  const BIND_STEPS = [[30000, 10], [42000, 12], [59000, 16], [83000, 21], [117000, 27], [164000, 36], [230000, 46], [322000, 60], [451000, 78], [632000, 102]];
  /* What binding a piece to 100% adds. Aion 2 Maps' Build Analyzer (2026-12-21): "a new line comes in lower and Soul
     Binding raises it" to the top of its range, and the Soul Binding Rate NC shows is the average place of a piece's
     stat lines in their ranges (a helm at 84.5% held three lines at the top and one 45% up; gloves, boots, a cloak and
     greaves agree within 2 points). So the gain is each stat line going from the value it reads to the slot list's
     top at the piece's item level. +1 skill lines do not move. NC rounds a percent line to 0.1, so a line within the
     rounding of its top counts as there, and so does a flat line one point short. `est` marks Heroic pieces: their tops are estimates (TIER). */
  /* What the Binds still owed cost. Each Bind is taken as a tenth of the rate, and the price as following the rate
     (a piece at 84% owes the last two steps): the client's table is ten rising steps, and how far one Bind moves a
     piece part of the way up is not read, so this is an ESTIMATE between 0% and 100%. A rate not read owes all ten.
     `worth` is what one Soul Codex is worth to you in Kinah (it does not trade). Heroic is priced as Unique. */
  function bindCost(rate, worth) {
    const r = rate == null || !isFinite(Number(rate)) ? 0 : Math.max(0, Math.min(100, Number(rate)));
    const binds = Math.min(BIND_STEPS.length, Math.ceil((100 - r) / 10 - 1e-9)), out = { binds, kinah: 0, codex: 0 };
    for (const st of BIND_STEPS.slice(BIND_STEPS.length - binds)) { out.kinah += st[0]; out.codex += st[1]; }
    out.cost = out.kinah + out.codex * Math.max(0, Number(worth) || 0);
    return out;
  }
  function bindGain(pool, ilvl, lines, rate) {
    const f = pool === 'bracelet' ? 1 : tierOf(Number(ilvl) || 94), out = { cp: 0, lines: [], est: isHeroic(Number(ilvl)) };
    if (!Array.isArray(lines) || !POOLS[pool] || (rate != null && Number(rate) >= 100)) return out;
    for (const ln of lines) {
      const key = LINE_KEYS[String(ln.name || '').trim().toLowerCase()], row = key && POOLS[pool].find((x) => x.k === key);
      if (!row) continue;
      const v = parseFloat(ln.value) || 0, top = PCT[key] ? Math.round(row.hi * f * 100) / 100 : Math.round(row.hi * f);
      // a flat line's top is a rounded estimate away from item level 86 (the analyzer's tops sit a point either side),
      // so a single point short is not counted
      const gap = top - v - (PCT[key] ? 0.05 : 1);
      if (gap > 1e-9) { const cp = lineCp(key, top - v); out.cp += cp; out.lines.push({ name: ln.name, value: v, top, pct: !!PCT[key], cp }); }
    }
    return out;
  }

  /* ---------- the slots outside the sixteen: Runes (23, 24), Amulet (22), Belt (17) ----------
     NC's lookup returns these at any Enhance level, so XTAB is exact for the items read (2026-12-15, levels 0 to 10,
     running totals of what Enhance has added). Any other item is a straight line from where it stands to its top
     level, which the lookup function reads (`top`), and carries est.
     Chances are Aion 2 Maps' read of the client: a Rune's +1 always lands, +2 to +10 run 80% down to 10% with no
     pity, and a failed Rune try destroys the Rune; every Belt and Amulet step is 100%. No Kinah cost is charted for
     any of them: the scrolls are not traded. */
  const XPOS = { 17: 'belt', 22: 'amulet', 23: 'rune', 24: 'rune' };
  const RUNE_ODDS = [null, 1, 0.8, 0.66, 0.5, 0.33, 0.25, 0.2, 0.15, 0.12, 0.1]; // by the level a try reaches
  const lin = (per) => Array.from({ length: 11 }, (_, i) => i * per);
  const XTAB = {
    310900001: { CombatSpeed: [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4], DefensePierce: [0, 0, 0, 0, 0, 50, 100, 150, 200, 300, 400], AdditionalHitRate: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4],
      PvEAmplifyDamage: [0, 0, 0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5], PvEDecreaseDamage: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] }, // Clash Rune
    311030001: { DefensePierce: lin(30), SealStoneAddDamage: lin(3) }, // Revelation Amulet
    215230001: { ArmorDefense: lin(30), HPMax: lin(50) } // Noble Belt
  };
  const XNAME = { CombatSpeed: 'Combat Speed', DefensePierce: 'Penetration', AdditionalHitRate: 'Multi-hit', PvEAmplifyDamage: 'PvE Damage Boost', PvEDecreaseDamage: 'PvE Damage Tolerance',
    SealStoneAddDamage: 'Power Shard Damage', ArmorDefense: 'Defense', HPMax: 'HP', AmplifyWeaponDamage: 'Weapon Damage Boost', Perfect: 'Perfect' };
  const XPCT = { CombatSpeed: 1, AdditionalHitRate: 1, PvEAmplifyDamage: 1, PvEDecreaseDamage: 1, AmplifyWeaponDamage: 1, Perfect: 1 };
  /* Combat Power for a point (or 1%) of each of NC's stat ids, on the character tune() was last called for.
     Penetration is 2.0 a point on all 30 characters read. PvE Damage Tolerance is Damage Tolerance's weight: the
     Rune's own steps (+54 for 0.5% at 114,000) land on it. Power Shard Damage showed 0. */
  const xWeight = (id) => ({ CombatSpeed: CPL.combatSpeed, DefensePierce: CPL.pen, AdditionalHitRate: CPL.multiHit, PvEAmplifyDamage: CPL.pveDb, PvEDecreaseDamage: CPL.tol,
    AmplifyWeaponDamage: CPL.wdb, Perfect: CPL.perfect, ArmorDefense: CPW.def, HPMax: CPW.hp })[id] || 0;
  /* x: { pos, id, name, level, cap, main: [{ id, extra }], top: [{ id, extra }] } as the page keeps it.
     Returns every step still open: { to, p, add: [{ id, name, v, pct }], cp, cum (Combat Power from today),
     chain (chance of getting there from today with no fail, Runes only) }. */
  function extraTrack(x) {
    const kind = XPOS[x.pos]; if (!kind) return null;
    const cap = Math.max(0, Math.min(10, Math.round(Number(x.cap) || 10))), level = Math.max(0, Math.min(cap, Math.round(Number(x.level) || 0)));
    let tab = XTAB[x.id], est = false;
    if (!tab) {
      est = true; tab = {};
      const top = {}; for (const m of x.top || []) top[m.id] = Number(m.extra) || 0;
      for (const m of x.main || []) {
        const a = Number(m.extra) || 0, b = top[m.id] == null ? a : top[m.id];
        tab[m.id] = Array.from({ length: 11 }, (_, i) => (i <= level ? (level ? a * i / level : 0) : a + (b - a) * (i - level) / Math.max(1, cap - level)));
      }
    }
    const steps = []; let cum = 0, chain = 1;
    for (let n = level + 1; n <= cap; n++) {
      const add = []; let cp = 0;
      for (const id in tab) { const v = (tab[id][n] || 0) - (tab[id][n - 1] || 0); if (Math.abs(v) > 1e-9) { add.push({ id, name: XNAME[id] || id, v, pct: !!XPCT[id] }); cp += v * xWeight(id); } }
      const p = kind === 'rune' ? RUNE_ODDS[n] : 1;
      cum += cp; chain *= p;
      steps.push({ to: n, p, add, cp, cum, chain: kind === 'rune' ? chain : null });
    }
    return { kind, pos: x.pos, name: x.name || '', level, cap, est, breaks: kind === 'rune', steps, left: cum };
  }

  /* ---------- Manastones and Soulstones ----------
     One engraving rolls every slot on the piece again and replaces the old set, so the only plan is "engrave until
     the set is worth at least this". Each line rolls a stat, then a tier that fixes its value.
     Superior (Aion 2 Maps' read of the Asian client): tiers 50/35/15%; Attack 3/5/10 and Critical Hit, Accuracy and
     Evasion 7/10/15 at 10% a stat; five damage lines (Damage Boost, Weapon, Critical, Front, Back) at 0.5% each for
     10/30/100 Boost, where 100 Boost is 1%.
     Intermediate is a weaker stone, not the same stone with worse luck: it rolls Attack 2/4/8 and Critical Hit,
     Accuracy and Evasion 6/9/13, and has no damage lines. Those values are read off the stones 14 public characters
     wear (Attack shows up as 1, 2, 3, 4, 5, 8 and 10: Lesser 1/3, Intermediate 2/4/8, Superior 3/5/10). Its tier
     odds are NOT published; the Superior 50/35/15 fits the Build Analyzer's figures for one piece on a 114,000
     Ranger (Intermediate against Superior: 0.68 of the gain a try and 0.80 of the 1-in-100 set; this gives 0.71
     and 0.78).
     The lines left over (HP, MP, Defense, Block, resists) are lumped as `other` at half a point of Attack each,
     fitted to the same page's Superior figures (the stones three characters wear read 4 to 33 there, most 8 to 21).
     Evasion is its flat 0.8 a point: the analyzer shows 8 for an Evasion +7 or +10 stone on all three (2026-12-17).
     It was 0.2 of Attack before, about seven times that, which made Evasion look like a line worth rolling for.
     STONE_MAX_TRIES: a bar that takes more engravings than this on average is not offered, because nobody clicks
     through thousands of cheap stones; past it the better stone is the way up. */
  const STONES = { superior: { name: 'Superior', tiers: [0.5, 0.35, 0.15], dmg: true, v: 'v' }, intermediate: { name: 'Intermediate', tiers: [0.5, 0.35, 0.15], dmg: false, v: 'vi', guess: true } };
  const STONE_MAX_TRIES = 500;
  const STONE_LINES = [{ k: 'atk', p: 0.1, v: [3, 5, 10], vi: [2, 4, 8] }, { k: 'critHit', p: 0.1, v: [7, 10, 15], vi: [6, 9, 13] }, { k: 'acc', p: 0.1, v: [7, 10, 15], vi: [6, 9, 13] }, { k: 'eva', p: 0.1, v: [7, 10, 15], vi: [6, 9, 13] }]
    .concat(['db', 'wdb', 'critDmg', 'posDb', 'posDb'].map((k) => ({ k, p: 0.005, v: [0.1, 0.3, 1], dmg: true })));
  const stoneW = (k) => ({ atk: CPW.atk, critHit: CPL.critHit, acc: CPL.acc, eva: CPL.evasion, db: CPW.db, wdb: CPL.wdb, critDmg: CPL.critDmg, posDb: CPL.posDb, hp: CPW.hp, def: CPW.def, other: 0.5 * CPW.atk })[k] || 0;
  const STONE_IDS = { WeaponFixingDamage: 'atk', Critical: 'critHit', Accuracy: 'acc', HPMax: 'hp', ArmorDefense: 'def' };
  const STONE_NAMES = { 'damage boost': 'db', 'weapon damage boost': 'wdb', 'critical damage boost': 'critDmg', 'front attack damage boost': 'posDb', 'back attack damage boost': 'posDb' };
  /* Combat Power of the stones a piece holds: [{ id, name, value }] as NC's lookup lists them */
  /* `val(k, v)`, where given, values v of stat k on another scale (the page passes damage: 1,000 points = 1%). */
  const stoneVal = (k, v) => v * stoneW(k);
  function stoneSetCp(stones, val) {
    const f = val || stoneVal; let cp = 0;
    for (const x of stones || []) {
      const v = parseFloat(x.value) || 0, k = STONE_IDS[x.id] || STONE_NAMES[String(x.name || '').toLowerCase()];
      cp += k ? f(k, STONE_NAMES[String(x.name || '').toLowerCase()] ? v / 100 : v) : /evasion/i.test(x.name || '') ? f('eva', v) : f('other', 1); // a line with no weight of its own counts as the leftover lump, as stoneDist rolls it
    }
    return cp;
  }
  /* every set an engraving of `slots` lines can leave, as [[Combat Power, chance]] sorted low to high */
  const DIST_MEMO = new Map(); // on the Combat Power scale a set's spread depends only on the weights: kept by them
  function stoneDist(kind, slots, val) {
    const memoKey = val ? null : kind + '|' + slots + '|' + ['atk', 'critHit', 'acc', 'eva', 'db', 'wdb', 'critDmg', 'posDb', 'hp', 'def', 'other'].map(stoneW).join(',');
    if (memoKey && DIST_MEMO.has(memoKey)) return DIST_MEMO.get(memoKey);
    const S = STONES[kind], line = new Map(), f = val || stoneVal; let left = 1;
    const put = (m, cp, p) => { const key = Math.round(cp); m.set(key, (m.get(key) || 0) + p); };
    for (const L of STONE_LINES) { if (L.dmg && !S.dmg) continue; L[S.v].forEach((v, i) => { put(line, f(L.k, v), L.p * S.tiers[i]); left -= L.p * S.tiers[i]; }); }
    put(line, f('other', 1), left);
    let d = new Map([[0, 1]]);
    for (let i = 0; i < slots; i++) { const n = new Map(); for (const [a, pa] of d) for (const [b, pb] of line) n.set(a + b, (n.get(a + b) || 0) + pa * pb); d = n; }
    const out = [...d].sort((x, y) => x[0] - y[0]);
    if (memoKey) { if (DIST_MEMO.size >= 60) DIST_MEMO.clear(); DIST_MEMO.set(memoKey, out); }
    return out;
  }
  /* "Engrave until the set is worth at least `bar`", for a spread of bars above what the piece holds.
     o: { kind, slots, held (Combat Power of the set today), cost (Kinah for one engraving: the stone and the fee) }
     Returns { mean, beats, rules: [{ bar, p, tries, kinah, value (the set you stop on, on average), gain }] }. */
  function stoneRules(o) {
    const d = stoneDist(o.kind, o.slots, o.val), held = o.held || 0, rules = [];
    let p = 0, pv = 0, mean = 0, beats = 0; const tail = [];
    for (let i = d.length - 1; i >= 0; i--) { p += d[i][1]; pv += d[i][0] * d[i][1]; tail[i] = [p, pv]; mean += d[i][0] * d[i][1]; if (d[i][0] > held) beats += d[i][1]; }
    let lastP = 2;
    for (let i = 0; i < d.length; i++) {
      const [tp, tpv] = tail[i]; if (d[i][0] <= held || tp < 1 / STONE_MAX_TRIES || tp > lastP * 0.8) continue;
      lastP = tp; rules.push({ bar: d[i][0], p: tp, tries: 1 / tp, kinah: o.cost / tp, value: tpv / tp, gain: tpv / tp - held });
    }
    return { mean, beats, rules };
  }

  /* How one held stone stands against what a Superior line rolls: 'strong' is a line only 15 in 100 rolls match,
     'weak' is below the average line, 'fine' is between. One engraving rerolls every slot, so a mark says what is
     carrying the set, not what can be kept. */
  function stoneMark(stone) {
    const cp = stoneSetCp([stone]), d = stoneDist('superior', 1);
    let mean = 0, atLeast = 0; for (const [v, p] of d) { mean += v * p; if (v >= cp - 0.5) atLeast += p; }
    return { cp, mark: cp > 0 && atLeast <= 0.15 ? 'strong' : cp < mean ? 'weak' : 'fine' };
  }
  /* engravings by which `share` of players have cleared a bar that one engraving clears with chance p */
  const triesBy = (p, share) => (p >= 1 ? 1 : Math.ceil(Math.log(1 - share) / Math.log(1 - p)));

  /* lowest listings on Nezekan, 2026-12-15 (aion2.exchange); weapons and armour take Manastones, accessories Soulstones */
  const STONE_PRICE = { mana: { superior: ['Superior Manastone', 690000], intermediate: ['Intermediate Manastone', 38000] }, soul: { superior: ['Superior Soulstone', 700000], intermediate: ['Intermediate Soulstone', 15000] } };
  const STONE_FEE = 500; // Kinah a slot for one engraving
  const stoneType = (slotKey) => (SLOT[slotKey] && (SLOT[slotKey].fam === 'jewel' || SLOT[slotKey].fam === 'bracelet') ? 'soul' : 'mana');

  /* Pets and the Pantheon. NC lists neither, but it gives each character's TOTAL of the primary attributes and the
     ten Pantheon stats (the lookup's `stats`). Take away what gear, stones, board nodes, Arcana and worn titles show
     and what is left is the part nothing lists. READ 2026-12-22 on 15 characters of two accounts:
     - Might, Dexterity, Constitution and Precision: the rest is the same on every character of an account and never
       above the number of pets in a family (one account read exactly 48 Precision; 48 Natura pets exist). A level-3
       pet gives 1 point: Cogni Might, Fera Dexterity, Varian Constitution, Natura Precision (Aion 2 Maps, pets
       guide). So the rest IS the count of level-3 pets, family by family. A level-3 pet also gives the flat stats
       in `flat`; what a pet below level 3 gives is not read, and counts as nothing here.
     - the ten Pantheon stats: the rest is the Pantheon screen (colossus, statues, artworks). Time read 51 on all 15.
     Owned titles and wings hold none of these stats in the lists collect.js keeps. */
  const MAIN_STATS = { might: 'might', dexterity: 'dex', constitution: 'con', precision: 'precision', justice: 'justice', freedom: 'freedom', illusion: 'illusion',
    life: 'life', time: 'time', destruction: 'destruction', death: 'death', wisdom: 'wisdom', destiny: 'destiny', space: 'space' };
  const PETS = [
    { key: 'might', fam: 'Cogni', stat: 'Might', total: 41, flat: [['hp', 30, 'HP'], ['critHit', 2, 'Critical Hit']] },
    { key: 'dex', fam: 'Fera', stat: 'Dexterity', total: 65, flat: [['acc', 2, 'Accuracy']] },
    { key: 'con', fam: 'Varian', stat: 'Constitution', total: 46, flat: [['evasion', 2, 'Evasion']] },
    { key: 'precision', fam: 'Natura', stat: 'Precision', total: 48, flat: [['critResist', 2, 'Critical Hit Resist']] }
  ];
  const PANTHEON = [['justice', 'Justice'], ['freedom', 'Freedom'], ['illusion', 'Illusion'], ['life', 'Life'], ['time', 'Time'], ['destruction', 'Destruction'],
    ['death', 'Death'], ['wisdom', 'Wisdom'], ['destiny', 'Destiny'], ['space', 'Space']];
  /* d: a lookup answer. Returns { key: points nothing listed explains } for the 14 stats, or null without `stats`. */
  function hiddenStats(d) {
    if (!d || !Array.isArray(d.stats) || !d.stats.length) return null;
    const seen = {}, num = (x) => parseFloat(String(x == null ? '' : x).replace(/,/g, '')) || 0;
    const nm = (s) => MAIN_STATS[String(s || '').replace(/\s*\[.*$/, '').trim().toLowerCase()];
    const add = (name, v) => { const k = nm(name); if (k) seen[k] = (seen[k] || 0) + num(v); };
    const eff = (desc) => { const m = /^(.*?)\s*\+\s*([\d.,]+)\s*%?$/.exec(String(desc || '')); if (m) add(m[1], m[2]); };
    for (const g of d.gear || []) {
      for (const m of g.main || []) { add(m.name, m.value); add(m.name, m.extra); }
      for (const l of g.lines || []) add(l.name, l.value);
      for (const s of g.stones || []) add(s.name, s.value);
    }
    for (const b of d.boards || []) for (const n of b.nodes || []) if (n.o && n.t === 'Stat') (n.e || []).forEach(eff);
    for (const c of d.arcana || []) if (c.stat) add(c.stat.name, num(c.stat.value) + num(c.stat.extra));
    for (const t of (d.titles || {}).worn || []) { (t.equip || []).forEach(eff); (t.own || []).forEach(eff); }
    const out = {};
    for (const s of d.stats) { const k = nm(s.name); if (k) out[k] = Math.max(0, Math.round((num(s.value) - (seen[k] || 0)) * 10) / 10); }
    return out;
  }
  /* Combat Power of one level-3 pet of a family, on the weights `tune` set */
  const petCp = (p) => (CPL[p.key] || 0) + p.flat.reduce((a, f) => a + (CPL[f[0]] || 0) * f[1], 0);
  const petCount = (p, hid) => Math.max(0, Math.min(p.total, Math.round((hid && hid[p.key]) || 0)));

  const api = { RUNG_ILVL, isHeroic, enhMax, HERO_CRAFT, HERO_REAL, heroQty, linesOf, rungFrom, TRANSFER_HEROIC_WORTH, transferCost, TRANSFER_WORTH, transferStones, GOLD_ILVL, GOLD_LINES, GOLD_PRICE, goldKey, isGoldSlot, enhanceBill, pieceRules, goldPlan, leftoverSync, stoneMark, triesBy, STONE_PRICE, STONE_FEE, stoneType, STONES, STONE_MAX_TRIES, STONE_LINES, stoneVal, stoneSetCp, stoneDist, stoneRules, XPOS, extraTrack, ILVLS, ENH_ODDS, AMP_ODDS, ENH_COST, AMP_COST, GAINS, SLOTS, SLOT, CPW, CPL, CPL_GUESS, tune, CP_UNIT, lineCp, metricOuts, freshLine, bestFresh,
    BASE, baseOf, baseAt, heldAt, LINES_CRAFTED, LINES_DROPPED, CRAFT, RUNGS, WEAPONS, MATS, rungOf, rungBill, craftRoad, swap, cheapest, POOLS, POOL_NAMES, TIER, tierOf, LINE_KEYS, BIND_STEPS, bindGain, bindCost,
    foldSmall, dmgKey, tries, enhOdds, ampCap, table, nearestIlvl, piece, steps, attemptCost, track, stretches, plan, syncOutcomes, syncRules, bestSync, cheapestSync, syncAdvice, dropKeys, chased,
    STIGMA_CAP, STIGMA_SLOTS, STIGMA_POINTS, SHARD_KINAH, SHARDS_FOR_KINAH, stigmaPts, stigmaCost, skillStep, skillCp, stigmaPlan,
    MAIN_STATS, PETS, PANTHEON, hiddenStats, petCp, petCount, NODE_COST, BOARD_W, BOARD_GROUPS, CRYSTALS, boardIds, effectCp, boardModel, nodeGain, nodeLoss, reach, bestBoard, boardPlan };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2K = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
