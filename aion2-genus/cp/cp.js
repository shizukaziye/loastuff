/* Aion 2 Genus Boards for Combat Power (www.loseii.com/aion2-genus/cp/)
   The same game as ../genus.js (five boards, nine slots, 4 crystals for each open slot plus the lock charge), but
   every line is priced in Combat Power instead of damage. Combat Power has no caps and no shared sums, so a line is
   worth weight x roll and the five boards can be solved one at a time.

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
  const BOARD_KEYS = ['cogni', 'fera', 'natura', 'varian', 'special'];
  const CLASSES = ['s15', 's369', 's4', 's7', 's28'], CLASS_N = [2, 3, 1, 1, 2], STRIDE = [16, 4, 2, 1, 48], NS = 144, K = 5;
  const CLASS_SLOTS = { s15: 'Slots 1 and 5', s28: 'Slots 2 and 8', s369: 'Slots 3, 6 and 9', s4: 'Slot 4', s7: 'Slot 7' };
  const SLOT_CLASS = [null, 's15', 's28', 's369', 's4', 's15', 's369', 's7', 's28', 's369'];
  const poolOf = (board, cls) => (cls === 's15' ? S15 : cls === 's28' ? S28 : cls === 's369' ? S369 : BOARDS[board][cls]);
  const lineName = (id, board) => (id === 'genusDb' ? BOARDS[board].name + ' Damage Boost' : id === 'genusTol' ? BOARDS[board].name + ' Damage Tolerance' : LINES[id].name);

  /* Combat Power for one point of each line, from A2K's table as tuned for a character. over: { lineId: weight }
     typed by the visitor wins. */
  function weights(CPL, over) {
    const w = {};
    for (const id in LINES) { const k = LINES[id].w; w[id] = over && over[id] != null && isFinite(over[id]) ? Math.max(0, Number(over[id])) : (k && CPL[k]) || 0; }
    return w;
  }

  /* ---- a slot's outcomes: probability p, value v (crystals = price x Combat Power) ---- */
  const ROLL = [0, 0.2, 0.4, 0.6, 0.75, 0.86, 0.93, 0.97, 0.99, 1];
  function classAtoms(pool, w, lam) {
    const out = [];
    for (const id of pool.lines) {
      const u = w[id]; if (!(u > 0)) continue;
      const ln = LINES[id];
      for (const g of ['heroic', 'unique']) {
        const r = g === 'heroic' ? ln.h : ln.u, P = G.ODDS[g] / pool.size;
        for (let i = 1; i < ROLL.length; i++) out.push({ p: P * (ROLL[i] - ROLL[i - 1]), v: lam * u * (r[0] + (r[1] - r[0]) * (ROLL[i - 1] + ROLL[i]) / 2) });
      }
    }
    return out;
  }
  function coarsen(atoms, m) {
    if (atoms.length <= m) return atoms;
    let lo = Infinity, hi = -Infinity;
    for (const a of atoms) { if (a.v < lo) lo = a.v; if (a.v > hi) hi = a.v; }
    const wd = (hi - lo) / m || 1, bins = [];
    for (const a of atoms) { const b = Math.min(m - 1, Math.floor((a.v - lo) / wd)); const t = bins[b] || (bins[b] = { p: 0, v: 0 }); t.p += a.p; t.v += a.p * a.v; }
    return bins.filter(Boolean).map((t) => ({ p: t.p, v: t.v / t.p }));
  }

  /* every way a press can land with 1 to 4 useful lines (the solver of ../genus.js, with slots 2 and 8 as a fifth class) */
  const GRID = [0, 0, 7, 3, 2];
  function enumerate(slots, grids, pnz, cb) {
    const n = slots.length; let z = 1;
    const open = [0, 0, 0, 0, 0];
    for (const c of slots) { z *= 1 - pnz[c]; open[c]++; }
    const cs = [], at = [], pos = [];
    function pick(start, k, depth, prob) {
      if (depth === k) {
        let mult = 1, run = 1;
        for (let d = 0; d < k; d++) { run = d > 0 && cs[d] === cs[d - 1] ? run + 1 : 1; mult *= (open[cs[d]] - run + 1) / run; }
        cb(prob * mult, cs, at, k); return;
      }
      for (let i = start; i <= n - (k - depth); i++) {
        if (i > 0 && slots[i] === slots[i - 1] && !(depth > 0 && pos[depth - 1] === i - 1)) continue;
        const c = slots[i], g = grids[k][c], inv = 1 / (1 - pnz[c]);
        cs[depth] = c; pos[depth] = i;
        for (let j = 0; j < g.length; j++) { at[depth] = g[j]; pick(i + 1, k, depth + 1, prob * g[j].p * inv); }
      }
    }
    for (let k = 1; k <= Math.min(4, n); k++) pick(0, k, 0, z);
  }
  const lk = (idx) => { const r = idx % 48; return [r >> 4, (r >> 2) & 3, (r >> 1) & 1, r & 1, Math.floor(idx / 48)]; };
  const validState = (idx) => { const c = lk(idx); return c[0] <= 2 && c[4] <= 2; };
  function openSlots(idx) {
    const c = lk(idx), out = [];
    for (let k = 0; k < K; k++) for (let i = c[k]; i < CLASS_N[k]; i++) out.push(k);
    return out;
  }
  const lockCount = (idx) => lk(idx).reduce((a, b) => a + b, 0);
  const pick = { mask: 0 };
  function bestOf(idx, W, cs, at, k) {
    let stop = 0;
    for (let i = 0; i < k; i++) stop += at[i].v;
    let best = stop, bm = 0;
    for (let m = 1; m < (1 << k); m++) {
      let sum = 0, j = idx;
      for (let i = 0; i < k; i++) if (m & (1 << i)) { sum += at[i].v; j += STRIDE[cs[i]]; }
      const v = sum + W[j];
      if (v > best + 1e-12) { best = v; bm = m; }
    }
    pick.mask = bm;
    return best;
  }
  /* W[state] = what one more press is worth from that state, in crystals; at or below zero means stop */
  function solveBoard(fine) {
    const pnz = fine.map((a) => a.reduce((t, x) => t + x.p, 0));
    const grids = [null, fine, fine.map((a) => coarsen(a, GRID[2])), fine.map((a) => coarsen(a, GRID[3])), fine.map((a) => coarsen(a, GRID[4]))];
    const W = new Float64Array(NS), op = [], oy = [];
    for (let idx = NS - 1; idx >= 0; idx--) {
      if (!validState(idx)) continue;
      const slots = openSlots(idx), c = G.pressCost(lockCount(idx));
      if (!slots.length) { W[idx] = -c; continue; }
      op.length = 0; oy.length = 0;
      enumerate(slots, grids, pnz, (prob, cs, at, k) => { op.push(prob); oy.push(bestOf(idx, W, cs, at, k)); });
      let sum = 0, pr = 0;
      for (let i = 0; i < op.length; i++) { sum += op[i] * oy[i]; pr += op[i]; }
      let w = sum - c;
      if (w > 0) {
        w = (sum - c) / pr;
        for (let it = 0; it < 60; it++) {
          let s2 = 0, p2 = 0;
          for (let i = 0; i < op.length; i++) if (oy[i] > w) { s2 += op[i] * oy[i]; p2 += op[i]; }
          const nw = (s2 - c) / p2;
          if (Math.abs(nw - w) < 1e-9) { w = nw; break; }
          w = nw;
        }
      }
      W[idx] = w;
    }
    return { W, grids, pnz };
  }
  /* follow the policy from a blank board: expected crystals, presses, value, and how many slots end up locked */
  function forward(sol) {
    const reach = new Float64Array(NS), W = sol.W;
    reach[0] = 1;
    const out = { cost: 0, presses: 0, v: 0, locks: 0 };
    for (let idx = 0; idx < NS; idx++) {
      const r = reach[idx];
      if (!validState(idx) || !(r > 0) || !(W[idx] > 0)) continue;
      const slots = openSlots(idx), c = G.pressCost(lockCount(idx)), w = W[idx];
      let pL = 0, v = 0, ends = 0;
      const tr = new Float64Array(NS);
      enumerate(slots, sol.grids, sol.pnz, (prob, cs, at, k) => {
        const y = bestOf(idx, W, cs, at, k);
        if (!(y > w)) return;
        pL += prob;
        const m = pick.mask;
        let j = idx, gv = 0, n = 0;
        for (let i = 0; i < k; i++) if (!m || (m & (1 << i))) { gv += at[i].v; n++; if (m) j += STRIDE[cs[i]]; }
        v += prob * gv;
        if (m && W[j] > 0) tr[j] += prob; else ends += prob * (lockCount(idx) + n);
      });
      if (!(pL > 0)) continue;
      out.cost += r * c / pL; out.presses += r / pL; out.v += r * v / pL; out.locks += r * ends / pL;
      for (let j = idx + 1; j < NS; j++) if (tr[j] > 0) reach[j] += r * tr[j] / pL;
    }
    return out;
  }

  /* ---- the plan at one price (lam = crystals you would pay for one point of Combat Power) ---- */
  function plan(w, lam) {
    const per = {}; let cost = 0, cp = 0, presses = 0;
    for (const b of BOARD_KEYS) {
      const fine = CLASSES.map((cl) => classAtoms(poolOf(b, cl), w, lam));
      const sol = solveBoard(fine), fw = sol.W[0] > 0 ? forward(sol) : { cost: 0, presses: 0, v: 0, locks: 0 };
      // from a blank board: the smallest roll of each line worth locking when it lands alone
      const aim = {};
      CLASSES.forEach((cl, k) => {
        const nx = sol.W[STRIDE[k]], min = Math.max(0, sol.W[0]) - Math.max(0, nx);
        aim[cl] = poolOf(b, cl).lines.filter((id) => w[id] > 0).map((id) => {
          const ln = LINES[id], need = min / (lam * w[id]);
          return { id, need, top: ln.h[1], cp: w[id] * ln.h[1], grade: need > ln.h[1] ? null : need <= ln.u[1] ? 'unique' : 'heroic' };
        }).sort((x, y) => y.cp - x.cp);
      });
      per[b] = { cost: fw.cost, presses: fw.presses, cp: fw.v / lam, locks: fw.locks, aim, press: sol.W[0] > 0 };
      cost += fw.cost; cp += fw.v / lam; presses += fw.presses;
    }
    return { lam, per, cost, cp, presses, kina: cost * G.KINA_PER_CRYSTAL };
  }
  const LADDER = [0.3, 0.6, 1, 1.6, 2.5, 4, 6, 9, 14, 21, 32, 48, 72, 110, 170, 260, 400, 650, 1000, 1600];
  function sweep(w, lams) { return (lams || LADDER).map((lam) => { const r = plan(w, lam); return { lam, cost: r.cost, cp: r.cp }; }); }
  function priceFor(pts, budget) {
    if (!(budget > pts[0].cost)) return pts[0].lam;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (budget <= b.cost) { const t = (Math.log(budget) - Math.log(Math.max(1, a.cost))) / (Math.log(b.cost) - Math.log(Math.max(1, a.cost)) || 1); return Math.exp(Math.log(a.lam) + t * (Math.log(b.lam) - Math.log(a.lam))); }
    }
    return pts[pts.length - 1].lam;
  }
  /* the plan that spends about this many crystals: the ladder gives a first price, a few bisection steps land it */
  function planFor(w, budget, pts) {
    pts = pts || sweep(w);
    let lam = priceFor(pts, budget), r = plan(w, lam), lo = null, hi = null;
    for (let it = 0; it < 6 && Math.abs(r.cost - budget) > 0.03 * budget; it++) {
      if (r.cost > budget) hi = lam; else lo = lam;
      if (lam >= pts[pts.length - 1].lam && r.cost < budget) break;
      lam = lo && hi ? Math.sqrt(lo * hi) : r.cost > budget ? lam / 1.3 : lam * 1.3;
      r = plan(w, lam);
    }
    return r;
  }
  /* every slot holding its best line at the top Heroic roll */
  function perfect(w) {
    let total = 0; const picks = {};
    for (const b of BOARD_KEYS) {
      picks[b] = [null];
      for (let i = 1; i <= 9; i++) {
        let best = null, bv = 0;
        for (const id of poolOf(b, SLOT_CLASS[i]).lines) { const v = w[id] * LINES[id].h[1]; if (v > bv) { bv = v; best = id; } }
        picks[b].push(best ? { line: best, roll: LINES[best].h[1], cp: bv } : null); total += bv;
      }
    }
    return { picks, total };
  }

  const api = { LINES, BOARDS, BOARD_KEYS, CLASSES, CLASS_N, CLASS_SLOTS, SLOT_CLASS, STRIDE, NS, poolOf, lineName, weights, classAtoms, solveBoard, forward,
    lk, lockCount, openSlots, validState, plan, sweep, priceFor, planFor, perfect, LADDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2GC = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
