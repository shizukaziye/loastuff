/**
 * model/selector.js — "which epic astrogem should my selector pick?"
 *
 * An epic selector lets you choose ONE of six uncut epic gems: Order or Chaos,
 * at base cost 8, 9 or 10 (Stability / Solidity / Immutability on the Order side,
 * Corrosion / Distortion / Collapse on Chaos). The effect pair still rolls at
 * random. The right pick depends on the grid you already have: a strong set of
 * 9-costs is hard to beat with another 9, an Order side full of 8s may have room
 * for a 10, and so on. This module answers it for one character, per option:
 *
 *   1. CUT: draw a uniform-random effect pair and cut the epic gem (9 turns,
 *      3 rerolls) under the Advisor's own policy — the exact Bellman DP at the
 *      Grader's baseline and gold-per-damage, with the Advisor's Reset rule
 *      (model/cut-engine.js, the rollout the upgrade-cost and account studies use).
 *      A pair the Advisor would dismantle unprocessed counts as a gem that gave 0.
 *   2. SWAP: put the finished gem into the best slot of the character's own grid on
 *      its side — replacing an equipped gem, or filling an empty slot in a core with
 *      fewer than 4 — and measure the change in whole-grid damage (the same bucket
 *      and per-core order math as A.gridDamage). A swap must fit the core's
 *      willpower supply, and the core-point bands (10/14/17) are priced the way the
 *      roster studies' packer prices them, so a swap that knocks a core below 17
 *      is never an upgrade. Only gains count: a gem that upgrades nothing gives 0.
 *   3. AVERAGE over many cuts (stratified evenly over the 6 effect pairs, seeded
 *      per option so a page reload gives the same numbers).
 *
 * The headline per option is the expected grid-damage gain per selector, with how
 * often a cut lands an upgrade, how big it is when it lands, which equipped gem it
 * usually replaces, and the cutting gold spent per gem.
 *
 * Willpower supply: the character data does not say whether a core is Relic (15)
 * or Ancient (17). A core already using more than 15 is taken as 17; any other as
 * 15. Players fill their cores, so this matches the cores the upgrade-cost study
 * observed (every one packed exactly to 15 or 17).
 *
 * Dual-mode like model/cut-engine.js: Node require() (tests, tools) and a
 * browser/worker global (AstrogemSelector). The Grader runs it inside
 * model/selector-worker.js because each base cost needs a cold DP solve (~9 s).
 */
