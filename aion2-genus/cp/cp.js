/* Aion 2 Genus Boards for Combat Power: the table of lines behind the page's "Plan for: Combat Power" switch.
   The solver is ../genus.js's own (A2G.build): the same game, the same press cost, the same code, with slots 2 and 8
   as a fifth class and every line priced in Combat Power instead of damage. Combat Power has no caps and no shared
   sums, so a line is worth weight x roll.

   Needs A2G (../genus.js) for the press cost and grade odds, and A2K (/aion2-planner/kpd.js) for the Combat Power
   weights (`tune(cp)` fills them for a character of that Combat Power).

   What is READ and what is a GUESS:
   - Damage lines, their ranges and the slot sizes are ../genus.js's (see its README).
   - The defence lines of slots 2, 7 and 8 and HP, MP, Block and Evasion are named by Aion 2 Maps' Pet Genus guide and
     its calculator's name list, but nobody prints their Global ranges. Flat ones take the ranges NCSOFT publishes for
     the same line in Korea; percent ones take the range of the slot 4 line they mirror. All of those carry est: true
     and the page marks them.
   - Lines with no Combat Power weight in A2K (the genus Damage Boost and Tolerance lines, Power Shard Damage Bonus,
     Status Effect lines, Multi-hit Resist, Regeneration Penetration, Front and Back Attack Critical Hit Resist, Front
     and Back Attack Damage Tolerance) count as 0. */
