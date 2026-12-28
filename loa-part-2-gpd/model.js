/**
 * model.js — gold per 1% for every Part 2 growth system, and what a character
 * costs at each gold-per-1% bracket. One file for the page and for Node:
 *
 *   var m = Part2Model.create(GAME, given);     // GAME is data/game.json
 *   var systems = m.buildSystems(prices);       // one set of data/prices.json
 *   var sol = m.solve(systems, 1e6);            // the stops at 1M gold per 1%
 *
 * Damage is measured the house way (loa-gpd/docs/METHODOLOGY.md):
 * D = 100 · ln(multiplier), gold per 1% = gold / D. The multiplier is the
 * client's Combat Power formula (game.json, combatPower), which is exact on
 * what a character wears and is the best damage figure there is until someone
 * measures Part 2 on a dummy; where the two are known to part, docs/research.md
 * says so.
 *
 * A bracket G (gold per 1%) is read as a rule: in every system take the stop
 * that leaves the most over, D × G − gold. That is "buy every step that costs
 * G or less a percent", with a stretch nobody stops inside priced as one, and
 * it also picks between ways that are not one ladder — an infusion scroll of
 * one grade or another, then so many infusions. Systems share additive pools
 * (amplification, attack %, the infusion-line row, the gem row), so the stops
 * are solved together, one system at a time until none moves.
 *
 * Everything is bought: no owned materials, no weekly income, no bound gold.
 * Silver, untradable manuals and controllers are not gold and are not priced.
 * A tuning stone is priced at what the shop takes for it.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Part2Model = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var BRACKETS = [100e3, 250e3, 500e3, 1e6, 2.5e6, 5e6, 10e6, 25e6];
  var GROUPS = ["Slot honing", "Refining", "Refine lines", "Infusion", "Skill gems", "Relic books", "Ark Grid"];

  /**
   * Tuning stones cannot be traded: gold buys them only through the shop, a few
   * a week. A character is given this many weeks of the shop's stock, which comes
   * to half a reroll a line a week on both kinds of piece.
   */
  var LINE_WEEKS = 12;

  /** What the character is given for free, the same in every bracket. */
  var DEFAULT_GIVEN = {
    gearGrade: "ancient",       // refine fees and item levels are this grade's
    companionAttackPct: 2.0,    // base attack % from companions (median page)
    orbFlatAttack: 4300,        // the season orb's flat attack
    engravingSlotLevel: 0,      // untradable manuals; only nudges what a book step is worth
    engravings: ["Grudge", "Keen Blunt Weapon", "Raid Captain", "Adrenaline", "Cursed Doll"]
  };

  var N_GRID = [0, 1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90, 122, 160, 200, 265, 330, 400, 516, 650, 800, 1000, 1300, 1700, 2200, 3000];
  var LINE_SHORT = { weaponPowerPct: "WP%", flatAttack: "atk", mainStat: "stat", special: "special" };
  // weapon and vambrace take weapon stones, halidom and sigil treasure stones: same lines, same price, so one class
  var LINE_CLASSES = [
    { id: "weapon-type pieces, lines 1/2/4", pieceClass: "weaponTypes", pos: "A", count: 12 },
    { id: "weapon-type pieces, lines 3/5", pieceClass: "weaponTypes", pos: "B", count: 8 },
    { id: "armour, belt and accessories, lines 1/2/4", pieceClass: "others", pos: "A", count: 36 },
    { id: "armour, belt and accessories, lines 3/5", pieceClass: "others", pos: "B", count: 24 }
  ];

  function create(GAME, givenIn) {
    var GIVEN = {}, k;
    for (k in DEFAULT_GIVEN) GIVEN[k] = DEFAULT_GIVEN[k];
    for (k in (givenIn || {})) GIVEN[k] = givenIn[k];

    // ───────────────────────── slot honing ─────────────────────────

    /**
     * One level's expected cost with the best juice at each try. State is the sum
     * of failed rates so far (percent); at 215 the next try is sure. `force` pins
     * the juice choice (0 never, 1 always) instead of taking the cheaper.
     */
    function honeLevel(tab, i, P, force) {
      var H = GAME.slotHoning, rate = tab.ratePct[i];
      var base = tab.stones[i] * P.stone[tab.stone] + tab.fusion[i] * P.fusion + tab.gold[i];
      var juice = tab.juiceQty[i] * P.juice[tab.juice];
      var memo = {};
      function go(sum) {
        var key = Math.round(sum * 100);
        if (memo[key]) return memo[key];
        var out;
        if (sum >= H.artisanFullAtRateSum - 1e-9) out = { cost: base, tries: 1, juiced: 0 };
        else {
          out = null;
          for (var j = 0; j <= 1; j++) {
            if (force != null && j !== force) continue;
            var r = Math.min(100, rate * (1 + j)), p = r / 100;
            var next = p >= 1 ? { cost: 0, tries: 0, juiced: 0 } : go(sum + r);
            var c = { cost: base + j * juice + (1 - p) * next.cost, tries: 1 + (1 - p) * next.tries, juiced: j + (1 - p) * next.juiced };
            if (!out || c.cost < out.cost) out = c;
          }
        }
        memo[key] = out;
        return out;
      }
      var r0 = go(0);
      return {
        cost: r0.cost, tries: r0.tries, juiced: r0.juiced,
        perTry: base, juice: juice,
        stones: tab.stones[i] * r0.tries, fusion: tab.fusion[i] * r0.tries, gold: tab.gold[i] * r0.tries
      };
    }

    function honeTable(kind) { return GAME.slotHoning[kind]; }
    var HONE_SLOTS = [];
    ["weapon", "vambrace", "armor"].forEach(function (kind) {
      honeTable(kind).slots.forEach(function (slot) { HONE_SLOTS.push({ slot: slot, kind: kind }); });
    });

    // ───────────────────────── gear and refining ─────────────────────────

    var WEAPON_TYPES = Object.keys(GAME.gear.weaponPowerAt1680);
    var STAT_PIECES = Object.keys(GAME.gear.mainStatAt1675);

    function gearStats(refine, grade) {
      var g = GAME.gear, il = g.gradeItemLevel[grade || GIVEN.gearGrade] + 5 * refine;
      var wp = 0, ms = g.mainStatOutsideGear;
      WEAPON_TYPES.forEach(function (k) { wp += g.weaponPowerAt1680[k] * Math.pow(g.growthPerRefine, (il - 1680) / 5); });
      STAT_PIECES.forEach(function (k) { ms += g.mainStatAt1675[k] * Math.pow(g.growthPerRefine, (il - 1675) / 5); });
      return { wp: wp, ms: ms, itemLevel: il };
    }
    /** The same sums for a character whose pieces differ: gear is { slot: { grade, refine } } for all sixteen. */
    function pieceLevel(pc) { return GAME.gear.gradeItemLevel[pc.grade] + 5 * pc.refine; }
    function gearOf(gear) {
      var g = GAME.gear, wp = 0, ms = g.mainStatOutsideGear, sum = 0, i, il;
      for (i = 0; i < WEAPON_TYPES.length; i++) { il = pieceLevel(gear[WEAPON_TYPES[i]]); sum += il; wp += g.weaponPowerAt1680[WEAPON_TYPES[i]] * Math.pow(g.growthPerRefine, (il - 1680) / 5); }
      for (i = 0; i < STAT_PIECES.length; i++) { il = pieceLevel(gear[STAT_PIECES[i]]); sum += il; ms += g.mainStatAt1675[STAT_PIECES[i]] * Math.pow(g.growthPerRefine, (il - 1675) / 5); }
      return { wp: wp, ms: ms, itemLevel: sum / (WEAPON_TYPES.length + STAT_PIECES.length) };
    }
    /** Refine lines open on a character's Ancient pieces, by line class id: line k opens at refine k. */
    function lineCounts(gear) {
      var n = {}, pos = GAME.gear.lines.positions;
      LINE_CLASSES.forEach(function (lc) { n[lc.id] = 0; });
      for (var slot in gear) {
        var pc = gear[slot];
        if (pc.grade !== "ancient" || !pc.refine) continue;
        var cls = WEAPON_TYPES.indexOf(slot) >= 0 ? "weaponTypes" : "others";
        for (var c = 0; c < LINE_CLASSES.length; c++) {
          var lc = LINE_CLASSES[c];
          if (lc.pieceClass !== cls) continue;
          var ks = pos[lc.pos];
          for (var k = 0; k < ks.length; k++) if (ks[k] <= pc.refine) n[lc.id]++;
        }
      }
      return n;
    }
    function refineGold(level, grade) {
      var fee = GAME.gear.refineFee[grade || GIVEN.gearGrade];
      return level * (WEAPON_TYPES.length * fee.weaponTypes + STAT_PIECES.length * fee.others);
    }

    // what a line or a set is weighed against: a refine-3 character with a mid infusion row
    var g0 = gearStats(3);
    var REF = { lineBp: 1500, rawAttack: Math.sqrt(g0.ms * g0.wp / 6), ms: g0.ms };

    /** Every roll one refine line can come out as: kind, value, odds, and about what it is worth (ln). */
    function refineLineOutcomes(pieceClass, pos) {
      var LN = GAME.gear.lines, tab = LN[pos], flash = LN.flashPct / 100, outs = [], junk = 1;
      Object.keys(tab).forEach(function (kind) {
        var v = tab[kind][pieceClass], p = tab[kind].chancePct / 100;
        junk -= p;
        for (var i = 0; i < 6; i++) outs.push({ kind: kind, value: v[0] + (v[1] - v[0]) * i / 5, p: p * (1 - flash) / 6 });
        outs.push({ kind: kind, value: v[2], p: p * flash, flash: true });
      });
      outs.forEach(function (o) {
        o.ln = o.kind === "weaponPowerPct" ? 0.5 * o.value / 100 :
               o.kind === "flatAttack" ? o.value / REF.rawAttack :
               o.kind === "mainStat" ? 0.5 * o.value / REF.ms : o.value * GAME.combatPower.specialLinePointBp / 1e4;
      });
      outs.push({ kind: "none", value: 0, p: junk, ln: 0 });
      return outs;
    }

    /**
     * Refine lines. A line is rerolled until it is worth at least some floor, so a
     * stop is a floor: what the kept line is worth on average, and the rerolls it
     * takes from a first free roll. A stone is priced at what the shop takes for
     * it. A flash is counted as one more roll; that it then stays on the line is
     * left out, which undersells a reroll a little.
     */
    function refineLineOptions(pieceClass, pos, P) {
      var LN = GAME.gear.lines, outs = refineLineOutcomes(pieceClass, pos);
      var stone = pieceClass === "weaponTypes" ? P.stone.destruction : P.stone.guardian;
      var per = LN.stoneShop.stonesOfLifeEach * stone + LN.rerollGold[pieceClass];
      var floors = [0].concat(outs.map(function (o) { return o.ln; }).filter(function (x) { return x > 0; })
        .sort(function (a, b) { return a - b; }).filter(function (x, i, a) { return !i || x - a[i - 1] > 1e-9; }));
      var cap = LN.stoneShop.weeklyCap, lines = 5 * (pieceClass === "weaponTypes" ? 4 : 12);
      var most = LINE_WEEKS * (pieceClass === "weaponTypes" ? cap.weapon + cap.treasure : cap.armor + cap.accessory) / lines;
      return floors.map(function (floor) {
        var pKeep = 0, c = { weaponPowerPct: 0, flatAttack: 0, mainStat: 0, special: 0 }, least = {}, all = true;
        outs.forEach(function (o) {
          if (o.ln < floor - 1e-12) { if (o.kind !== "none") all = false; return; }
          pKeep += o.p;
          if (o.kind === "none") return;
          c[o.kind] += o.p * o.value;
          if (least[o.kind] == null || o.value < least[o.kind]) least[o.kind] = o.value;
        });
        for (var kk in c) c[kk] /= pKeep;
        var rerolls = (1 - pKeep) / pKeep;
        var words = all ? "any damage line" : "keep " + Object.keys(least).map(function (kk) {
          return LINE_SHORT[kk] + " ≥" + (+least[kk].toFixed(2)).toLocaleString("en-US");
        }).join(", ");
        return {
          label: floor ? words : "as rolled", pKeep: pKeep,
          floor: floor, rerolls: floor ? rerolls : 0, cost: floor ? rerolls * per : 0, contrib: c, per: per
        };
      }).filter(function (o) { return o.rerolls <= most + 1e-9; });
    }

    // ───────────────────────── infusion ─────────────────────────

    var INF = GAME.infusion;
    function rankMult(rank) { return 0.85 + 0.15 * rank; }

    /** Every roll one infusion line can come out as, with its odds. */
    function infusionLineOutcomes(kind) {
      var out = [{ p: INF.kindPct.none / 100, bp: null, flat: 0, ms: 0, kind: "none" }];
      ["skillPower", "skillDamage", "flatAttack", "mainStat"].forEach(function (kk) {
        INF.gradePct.forEach(function (gp, grade) {
          var o = { p: INF.kindPct[kk] / 100 * gp / 100, bp: null, flat: 0, ms: 0, kind: kk, grade: grade };
          if (kk === "flatAttack") o.flat = INF.rank1[kind].flatAttack[grade];
          else if (kk === "mainStat") o.ms = INF.rank1[kind].mainStat[grade];
          else o.bp = INF.lineBp[kind][kk][grade];
          out.push(o);
        });
      });
      return out;
    }
    function setOf(lines) {
      var s = { bp: new Array(12).fill(0), flat: 0, ms: 0 };
      lines.forEach(function (o) {
        if (o.bp) for (var r = 1; r <= 11; r++) s.bp[r] += o.bp[r - 1];
        s.flat += o.flat; s.ms += o.ms;
      });
      return s;
    }
    /** One number to rank saved sets by: about what the set is worth, in ln, at rank 6 on a mid character. */
    function setScore(s) {
      return s.bp[6] / 1e4 / (1 + REF.lineBp / 1e4) + s.flat * rankMult(6) / REF.rawAttack + 0.5 * s.ms * rankMult(6) / REF.ms;
    }
    var SET_CACHE = {};
    /** Every roll of three lines, as what it holds, with its odds. The order of the three does not matter, so each mix is kept once. */
    function allSets(kind) {
      if (SET_CACHE[kind]) return SET_CACHE[kind];
      var lines = infusionLineOutcomes(kind), sets = [], n = lines.length;
      for (var a = 0; a < n; a++) for (var b = a; b < n; b++) for (var c = b; c < n; c++) {
        var s = setOf([lines[a], lines[b], lines[c]]);
        var ways = a === b && b === c ? 1 : (a === b || b === c ? 3 : 6);
        s.p = ways * lines[a].p * lines[b].p * lines[c].p;
        s.score = setScore(s);
        sets.push(s);
      }
      sets.sort(function (x, y) { return x.score - y.score; });
      var cum = 0;
      sets.forEach(function (s) { s.lo = cum; cum += s.p; s.hi = cum; });
      return (SET_CACHE[kind] = sets);
    }
    /** Expected saved set after n infusions, keeping the better one, starting from `start` (a set or null). */
    function bestOfN(kind, n, start) {
      var sets = allSets(kind), e = { bp: new Array(12).fill(0), flat: 0, ms: 0 };
      function add(s, w) { for (var r = 1; r <= 11; r++) e.bp[r] += w * s.bp[r]; e.flat += w * s.flat; e.ms += w * s.ms; }
      var floor = start ? setScore(start) : -1, kept = 0;
      if (n === 0) { if (start) add(start, 1); return e; }
      for (var i = 0; i < sets.length; i++) {
        var s = sets[i], w = Math.pow(s.hi, n) - Math.pow(s.lo, n);
        if (w === 0) continue;
        if (start && s.score <= floor) kept += w; else add(s, w);
      }
      if (start) add(start, kept);
      return e;
    }
    /** Rank distribution after each count of infusions in `grid`, from `rank0` with no xp. Index 1..11. */
    function rankDist(rank0, grid) {
      var need = INF.xpToNextRank, xp = INF.xpPerInfusion, inst = INF.instantRankUpPct;
      var steps = [], off = [], tot = 0, r, j;
      for (r = 1; r <= 10; r++) { steps[r] = Math.ceil(need[r - 1] / xp[r - 1]); off[r] = tot; tot += steps[r]; }
      off[11] = tot; tot += 1;
      var cur = new Float64Array(tot), nxt = new Float64Array(tot), out = {}, max = grid[grid.length - 1], gi = 0;
      cur[off[rank0]] = 1;
      for (var n = 0; n <= max; n++) {
        while (gi < grid.length && grid[gi] === n) {
          var d = new Array(12).fill(0);
          for (r = 1; r <= 10; r++) for (j = 0; j < steps[r]; j++) d[r] += cur[off[r] + j];
          d[11] = cur[off[11]];
          out[n] = d; gi++;
        }
        nxt.fill(0);
        nxt[off[11]] = cur[off[11]];
        for (r = rank0; r <= 10; r++) {
          var q = inst[r - 1] / 100, up = off[r + 1];
          for (j = 0; j < steps[r]; j++) {
            var p = cur[off[r] + j];
            if (!p) continue;
            nxt[up] += p * q;
            if (j + 1 >= steps[r]) nxt[up] += p * (1 - q); else nxt[off[r] + j + 1] += p * (1 - q);
          }
        }
        var t = cur; cur = nxt; nxt = t;
      }
      return out;
    }
    /** Mean infusions from rank 1 to each rank 2..11 (index = rank). */
    function meanInfusionsToRank() {
      var grid = [], n, r; for (n = 0; n <= 1300; n++) grid.push(n);
      var d = rankDist(1, grid), mean = new Array(12).fill(0);
      for (n = 0; n < 1300; n++) {
        var below = 0;
        for (r = 1; r <= 10; r++) { below += d[n][r]; mean[r + 1] += below; }
      }
      return mean;
    }
    function meanInfusionsToMax() { return meanInfusionsToRank()[11]; }
    /** Infusions a rank takes when no try jumps, and the mean with the jump. */
    function rankSteps() {
      var rows = [];
      for (var r = 1; r <= 10; r++) {
        var s = Math.ceil(INF.xpToNextRank[r - 1] / INF.xpPerInfusion[r - 1]), q = INF.instantRankUpPct[r - 1] / 100;
        rows.push({ rank: r, xp: INF.xpToNextRank[r - 1], perInfusion: INF.xpPerInfusion[r - 1], jumpPct: q * 100, most: s, mean: (1 - Math.pow(1 - q, s)) / q });
      }
      return rows;
    }

    function linesSet(kind, lines) {
      return setOf(lines.map(function (l) { return { bp: INF.lineBp[kind][l[0]][l[1]], flat: 0, ms: 0 }; }));
    }
    function scrollSet(kind, grade) { return linesSet(kind, INF.scrolls.accessory[grade].lines); }
    var CURVE_CACHE = {};
    /**
     * The same curve from any start: a slot already at `rank0` holding `lines`
     * ([kind, grade] each, or none). `key` names the start for the cache.
     */
    function curveFrom(kind, key, rank0, lines) {
      var ck = kind + "|" + key;
      if (CURVE_CACHE[ck]) return CURVE_CACHE[ck];
      var set = lines && lines.length ? linesSet(kind, lines) : null, dist = rankDist(rank0, N_GRID);
      return (CURVE_CACHE[ck] = N_GRID.map(function (n) {
        var e = bestOfN(kind, n, set), d = dist[n];
        var c = { atkPct: 0, bp: 0, flat: 0, ms: 0 }, meanRank = 0;
        for (var r = 1; r <= 11; r++) {
          c.atkPct += d[r] * INF.rankAttackPctPerRank[kind] * (r - 1);
          c.bp += d[r] * e.bp[r];
          c.flat += d[r] * rankMult(r) * e.flat;
          c.ms += d[r] * rankMult(r) * e.ms;
          meanRank += d[r] * r;
        }
        return { infusions: n, contrib: c, meanRank: meanRank };
      }));
    }
    /**
     * What a slot of `kind` holds on average after each count of infusions in
     * N_GRID, from no scroll (grade 0) or a scroll of `grade`. Prices do not come
     * into it, so it is worked out once.
     */
    function infusionCurve(kind, grade) {
      var key = kind + ":" + grade;
      if (CURVE_CACHE[key]) return CURVE_CACHE[key];
      var rank0 = grade ? INF.scrolls.accessory[grade].rank : 1, set = grade ? scrollSet(kind, grade) : null;
      var dist = rankDist(rank0, N_GRID);
      return (CURVE_CACHE[key] = N_GRID.map(function (n) {
        var e = bestOfN(kind, n, set), d = dist[n];
        var c = { atkPct: 0, bp: 0, flat: 0, ms: 0 }, meanRank = 0;
        for (var r = 1; r <= 11; r++) {
          c.atkPct += d[r] * INF.rankAttackPctPerRank[kind] * (r - 1);
          c.bp += d[r] * e.bp[r];
          c.flat += d[r] * rankMult(r) * e.flat;
          c.ms += d[r] * rankMult(r) * e.ms;
          meanRank += d[r] * r;
        }
        return { infusions: n, contrib: c, meanRank: meanRank };
      }));
    }

    /** The options of one infusion slot: no scroll or a scroll of each grade, then n infusions. */
    function infusionOptions(slot, P) {
      var kind = INF.slots[slot];
      var market = slot.replace(/\d$/, "");
      var starts = [{ label: "no scroll", grade: 0, gold: 0 }];
      if (P.scroll[market]) Object.keys(INF.scrolls.accessory).forEach(function (g) {
        starts.push({ label: "grade " + g + " scroll", grade: +g, gold: P.scroll[market][g] + INF.scrolls.pheonFee * P.pheon });
      });
      var per = INF.coresPerInfusion * P.core[kind] + INF.goldPerInfusion[kind];
      var opts = [];
      starts.forEach(function (st) {
        infusionCurve(kind, st.grade).forEach(function (pt) {
          var n = pt.infusions;
          opts.push({
            label: st.label + (n ? " + " + n + " infusions" : (st.grade ? "" : ", untouched")),
            scroll: st.grade, infusions: n, meanRank: pt.meanRank,
            cost: st.gold + n * per, contrib: pt.contrib
          });
        });
      });
      return opts;
    }

    // ───────────────────────── the character ─────────────────────────

    function nodeBp(level, at120) { return Math.floor(level * at120 / 120); }

    /**
     * ln of everything gold moves in Combat Power. `ov` can swap the gear grade
     * or the engraving slot level for this one reading.
     */
    function lnCP(st, ov) {
      var CPg = GAME.combatPower, gs = st.gear ? gearOf(st.gear) : gearStats(st.refine, ov && ov.grade);
      var slotLevel = ov && ov.slotLevel != null ? ov.slotLevel : GIVEN.engravingSlotLevel;
      var amp = 0, i;
      for (i = 0; i < HONE_SLOTS.length; i++) { var h = HONE_SLOTS[i], lv = st.hone[h.slot]; if (lv) amp += GAME.slotHoning[h.kind].ampTotal[lv - 1]; }
      var atk = GIVEN.companionAttackPct, gemBp = 0;
      for (i = 0; i < st.gems.length; i++) { atk += GAME.gems.attackPct[st.gems[i]]; gemBp += CPg.gemBp[st.gems[i]]; }
      var flat = GIVEN.orbFlatAttack, ms = gs.ms, lineBp = 0, wpPct = 0, special = 0;
      for (var slot in st.inf) { var c = st.inf[slot]; atk += c.atkPct; lineBp += c.bp; flat += c.flat; ms += c.ms; }
      var open = st.lineFloor ? lineCounts(st.gear) : null;
      for (var id in st.lines) {
        var rl = st.lines[id], ln0 = open ? open[id] : rl.n;
        wpPct += ln0 * rl.c.weaponPowerPct; flat += ln0 * rl.c.flatAttack; ms += ln0 * rl.c.mainStat; special += ln0 * rl.c.special;
      }
      var base = (Math.sqrt(ms * gs.wp * (1 + wpPct / 100) / 6) + flat) * (1 + amp / CPg.ampPerUnit) * (1 + atk / 100);
      var ln = Math.log(base) + Math.log(1 + gemBp / 1e4) + Math.log(1 + lineBp / 1e4) +
               Math.log(1 + special * CPg.specialLinePointBp / 1e4);
      for (i = 0; i < GIVEN.engravings.length; i++) {
        ln += Math.log(1 + (CPg.engravingBp.relicStep[st.books[GIVEN.engravings[i]]] + CPg.engravingBp.perSlotLevel * (st.slotLevels ? st.slotLevels[i] : slotLevel)) / 1e4);
      }
      var band = st.nodes || GAME.arkGrid.bands[st.grid];
      ln += Math.log(1 + nodeBp(band.attack, CPg.nodeBp.attackAt120) / 1e4) +
            Math.log(1 + nodeBp(band.additional, CPg.nodeBp.additionalAt120) / 1e4) +
            Math.log(1 + nodeBp(band.boss, CPg.nodeBp.bossAt120) / 1e4);
      return ln;
    }

    function givenFactor() {
      var CPg = GAME.combatPower, given = (1 + CPg.statPointBp * CPg.statPoints / 1e4) * (1 + CPg.cardsBp / 1e4);
      CPg.givenCoreBp.forEach(function (bp) { given *= 1 + bp / 1e4; });
      return given;
    }

    /**
     * Combat Power itself, for reading a bracket against a raid's entry figure.
     * What gold does not buy is taken as given: full cards, the usual stat points,
     * six Relic cores at 17 points, and the engraving slot level passed in.
     */
    function combatPower(st, slotLevel, grade) {
      var CPg = GAME.combatPower;
      return CPg.k * CPg.levelFactorAt70 * Math.exp(lnCP(st, { slotLevel: slotLevel, grade: grade })) * givenFactor();
    }

    /** The same figure taken apart: every term of the formula as this character has it. */
    function cpParts(st, ov) {
      var CPg = GAME.combatPower, gs = st.gear ? gearOf(st.gear) : gearStats(st.refine, ov && ov.grade);
      var slotLevel = ov && ov.slotLevel != null ? ov.slotLevel : GIVEN.engravingSlotLevel;
      var open = st.lineFloor ? lineCounts(st.gear) : null;
      var p = { amp: 0, atkPct: GIVEN.companionAttackPct, gemBp: 0, flat: GIVEN.orbFlatAttack, ms: gs.ms, wp: gs.wp, lineBp: 0, wpPct: 0, special: 0, itemLevel: gs.itemLevel };
      HONE_SLOTS.forEach(function (h) { var lv = st.hone[h.slot]; if (lv) p.amp += honeTable(h.kind).ampTotal[lv - 1]; });
      st.gems.forEach(function (lv) { p.atkPct += GAME.gems.attackPct[lv]; p.gemBp += CPg.gemBp[lv]; });
      for (var slot in st.inf) { var c = st.inf[slot]; p.atkPct += c.atkPct; p.lineBp += c.bp; p.flat += c.flat; p.ms += c.ms; }
      for (var id in st.lines) {
        var rl = st.lines[id], ln0 = open ? open[id] : rl.n;
        p.wpPct += ln0 * rl.c.weaponPowerPct; p.flat += ln0 * rl.c.flatAttack; p.ms += ln0 * rl.c.mainStat; p.special += ln0 * rl.c.special;
      }
      p.raw = Math.sqrt(p.ms * p.wp * (1 + p.wpPct / 100) / 6);
      p.baseAttack = (p.raw + p.flat) * (1 + p.amp / CPg.ampPerUnit) * (1 + p.atkPct / 100);
      var band = st.nodes || GAME.arkGrid.bands[st.grid];
      p.rows = [
        { name: "Skill gems", bp: p.gemBp },
        { name: "Infusion lines", bp: p.lineBp },
        { name: "Special refine lines", bp: p.special * CPg.specialLinePointBp }
      ];
      GIVEN.engravings.forEach(function (e, i) {
        p.rows.push({ name: e, engraving: true, bp: CPg.engravingBp.relicStep[st.books[e]] + CPg.engravingBp.perSlotLevel * (st.slotLevels ? st.slotLevels[i] : slotLevel) });
      });
      p.rows.push({ name: "Ark Grid, attack node", bp: nodeBp(band.attack, CPg.nodeBp.attackAt120) });
      p.rows.push({ name: "Ark Grid, additional damage node", bp: nodeBp(band.additional, CPg.nodeBp.additionalAt120) });
      p.rows.push({ name: "Ark Grid, boss damage node", bp: nodeBp(band.boss, CPg.nodeBp.bossAt120) });
      p.givenRows = [
        { name: "Combat stats, " + CPg.statPoints.toLocaleString("en-US") + " points", bp: CPg.statPointBp * CPg.statPoints },
        { name: "Cards", bp: CPg.cardsBp }
      ];
      CPg.givenCoreBp.forEach(function (bp, i) { p.givenRows.push({ name: "Ark Grid core " + (i + 1), bp: bp }); });
      var mult = 1;
      p.rows.concat(p.givenRows).forEach(function (r) { mult *= 1 + r.bp / 1e4; });
      p.rowsProduct = mult;
      p.cp = CPg.k * CPg.levelFactorAt70 * p.baseAttack * mult;
      return p;
    }

    function emptyState() {
      var st = { hone: {}, refine: 0, inf: {}, gems: [], books: {}, grid: 0, lines: {} };
      HONE_SLOTS.forEach(function (h) { st.hone[h.slot] = 0; });
      Object.keys(INF.slots).forEach(function (s) { st.inf[s] = { atkPct: 0, bp: 0, flat: 0, ms: 0 }; });
      for (var i = 0; i < GAME.gems.count; i++) st.gems.push(0);
      GIVEN.engravings.forEach(function (e) { st.books[e] = 0; });
      return st;
    }
    function cloneState(st) { return JSON.parse(JSON.stringify(st)); }

    /**
     * Every system as a list of stops, each with its gold from nothing and a
     * function that puts it on a state.
     */
    function buildSystems(P) {
      var systems = [];

      HONE_SLOTS.forEach(function (h) {
        var tab = honeTable(h.kind), cum = 0, opts = [{ label: "+0", cost: 0, level: 0 }], detail = [];
        for (var i = 0; i < 25; i++) {
          var d = honeLevel(tab, i, P); cum += d.cost; detail.push(d);
          opts.push({ label: "+" + (i + 1), cost: cum, level: i + 1 });
        }
        systems.push({
          id: "hone:" + h.slot, group: "Slot honing", name: h.slot, kind: h.kind, options: opts, detail: detail,
          apply: function (st, o) { st.hone[h.slot] = o.level; }
        });
      });

      var ropts = [];
      for (var r = 0; r <= GAME.gear.maxRefine; r++) ropts.push({ label: "refine " + r, cost: refineGold(r), level: r });
      systems.push({
        id: "refine", group: "Refining", name: "all 16 pieces", options: ropts,
        apply: function (st, o) { st.refine = o.level; }
      });

      LINE_CLASSES.forEach(function (lc) {
        var lopts = refineLineOptions(lc.pieceClass, lc.pos, P).map(function (o) {
          return { label: o.label, cost: o.cost * lc.count, rerolls: o.rerolls, floor: o.floor, contrib: o.contrib, pKeep: o.pKeep };
        });
        systems.push({
          id: "line:" + lc.id, group: "Refine lines", name: lc.id, count: lc.count, pieceClass: lc.pieceClass, options: lopts,
          apply: function (st, o) { st.lines[lc.id] = { n: lc.count, c: o.contrib }; }
        });
      });

      Object.keys(INF.slots).forEach(function (slot) {
        systems.push({
          id: "inf:" + slot, group: "Infusion", name: slot, kind: INF.slots[slot],
          options: infusionOptions(slot, P).sort(function (a, b) { return a.cost - b.cost; }),
          apply: function (st, o) { st.inf[slot] = o.contrib; }
        });
      });

      for (var gi = 0; gi < GAME.gems.count; gi++) (function (gi) {
        var gopts = [];
        for (var lv = 0; lv <= 12; lv++) gopts.push({ label: lv ? "level " + lv : "none", cost: P.gem[lv], level: lv });
        systems.push({
          id: "gem:" + gi, group: "Skill gems", name: "gem " + (gi + 1), options: gopts,
          apply: function (st, o) { st.gems[gi] = o.level; }
        });
      })(gi);

      GIVEN.engravings.forEach(function (e) {
        var bopts = [];
        for (var s = 0; s <= GAME.engravings.steps; s++)
          bopts.push({ label: s * GAME.engravings.booksPerStep + " books", cost: s * GAME.engravings.booksPerStep * P.book[e], level: s });
        systems.push({
          id: "book:" + e, group: "Relic books", name: e, options: bopts,
          apply: function (st, o) { st.books[e] = o.level; }
        });
      });

      systems.push({
        id: "grid", group: "Ark Grid", name: "side nodes",
        options: GAME.arkGrid.bands.map(function (b, i) { return { label: b.rank, cost: b.goldTotal * (P.arkGridScale || 1), level: i }; }),
        apply: function (st, o) { st.grid = o.level; }
      });
      return systems;
    }

    /** The stops of every system at G gold per 1%, solved together. */
    function solve(systems, G) {
      var st = emptyState(), pick = {};
      systems.forEach(function (s) { pick[s.id] = 0; s.apply(st, s.options[0]); });
      for (var round = 0; round < 60; round++) {
        var moved = false;
        systems.forEach(function (s) {
          var best = -1, bestU = -Infinity;
          s.options.forEach(function (o, i) {
            s.apply(st, o);
            var u = 100 * lnCP(st) * G - o.cost;
            if (u > bestU + 1e-6) { bestU = u; best = i; }
          });
          if (best !== pick[s.id]) moved = true;
          pick[s.id] = best;
          s.apply(st, s.options[best]);
        });
        if (!moved) break;
      }
      return { pick: pick, state: st, ln: lnCP(st) };
    }

    /** A given set of stops, as solve() returns one. */
    function evaluate(systems, pick) {
      var st = emptyState();
      systems.forEach(function (s) { s.apply(st, s.options[pick[s.id]]); });
      return { pick: pick, state: st, ln: lnCP(st) };
    }

    function maxPick(systems) {
      var pick = {};
      systems.forEach(function (s) {
        if (s.group === "Infusion") {
          // rank 11 on average and no line hunting past it: the dearest start, 516 infusions
          var best = 0;
          s.options.forEach(function (o, i) { if (o.infusions === 516 && o.cost > s.options[best].cost) best = i; });
          pick[s.id] = best;
        } else if (s.group === "Refine lines") pick[s.id] = Math.min(1, s.options.length - 1);   // any damage line; the top floor is hundreds of stones a line
        else pick[s.id] = s.options.length - 1;
      });
      return pick;
    }

    /** A system's gain on its own, D%, with every other system held where `st` has it. */
    function gainOf(s, st, from, to) {
      s.apply(st, s.options[from]); var a = lnCP(st);
      s.apply(st, s.options[to]); var b = lnCP(st);
      return 100 * (b - a);
    }

    /** A ladder system's steps, each stretch nobody stops inside priced as one (loa-gpd/lookup.js poolLadder). */
    function ladder(s, solved) {
      var st = cloneState(solved.state), rows = [];
      for (var i = 1; i < s.options.length; i++) {
        rows.push({ from: s.options[i - 1].label, to: s.options[i].label, fromIndex: i - 1, toIndex: i, gold: s.options[i].cost - s.options[i - 1].cost, damage: gainOf(s, st, i - 1, i) });
      }
      var groups = [];
      function rate(g) { return g.damage > 0 ? g.gold / g.damage : Infinity; }
      rows.forEach(function (r) {
        groups.push({ from: r.from, to: r.to, fromIndex: r.fromIndex, toIndex: r.toIndex, gold: r.gold, damage: r.damage });
        while (groups.length > 1 && rate(groups[groups.length - 1]) < rate(groups[groups.length - 2])) {
          var b = groups.pop(), a = groups[groups.length - 1];
          a.to = b.to; a.toIndex = b.toIndex; a.gold += b.gold; a.damage += b.damage;
        }
      });
      return groups;
    }

    /** One level at a time, unpooled: gold and D% of each step beside `solved`. */
    function steps(s, solved) {
      var st = cloneState(solved.state), rows = [];
      for (var i = 1; i < s.options.length; i++) {
        rows.push({ from: s.options[i - 1].label, to: s.options[i].label, gold: s.options[i].cost - s.options[i - 1].cost, damage: gainOf(s, st, i - 1, i) });
      }
      return rows;
    }

    /**
     * For a system that is not one ladder (an infusion slot): the ways no cheaper
     * way beats, then the corners of that curve, which are what some bracket picks.
     */
    function frontier(s, solved) {
      var st = cloneState(solved.state);
      var pts = s.options.map(function (o, i) { return { o: o, index: i, d: gainOf(s, st, 0, i) }; }), hull = [];
      pts.forEach(function (p) {
        if (hull.length && p.d <= hull[hull.length - 1].d + 0.005) return;
        while (hull.length > 1) {
          var a = hull[hull.length - 2], b = hull[hull.length - 1];
          if ((b.o.cost - a.o.cost) * (p.d - b.d) >= (p.o.cost - b.o.cost) * (b.d - a.d)) hull.pop(); else break;
        }
        hull.push(p);
      });
      return hull.map(function (p, i) {
        var prev = hull[i - 1];
        return {
          label: p.o.label, index: p.index, option: p.o, gold: p.o.cost, damage: p.d,
          stepGold: prev ? p.o.cost - prev.o.cost : 0, stepDamage: prev ? p.d - prev.d : 0
        };
      });
    }

    function costOf(systems, sol, filter) {
      var c = 0;
      systems.forEach(function (s) { if (!filter || filter(s)) c += s.options[sol.pick[s.id]].cost; });
      return c;
    }
    /** What a group of systems gives at `sol`, D%, the others held where they are. */
    function gainOfGroup(systems, sol, filter) {
      var st = cloneState(sol.state), a = lnCP(st);
      systems.forEach(function (s) { if (filter(s)) s.apply(st, s.options[0]); });
      return 100 * (a - lnCP(st));
    }

    return {
      GAME: GAME, given: GIVEN, ref: REF, HONE_SLOTS: HONE_SLOTS,
      honeLevel: honeLevel, honeTable: honeTable,
      gearStats: gearStats, gearOf: gearOf, pieceLevel: pieceLevel, lineCounts: lineCounts, refineGold: refineGold,
      WEAPON_TYPES: WEAPON_TYPES, STAT_PIECES: STAT_PIECES,
      refineLineOutcomes: refineLineOutcomes, refineLineOptions: refineLineOptions,
      infusionLineOutcomes: infusionLineOutcomes, allSets: allSets, rankDist: rankDist, rankMult: rankMult,
      meanInfusionsToRank: meanInfusionsToRank, meanInfusionsToMax: meanInfusionsToMax, rankSteps: rankSteps,
      infusionCurve: infusionCurve, curveFrom: curveFrom, infusionOptions: infusionOptions, scrollSet: scrollSet,
      lnCP: lnCP, combatPower: combatPower, cpParts: cpParts, givenFactor: givenFactor, nodeBp: nodeBp,
      emptyState: emptyState, cloneState: cloneState, buildSystems: buildSystems,
      solve: solve, evaluate: evaluate, maxPick: maxPick,
      gainOf: gainOf, ladder: ladder, steps: steps, frontier: frontier, costOf: costOf, gainOfGroup: gainOfGroup
    };
  }

  /** 1234567 → "1.23M", 45600 → "46k". */
  function fmt(g) {
    if (!isFinite(g)) return "—";
    var a = Math.abs(g);
    if (a >= 1e6) return (g / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
    if (a >= 1e3) return Math.round(g / 1e3) + "k";
    return String(Math.round(g));
  }
  function gName(G) { return G >= 1e6 ? G / 1e6 + "M" : G / 1e3 + "k"; }

  return {
    create: create, BRACKETS: BRACKETS, GROUPS: GROUPS, LINE_WEEKS: LINE_WEEKS, LINE_CLASSES: LINE_CLASSES,
    N_GRID: N_GRID, DEFAULT_GIVEN: DEFAULT_GIVEN, fmt: fmt, gName: gName
  };
});