(function (root) {
  "use strict";

  var IS_NODE = typeof module !== "undefined" && module.exports;
  var A = IS_NODE ? require("./astrogem.js") : root.Astrogem;
  var DP = IS_NODE ? require("./dp.js") : root.AstrogemDP;
  var CE = IS_NODE ? require("./cut-engine.js") : root.AstrogemCut;

  var EPIC = A.RARITY.epic;   // { maxTurns: 9, maxRerolls: 3 }
  var COSTS = [8, 9, 10];
  var TYPES = ["order", "chaos"];
  var SLOTS_PER_CORE = 4;
  var DEFAULT_SAMPLES = 6000;

  // In-game names of the six selector choices (the Processing window's titles;
  // ocr/structural-engine.js GEM_TITLES).
  var GEM_NAMES = {
    order: { 8: "Stability", 9: "Solidity", 10: "Immutability" },
    chaos: { 8: "Corrosion", 9: "Distortion", 10: "Collapse" }
  };

  // Core-point band penalty: the roster studies' packer (tools/account-study.js
  // bandPenalty). A core under 17 loses its 17-point option, under 14 its 14 one,
  // under 10 its 10 one. Attached to the damage exponent, so -3% outweighs any
  // side-node trade and no swap that drops a core below a band it holds wins.
  function bandPenalty(pts) {
    if (pts >= 17) return 0;
    if (pts >= 14) return 0.03;
    if (pts >= 10) return 0.06;
    return 0.09;
  }

  function pairsOf(baseCost) {
    var pool = A.EFFECT_POOLS[baseCost], out = [];
    for (var i = 0; i < pool.length; i++)
      for (var j = i + 1; j < pool.length; j++) out.push([pool[i], pool[j]]);
    return out;
  }

  function costOf(g) { return A.willpowerCost(g.baseCost, g.willpowerLevel); }

  // DPS damage-line levels a gem adds to each stat bucket.
  function dpsLines(g) {
    var o = { atk: 0, add: 0, boss: 0 };
    [[g.effect1, g.effect1Level], [g.effect2, g.effect2Level]].forEach(function (p) {
      if (p[0] === "Attack Power") o.atk += p[1] || 0;
      else if (p[0] === "Additional Damage") o.add += p[1] || 0;
      else if (p[0] === "Boss Damage") o.boss += p[1] || 0;
    });
    return o;
  }
  function supLin(g) {
    return A.supportEffectScore(g.effect1, g.effect1Level) + A.supportEffectScore(g.effect2, g.effect2Level);
  }

  // ---------------- the grid, as a table of slots per side ----------------
  // gems: the character's equipped gems (the Grader's active preset). Invalid
  // configs are ignored. A core's side is the majority gemType of its gems (same
  // rule as the Grader's core sections).
  function buildGrid(gems, axis) {
    var support = (axis === "support");
    var valid = (gems || []).filter(function (g) { return A.validateConfig(g).valid; });
    var cores = {}, order = [];
    valid.forEach(function (g) {
      var k = A.coreKeyOf(g);
      if (!cores[k]) { cores[k] = { key: k, gems: [] }; order.push(k); }
      cores[k].gems.push(g);
    });
    var B = A.SCORING.baselines;
    var sums = { atk: 0, add: 0, boss: 0 };
    valid.forEach(function (g) {
      var l = dpsLines(g); sums.atk += l.atk; sums.add += l.add; sums.boss += l.boss;
    });
    var sides = { order: { slots: [], cores: [] }, chaos: { slots: [], cores: [] } };
    order.forEach(function (k) {
      var c = cores[k];
      var o = 0, ch = 0;
      c.gems.forEach(function (g) { if (g.gemType === "chaos") ch++; else o++; });
      var side = ch > o ? "chaos" : "order";
      if (ch === o) side = /chaos/i.test(c.gems[0].slot || "") ? "chaos" : "order";
      var pts = 0, used = 0;
      c.gems.forEach(function (g) { pts += g.orderLevel || 0; used += costOf(g); });
      var supply = used > 17 ? used : (used > 15 ? 17 : 15);
      var rate = support ? (Math.exp(A.supportOrderValueForCore(k) / 100) - 1) : B.order.perPoint;
      var core = { key: k, slot: c.gems[0].slot || null, pts: pts, used: used, supply: supply, rate: rate, count: c.gems.length };
      sides[side].cores.push(core);
      c.gems.forEach(function (g) {
        sides[side].slots.push({ core: core, old: g, headroom: supply - (used - costOf(g)) });
      });
      for (var e = c.gems.length; e < SLOTS_PER_CORE; e++) {
        sides[side].slots.push({ core: core, old: null, headroom: supply - used });
      }
    });
    return { axis: support ? "support" : "dps", sums: sums, sides: sides };
  }

  function bukTerm(stat, lvl) {
    var s = A.SCORING.baselines[stat];
    return Math.log((1 + s.other + lvl * (s.gridAdd / s.levels)) / (1 + s.other));
  }
  function coreTerm(rate, pts) {
    return Math.log(1 - bandPenalty(pts)) + Math.log(1 + rate * Math.max(0, pts - 17));
  }

  // Grid-damage change (% units; per-ally party % on the support axis) of putting
  // finished gem `cfg` into `slot`. -Infinity when the core's willpower can't hold it.
  function swapDelta(grid, slot, cfg) {
    if (costOf(cfg) > slot.headroom) return -Infinity;
    var X = slot.old, core = slot.core;
    var oldOrder = X ? (X.orderLevel || 0) : 0;
    var npts = core.pts - oldOrder + (cfg.orderLevel || 0);
    var d = coreTerm(core.rate, npts) - coreTerm(core.rate, core.pts);
    if (grid.axis === "support") {
      return 100 * d + supLin(cfg) - (X ? supLin(X) : 0);
    }
    var n = dpsLines(cfg), o = X ? dpsLines(X) : { atk: 0, add: 0, boss: 0 }, s = grid.sums;
    d += bukTerm("attackPower", s.atk - o.atk + n.atk) - bukTerm("attackPower", s.atk);
    d += bukTerm("additionalDamage", s.add - o.add + n.add) - bukTerm("additionalDamage", s.add);
    d += bukTerm("bossDamage", s.boss - o.boss + n.boss) - bukTerm("bossDamage", s.boss);
    return 100 * d;
  }

  // Best single swap of `cfg` into its side of the grid: { gain (>= 0), slot index or -1 }.
  function bestSwap(grid, cfg) {
    var slots = grid.sides[cfg.gemType === "chaos" ? "chaos" : "order"].slots;
    var best = 0, bi = -1;
    for (var i = 0; i < slots.length; i++) {
      var d = swapDelta(grid, slots[i], cfg);
      if (d > best + 1e-12) { best = d; bi = i; }
    }
    return { gain: best, slot: bi };
  }

  // ---------------- solvers ----------------
  // One Solver per base cost (its memo key omits baseCost — dp.js configKey);
  // gemType never enters the DP value, so Order and Chaos share it.
  function makeSolver(baseCost, opts) {
    return new DP.Solver(opts.baseline, opts.gpd, !!opts.rb,
      { axis: opts.axis === "support" ? "support" : "dps", maxTurns: EPIC.maxTurns });
  }
  // Solve every fresh pair of this cost up front (the cold tree), so the rollouts
  // after it are memo hits.
  function warmSolver(solver, baseCost) {
    pairsOf(baseCost).forEach(function (p) {
      solver.W({ baseCost: baseCost, gemType: "order", willpowerLevel: 1, orderLevel: 1,
        effect1: p[0], effect1Level: 1, effect2: p[1], effect2Level: 1 }, EPIC.maxTurns, EPIC.maxRerolls, 0);
    });
  }

  function slotLabel(grid, type, si) {
    if (si < 0) return null;
    var s = grid.sides[type].slots[si];
    if (!s.old) return { empty: true, core: s.core.slot };
    var g = s.old;
    var gr = (grid.axis === "support") ? A.supportGrade(g) : A.grade(g);
    return { empty: false, core: g.slot || s.core.slot, baseCost: g.baseCost, grade: gr };
  }

  // ---------------- one option ----------------
  // Cut `samples` epic gems of (type, cost) under `solver` and score each against `grid`.
  function evaluateOption(grid, solver, type, cost, samples) {
    var n = samples || DEFAULT_SAMPLES;
    var side = grid.sides[type];
    var base = { type: type, baseCost: cost, name: GEM_NAMES[type][cost], samples: n };
    if (!side.slots.length) {
      base.noSlots = true;
      base.meanGain = 0; base.se = 0; base.pUpgrade = 0; base.gainIfUp = 0;
      base.goldPerGem = 0; base.pDismantled = 0; base.replaces = null;
      return base;
    }
    var pairs = pairsOf(cost);
    var rand = CE.mulberry32(CE.fnv1a("selector:" + type + ":" + cost));
    var sum = 0, sumSq = 0, ups = 0, upSum = 0, gold = 0, dism = 0, hits = {};
    for (var i = 0; i < n; i++) {
      var pr = pairs[i % pairs.length];
      var res = CE.cutOneGem(solver, { baseCost: cost, gemType: type, effect1: pr[0], effect2: pr[1] }, rand, true);
      gold += res.spent;
      var g = 0;
      if (res.processes === 0 && res.resets === 0) dism++;   // dismantled unprocessed
      else {
        var bs = bestSwap(grid, res.cfg);
        g = bs.gain;
        if (g > 1e-9) { ups++; upSum += g; hits[bs.slot] = (hits[bs.slot] || 0) + 1; }
      }
      sum += g; sumSq += g * g;
    }
    var mean = sum / n;
    var varr = Math.max(0, sumSq / n - mean * mean);
    var topSlot = -1, topHits = 0;
    Object.keys(hits).forEach(function (k) { if (hits[k] > topHits) { topHits = hits[k]; topSlot = +k; } });
    base.meanGain = mean;
    base.se = Math.sqrt(varr / n);
    base.pUpgrade = ups / n;
    base.gainIfUp = ups ? upSum / ups : 0;
    base.goldPerGem = gold / n;
    base.pDismantled = dism / n;
    base.replaces = topSlot >= 0 ? slotLabel(grid, type, topSlot) : null;
    if (base.replaces) base.replaces.share = topHits / ups;
    return base;
  }

  // Rank the six results: best expected gain first; mark statistical ties with #1.
  function rank(results) {
    var live = results.slice().sort(function (a, b) { return b.meanGain - a.meanGain; });
    live.forEach(function (r, i) { r.rank = i + 1; r.tieWithBest = false; });
    var top = live[0];
    if (top && top.meanGain > 0) {
      live.forEach(function (r) {
        if (r === top) return;
        var band = 2 * Math.sqrt(top.se * top.se + r.se * r.se);
        r.tieWithBest = (top.meanGain - r.meanGain) <= band;
      });
    }
    return live;
  }

  // Synchronous whole run (Node / tests). opts: { axis, baseline, gpd, rb, samples,
  // onOption(result) }. The worker drives the same pieces with a solver cache.
  function selectorAdvice(gems, opts) {
    var grid = buildGrid(gems, opts.axis);
    var results = [];
    COSTS.forEach(function (cost) {
      var solver = makeSolver(cost, opts);
      warmSolver(solver, cost);
      TYPES.forEach(function (type) {
        var r = evaluateOption(grid, solver, type, cost, opts.samples);
        results.push(r);
        if (opts.onOption) opts.onOption(r);
      });
    });
    return { results: rank(results), grid: gridSummary(grid) };
  }

  function gridSummary(grid) {
    var out = {};
    TYPES.forEach(function (t) {
      out[t] = grid.sides[t].cores.map(function (c) {
        return { slot: c.slot, used: c.used, supply: c.supply, pts: c.pts, gems: c.count };
      });
    });
    return out;
  }

  var API = {
    COSTS: COSTS,
    TYPES: TYPES,
    GEM_NAMES: GEM_NAMES,
    DEFAULT_SAMPLES: DEFAULT_SAMPLES,
    bandPenalty: bandPenalty,
    buildGrid: buildGrid,
    swapDelta: swapDelta,
    bestSwap: bestSwap,
    makeSolver: makeSolver,
    warmSolver: warmSolver,
    evaluateOption: evaluateOption,
    rank: rank,
    gridSummary: gridSummary,
    selectorAdvice: selectorAdvice
  };

  if (IS_NODE) module.exports = API;
  else root.AstrogemSelector = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