(function (root) {
  'use strict';
  const G = root.A2G || (typeof require === 'function' ? require('../genus.js') : null);

  /* [name, unit, Heroic range, Unique range, key of A2K's weight table (null = no Combat Power), est] */
  const L = (name, unit, h, u, w, est) => ({ name, unit, h, u, w, est: !!est });
  const PCT = [1.5, 3], PCT_U = [1, 2];
  const LINES = {
    // slots 1 and 5
    atkBonus: L('Attack Bonus', '', [8, 16], [6, 12], 'atk'),
    maxAtk:   L('Max Attack', '', [10, 20], [8, 16], 'maxAtk'),
    pen:      L('Penetration', '', [100, 200], [75, 150], 'pen'),
    pveAtk:   L('PvE Attack', '', [10, 20], [8, 16], 'pveAtk'),
    bossAtk:  L('Boss Attack', '', [10, 20], [8, 16], 'bossAtk'),
    frontAtk: L('Front Attack', '', [10, 20], [8, 16], 'flatFront'),
    backAtk:  L('Back Attack', '', [10, 20], [8, 16], 'flatBack'),
    critAtk:  L('Critical Attack', '', [10, 20], [8, 16], 'flatCrit'),
    hp:       L('HP', '', [100, 200], [70, 140], 'hp', true),
    mp:       L('MP', '', [50, 100], [35, 70], 'mp', true),
    // slots 2 and 8
    frontDef: L('Front Defense', '', [100, 200], [80, 160], 'frontDef', true),
    backDef:  L('Back Defense', '', [100, 200], [80, 160], 'backDef', true),
    critDef:  L('Critical Damage Defense', '', [100, 200], [80, 160], 'critDef', true),
    pveDef:   L('PvE Defense', '', [100, 200], [80, 160], 'pveDef', true),
    bossDef:  L('Boss Defense', '', [100, 200], [80, 160], 'bossDef', true),
    def:      L('Defense Bonus', '', [80, 160], [60, 120], 'def', true),
    critRes:  L('Critical Hit Resist', '', [15, 30], [10, 20], 'critResist', true),
    frontCritRes: L('Front Attack Critical Hit Resist', '', [20, 40], [15, 30], null, true),
    backCritRes:  L('Back Attack Critical Hit Resist', '', [20, 40], [15, 30], null, true),
    hpInc:    L('HP increase', '%', [0.8, 1.6], [0.6, 1.2], 'hpInc', true),
    // slots 3, 6 and 9
    acc:      L('Accuracy Bonus', '', [20, 40], [15, 30], 'acc'),
    pveAcc:   L('PvE Accuracy', '', [25, 50], [20, 40], 'acc'),
    critHit:  L('Critical Hit', '', [15, 30], [10, 20], 'critHit'),
    frontCrit: L('Front Attack Critical Hit', '', [20, 40], [15, 30], 'flatPosCrit'),
    backCrit: L('Back Attack Critical Hit', '', [20, 40], [15, 30], 'flatPosCrit'),
    block:    L('Block', '', [25, 50], [20, 40], 'block', true),
    evasion:  L('Evasion Bonus', '', [20, 40], [15, 30], 'evasion', true),
    psdb:     L('Power Shard Damage Bonus', '', [8, 16], [6, 12], null),
    // slot 4
    pveDb:    L('PvE Damage Boost', '%', [2, 4], [1.5, 3], 'pveDb'),
    genusDb:  L('Genus Damage Boost', '%', [2.4, 4.8], [2, 4], null),
    db:       L('Damage Boost', '%', PCT, PCT_U, 'db'),
    dbl:      L('Double Chance', '%', PCT, PCT_U, 'dbl'),
    wdb:      L('Weapon Damage Boost', '%', PCT, PCT_U, 'wdb'),
    critDb:   L('Critical Damage Boost', '%', PCT, PCT_U, 'critDmg'),
    frontDb:  L('Front Attack Damage Boost', '%', PCT, PCT_U, 'posDb'),
    backDb:   L('Back Attack Damage Boost', '%', PCT, PCT_U, 'posDb'),
    multiHit: L('Multi-hit Chance', '%', PCT, PCT_U, 'multiHit'),
    perfect:  L('Perfect Chance', '%', PCT, PCT_U, 'perfect'),
    endurePen: L('Endurance Penetration', '%', PCT, PCT_U, 'endurePen', true),
    pveEva:   L('PvE Evasion', '', [20, 40], [15, 30], 'evasion', true),
    regenPen: L('Regeneration Penetration', '%', PCT, PCT_U, null, true),
    statusHit: L('Status Effect Chance', '%', PCT, PCT_U, null, true),
    // slot 7
    pveTol:   L('PvE Damage Tolerance', '%', [2, 4], [1.5, 3], 'tol', true),
    genusTol: L('Genus Damage Tolerance', '%', [2.4, 4.8], [2, 4], null, true),
    tol:      L('Damage Tolerance', '%', PCT, PCT_U, 'tol', true),
    critTol:  L('Critical Damage Tolerance', '%', PCT, PCT_U, 'critTol', true),
    wTol:     L('Weapon Damage Tolerance', '%', PCT, PCT_U, 'wTol', true),
    frontTol: L('Front Attack Damage Tolerance', '%', PCT, PCT_U, null, true),
    backTol:  L('Back Attack Damage Tolerance', '%', PCT, PCT_U, null, true),
    mhRes:    L('Multi-hit Resist', '%', PCT, PCT_U, null, true),
    perfRes:  L('Perfect Resist', '%', PCT, PCT_U, 'perfectResist', true),
    dblRes:   L('Double Resist', '%', PCT, PCT_U, 'dblResist', true),
    endure:   L('Endurance', '%', PCT, PCT_U, 'endure', true),
    resto:    L('Regeneration', '%', PCT, PCT_U, 'resto', true),
    statusRes: L('Status Effect Resist', '%', PCT, PCT_U, null, true)
  };

  /* The slot lists. size is how many lines the slot rolls at Unique or Heroic (../genus.js); lines are the ones named
     for it. Where fewer are named than the size, the rest are unknown and count as nothing. */
  const S15 = { size: 10, lines: ['atkBonus', 'maxAtk', 'pen', 'pveAtk', 'bossAtk', 'frontAtk', 'backAtk', 'critAtk', 'hp', 'mp'] };
  const S28 = { size: 12, lines: ['frontDef', 'backDef', 'critDef', 'pveDef', 'bossDef', 'def', 'critRes', 'frontCritRes', 'backCritRes', 'hpInc', 'hp', 'mp'] };
  const S369 = { size: 10, lines: ['acc', 'pveAcc', 'critHit', 'frontCrit', 'backCrit', 'block', 'evasion', 'psdb', 'hp', 'mp'] };
  const FLAT4 = ['critHit', 'acc', 'atkBonus'], COMMON4 = ['pveDb', 'genusDb', 'endurePen', 'pveEva', 'regenPen', 'statusHit'];
  const FLAT7 = ['critHit', 'acc'], COMMON7 = ['pveTol', 'genusTol', 'endure', 'resto', 'statusRes'];
  const s4 = (two) => ({ size: 14, lines: two.concat(COMMON4, FLAT4) });
  const s7 = (two) => ({ size: 14, lines: two.concat(COMMON7, FLAT7) });
  const BOARDS = {
    cogni:   { name: 'Cogni', s4: s4(['db', 'critDb']), s7: s7(['tol', 'critTol']) },
    fera:    { name: 'Fera', s4: s4(['db', 'wdb']), s7: s7(['tol', 'wTol']) },
    natura:  { name: 'Natura', s4: s4(['multiHit', 'perfect']), s7: s7(['mhRes', 'perfRes']) },
    varian:  { name: 'Varian', s4: s4(['frontDb', 'backDb']), s7: s7(['frontTol', 'backTol']) },
    special: { name: 'Special',
      s4: { size: 12, lines: ['dbl', 'db', 'critDb', 'frontDb', 'backDb'].concat(FLAT4) },
      s7: { size: 12, lines: ['dblRes', 'tol', 'critTol', 'frontTol', 'backTol'].concat(FLAT7) } }
  };
  /* Combat Power for one point of each line, from A2K's table as tuned for a character. over: { lineId: weight }
     typed by the visitor wins. */
  function weights(CPL, over) {
    const w = {};
    for (const id in LINES) { const k = LINES[id].w; w[id] = over && over[id] != null && isFinite(over[id]) ? Math.max(0, Number(over[id])) : (k && CPL[k]) || 0; }
    return w;
  }

  /* The solver's value unit is the damage page's "1%". For Combat Power one unit is SCALE points, so the same ladder
     of prices spans the same range of budgets. The page multiplies back before it shows a number. */
  const SCALE = 500;
  const api = G.build({ LINES, S15, S28, S369, BOARDS });
  api.SCALE = SCALE;
  api.weights = weights;
  /* inputs for api.valuer / api.plan: the weights in solver units */
  api.inputsFor = (CPL, over) => { const w = weights(CPL, over), o = {}; for (const id in w) o[id] = w[id] / SCALE; return { w: o }; };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2GC = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
