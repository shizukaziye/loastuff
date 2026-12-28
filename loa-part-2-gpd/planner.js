/**
 * planner.js — one character, from where it stands, up the Combat Power ladder.
 *
 *   var pl = Part2Planner.create(Part2Model, m);      // m = Part2Model.create(GAME)
 *   var t = pl.translate({ astro: ..., bracelet: ... });   // a lostark.bible pull, as the site's two workers answer
 *   var plan = pl.path(t.char, prices, { refine: true, drops: true });
 *   var tiers = pl.tiers(plan);
 *
 * translate() turns a Part 1 character into what it became on 2026-12-23,
 * by the official transfer tables in data/game.json (transfer). fresh() is a
 * character with nothing. Both give the same shape:
 *
 *   gear        { slot: { grade, refine } }   all sixteen pieces
 *   hone        { slot: 0..25 }               the eight honing slots
 *   gems        [level × 11]
 *   inf         { slot: { scroll, n } }       the scroll used on each infusion slot (0 none) and infusions since
 *   books       { engraving: 0..4 }           steps of five relic books
 *   slotLevels  [0..7 × 5]                    engraving slot levels
 *   nodes       { attack, additional, boss }  Ark Grid side-node levels
 *
 * path() walks from that character: at every turn it buys the stretch that
 * costs the least gold per 1% anywhere, a stretch nobody stops inside priced
 * as one, and it never un-buys. A scroll is priced whole when it replaces what
 * the slot holds. When the Combat Power passes a raid's entry figure, the gear
 * that raid drops arrives as a step that costs no gold. tiers() cuts the walk
 * at each entry figure.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Part2Planner = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var GRADES = ["uncommon", "rare", "epic", "legendary", "relic", "ancient"];
  var SLOT_NAME = {
    weapon: "Weapon", vambrace: "Vambrace", halidom: "Halidom", sigil: "Sigil",
    helmet: "Helmet", pauldrons: "Pauldrons", chest: "Chest", pants: "Pants", gloves: "Gloves", belt: "Belt",
    necklace: "Necklace", earring1: "Earring 1", earring2: "Earring 2", ring1: "Ring 1", ring2: "Ring 2", bracelet: "Bracelet"
  };
  var SLOTS = Object.keys(SLOT_NAME);
  var HONE = ["weapon", "vambrace", "helmet", "pauldrons", "chest", "pants", "gloves", "belt"];
  var INFUSE = ["halidom", "sigil", "necklace", "earring1", "earring2", "ring1", "ring2", "bracelet"];
  var OLD_PIECES = ["weapon", "head", "shoulder", "chest", "pants", "gloves"];
  var OLD_NAME = { weapon: "Weapon", head: "Helmet", shoulder: "Pauldrons", chest: "Chest", pants: "Pants", gloves: "Gloves" };
  var ACC = { neck: ["necklace", "necklace"], ear1: ["earring1", "earring"], ear2: ["earring2", "earring"], finger1: ["ring1", "ring"], finger2: ["ring2", "ring"] };
  /** Nothing dearer than this a percent is walked: past it only line hunting is left. */
  var RATE_CAP = 30e6;

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  function create(P2, M) {
    var GAME = M.GAME, T = GAME.transfer, INF = GAME.infusion, GEAR = GAME.gear, CPg = GAME.combatPower;
    var N_GRID = P2.N_GRID, ENGRAVINGS = M.given.engravings;

    // ───────────────────────── a character ─────────────────────────

    function fresh(grade) {
      var c = { gear: {}, hone: {}, gems: [], inf: {}, books: {}, slotLevels: [], nodes: { attack: 0, additional: 0, boss: 0 } };
      SLOTS.forEach(function (s) { c.gear[s] = { grade: grade || "rare", refine: 0 }; });
      HONE.forEach(function (s) { c.hone[s] = 0; });
      for (var i = 0; i < GAME.gems.count; i++) c.gems.push(0);
      INFUSE.forEach(function (s) { c.inf[s] = { scroll: 0, n: 0 }; });
      ENGRAVINGS.forEach(function (e) { c.books[e] = 0; c.slotLevels.push(0); });
      return c;
    }

    /** An old piece's item level to its new grade and refine (official transfer table). */
    function gradeOfLevel(il) {
      var rows = T.gear;
      if (il <= rows[0][0]) return { grade: "uncommon", refine: 0, below: true };
      for (var i = 0; i < rows.length; i++) if (il > rows[i][0] && il <= rows[i][1]) return { grade: rows[i][2], refine: rows[i][3] };
      var last = rows[rows.length - 1];
      return { grade: last[2], refine: last[3] };
    }

    /**
     * Each old piece's item level. A Tier 4 piece is on the upper set (1675 + 5 a
     * level) or the lower (1590 + 5 a level + advanced honing, to 1755); the split
     * that best explains the character's own item level is taken, ties to upper.
     */
    function oldLevels(hone, adv, exact) {
      var O = T.oldItemLevel, P = OLD_PIECES.map(function (k) {
        var h = hone[k] || 0;
        return { k: k, up: O.upperBase + O.perLevel * h, lo: Math.min(O.lowerMax, O.lowerBase + O.perLevel * h + (adv[k] || 0)) };
      });
      var best = null;
      for (var m = 0; m < 64; m++) {
        var sum = 0, nLo = 0, i;
        for (i = 0; i < 6; i++) { var low = (m >> i) & 1; sum += low ? P[i].lo : P[i].up; nLo += low; }
        var err = exact ? Math.abs(sum / 6 - exact) : nLo;
        if (!best || err < best.err - 1e-9 || (Math.abs(err - best.err) <= 1e-9 && nLo < best.nLo)) best = { m: m, err: err, nLo: nLo };
      }
      var out = { level: {}, track: {}, err: exact ? best.err : null };
      P.forEach(function (p, i) { var low = (best.m >> i) & 1; out.level[p.k] = low ? p.lo : p.up; out.track[p.k] = low ? "lower" : "upper"; });
      return out;
    }

    function tierOf(v, t) { return v >= t[2] * 0.999 ? 3 : v >= t[1] * 0.999 ? 2 : 1; }
    /** The scroll a dealer's Tier 4 accessory became: 1 (best) to 6, 0 when no line on it counts. */
    function scrollGradeOf(kind, lines) {
      var main = T.accessoryLines.main[kind], third = T.accessoryLines.third, tiers = [], t3 = 0;
      (lines || []).forEach(function (l) {
        if (main[l.name]) tiers.push(tierOf(l.value, main[l.name]));
        else if (third[l.name]) t3 = Math.max(t3, tierOf(l.value, third[l.name]));
      });
      if (!tiers.length) return 0;
      tiers.sort(function (a, b) { return b - a; });
      var a = tiers[0], b = tiers[1] || 0;
      if (a === 3 && b === 3) return t3 === 3 ? 1 : t3 === 2 ? 2 : 3;
      if (a === 3 && b === 2) return 4;
      if (a === 3 && b === 1) return 5;
      return 6;
    }
    function tierWords(kind, lines) {
      var main = T.accessoryLines.main[kind], third = T.accessoryLines.third, W = ["", "low", "mid", "high"], out = [];
      (lines || []).forEach(function (l) { var t = main[l.name] || third[l.name]; if (t) out.push(W[tierOf(l.value, t)] + " " + l.name.replace(/ ?[%+]$/, "")); });
      return out.join(", ");
    }

    /**
     * The sigil scroll an old bracelet became. Smilegate published the line tiers
     * and not the sums, so this is a guess from the bracelet's rolled lines as the
     * bracelet calculator scores them (their damage, percent): 17% is read as
     * grade 1, 10.5% as grade 11 or 12, 7% as grade 16.
     */
    function sigilGradeOf(linesPct) {
      if (!(linesPct > 0)) return 0;
      return Math.max(1, Math.min(21, Math.round(21 - 20 * Math.pow(Math.min(1, linesPct / 17), 1.547))));
    }

    /** Ability stone nodes to engraving slot levels. */
    function slotLevelsOf(a, b) {
      function lv(n) { var t = T.stone.nodesToLevel; for (var i = 0; i < t.length; i++) if (n >= t[i][0]) return t[i][1]; return 0; }
      var hi = Math.max(lv(a), lv(b)), lo = Math.min(lv(a), lv(b)), out = ENGRAVINGS.map(function () { return 0; }), rows = T.stone.slots;
      for (var i = 0; i < rows.length; i++) if (rows[i][0] === hi && rows[i][1] === lo) { for (var k = 0; k < rows[i][2]; k++) out[k] = rows[i][3]; break; }
      return { levels: out, points: hi + lo, pair: hi + " + " + lo };
    }

    /**
     * A lostark.bible pull, as the astrogem and bracelet workers answer it, to the
     * Part 2 character it became. Returns { char, rows, today }: rows is the ledger
     * (group, was, now, flag) with flag "assumed", "estimate" or "missing" where
     * the pull did not settle it.
     */
    function translate(pull) {
      var a = pull.astro || null, b = pull.bracelet || null, pr = (b && b.profile) || null, raw = (pr && pr.raw) || {};
      var eq = (a && a.equipment) || null, rows = [], c = fresh("uncommon");
      var newer = b && a && b.pulledAt && a.pulledAt ? b.pulledAt >= a.pulledAt : !!pr;
      function row(group, was, now, flag) { rows.push({ group: group, was: was, now: now, flag: flag || null }); }

      // gear and honing
      var hone = null, adv = {}, exact = (pr && pr.itemLevel) || (b && b.itemLevel) || (a && a.itemLevel) || null;
      var hasEq = eq && eq.weapon != null && Array.isArray(eq.armor) && eq.armor.length === 5;
      if (pr && pr.honing && (newer || !hasEq)) {
        hone = {}; OLD_PIECES.forEach(function (k) { hone[k] = pr.honing[k] || 0; adv[k] = (pr.advancedHoning && pr.advancedHoning[k]) || 0; });
      } else if (hasEq) {
        hone = { weapon: eq.weapon, head: eq.armor[0], chest: eq.armor[1], pants: eq.armor[2], gloves: eq.armor[3], shoulder: eq.armor[4] };
        OLD_PIECES.forEach(function (k) { adv[k] = eq.weaponAdv || 0; });
      }
      var approx = !hone;
      if (approx) {                       // only an item level: every piece is read at it
        var h0 = Math.max(0, Math.min(25, Math.round(((exact || 1675) - T.oldItemLevel.upperBase) / 5)));
        hone = {}; OLD_PIECES.forEach(function (k) { hone[k] = h0; });
      }
      var old = oldLevels(hone, adv, approx ? null : exact), sidereal = !!(eq && eq.weaponSidereal === true);
      if (sidereal) { old.level.weapon = 1800; hone.weapon = 25; }
      var by = {};
      OLD_PIECES.forEach(function (k) {
        by[k] = gradeOfLevel(old.level[k]);
        row("Gear", OLD_NAME[k] + " +" + hone[k] + (adv[k] && old.track[k] === "lower" ? ", advanced " + adv[k] : "") + " · item level " + old.level[k],
          cap(by[k].grade) + ", refine " + by[k].refine + " · item level " + (GEAR.gradeItemLevel[by[k].grade] + 5 * by[k].refine) + " · slot honing +" + hone[k],
          approx ? "estimate" : (sidereal && k === "weapon" ? "estimate" : null));
      });
      SLOTS.forEach(function (s) { var g = by[T.follows[s]]; c.gear[s] = { grade: g.grade, refine: g.refine }; });
      c.hone.weapon = hone.weapon; c.hone.helmet = hone.head; c.hone.pauldrons = hone.shoulder;
      c.hone.chest = hone.chest; c.hone.pants = hone.pants; c.hone.gloves = hone.gloves; c.hone.belt = 0;
      var w = by.weapon, wText = cap(w.grade) + ", refine " + w.refine;
      row("New slots", "Follow the weapon", "Vambrace, belt, halidom, sigil and bracelet: " + wText);
      row("New slots", "Follow the armour", "Necklace as the helmet, earrings as pauldrons and chest, rings as pants and gloves");
      if (eq && eq.vambrace != null) { c.hone.vambrace = Math.max(0, Math.min(25, +eq.vambrace || 0)); row("New slots", "Vambrace +" + c.hone.vambrace, "Vambrace slot honing +" + c.hone.vambrace); }
      else row("New slots", "Vambrace", "The pull did not read it: set its honing level", "missing");
      row("New slots", "Belt", "Slot honing +0: the belt is new and starts unhoned");
      if (sidereal) row("Gear", "Sidereal weapon", "Read as a +25 weapon at 1800. Esther tiers are not modelled here", "estimate");

      // accessories to scrolls
      var accs = (a && a.accessories) || [];
      if (accs.length) accs.forEach(function (x) {
        var m = ACC[x.slot]; if (!m) return;
        var g = scrollGradeOf(m[1], x.lines), words = tierWords(m[1], x.lines);
        c.inf[m[0]] = { scroll: g, n: 0 };
        row("Accessories", SLOT_NAME[m[0]] + (words ? ": " + words : ": no dealer line"),
          g ? "Grade " + g + " scroll · rank " + INF.scrolls.accessory[g].rank : "No scroll: no line on it counts");
      });
      else row("Accessories", "Accessories", "The pull did not read them: no scrolls counted", "missing");

      // the bracelet to a sigil scroll
      var sc = (b && b.defaultScore) || null;
      if (sc && sc.linesPct > 0) {
        var sg = sigilGradeOf(sc.linesPct);
        c.inf.sigil = { scroll: sg, n: 0 };
        row("Bracelet", "Bracelet, lines worth " + sc.linesPct.toFixed(1) + "% damage", "Sigil scroll, about grade " + sg + " of 21 · rank " + INF.scrolls.sigil[sg].rank, "estimate");
      } else row("Bracelet", "Bracelet", b ? "No rolled lines read: no sigil scroll counted" : "The pull did not read it: no sigil scroll counted", "missing");

      // gems
      var gl = ((a && a.classicGemLevels) || (pr && pr.gemLevels) || []).filter(function (x) { return x > 0; }).sort(function (x, y) { return y - x; }).slice(0, GAME.gems.count);
      for (var i = 0; i < GAME.gems.count; i++) c.gems[i] = Math.min(10, gl[i] || 0);
      if (gl.length) {
        var n = {}; gl.forEach(function (l) { n[l] = (n[l] || 0) + 1; });
        var words2 = Object.keys(n).sort(function (x, y) { return y - x; }).map(function (l) { return n[l] + " × level " + l; }).join(", ");
        row("Gems", words2, "The same levels, as Luminous gems");
      } else row("Gems", "Gems", "The pull did not read them: none counted", "missing");

      // the stone to engraving slots
      var stn = a && a.stone ? [a.stone.a, a.stone.b] : (raw.stoneNodes ? raw.stoneNodes.slice(0, 2) : null);
      if (stn) {
        var sl = slotLevelsOf(stn[0], stn[1]), cnt = sl.levels.filter(function (x) { return x > 0; }).length;
        c.slotLevels = sl.levels;
        row("Ability stone", stn[0] + " / " + stn[1] + " nodes · " + sl.pair + " levels", cnt ? cnt + " engraving slot" + (cnt > 1 ? "s" : "") + " at level " + sl.levels[0] : "No slot levels: under 4 points");
      } else row("Ability stone", "Ability stone", "The pull did not read it: slots at 0", "missing");

      // relic books: no pull carries them
      var steps = exact >= 1720 ? 4 : exact >= 1700 ? 2 : 0;
      ENGRAVINGS.forEach(function (e) { c.books[e] = steps; });
      row("Engravings", "Relic books", steps * 5 + " read on each of five engravings: a guess from the item level, the pull does not carry them", "assumed");

      // ark grid
      var gems = (a && a.gems) || null;
      if (gems && gems.length) {
        var nd = { "Attack Power": 0, "Additional Damage": 0, "Boss Damage": 0 };
        gems.forEach(function (g) {
          if (nd[g.effect1] != null) nd[g.effect1] += g.effect1Level || 0;
          if (nd[g.effect2] != null) nd[g.effect2] += g.effect2Level || 0;
        });
        c.nodes = { attack: Math.min(120, nd["Attack Power"]), additional: Math.min(120, nd["Additional Damage"]), boss: Math.min(120, nd["Boss Damage"]) };
        row("Ark Grid", gems.length + " astrogems", "Side nodes: attack " + c.nodes.attack + ", additional damage " + c.nodes.additional + ", boss damage " + c.nodes.boss);
      } else row("Ark Grid", "Astrogems", "The pull did not read them: side nodes at 0", "missing");

      return {
        char: c, rows: rows,
        today: { name: (a && a.name) || (b && b.name) || null, region: (a && a.region) || (b && b.region) || null, cls: (a && a["class"]) || (b && b["class"]) || null, itemLevel: exact, cp: (a && a.combatPower) || (pr && pr.combatPower) || null }
      };
    }

    // ───────────────────────── its systems ─────────────────────────

    function pieceClass(slot) { return M.WEAPON_TYPES.indexOf(slot) >= 0 ? "weaponTypes" : "others"; }

    function refineSystem(slot, piece, allow) {
      var fee = (GEAR.refineFee[piece.grade] || { weaponTypes: 0, others: 0 })[pieceClass(slot)], opts = [];
      for (var r = 0; r <= GEAR.maxRefine; r++) opts.push({ label: "refine " + r, cost: r * fee, level: r });
      var grade = piece.grade;
      return {
        id: "refine:" + slot, group: "Refining", name: SLOT_NAME[slot], slot: slot, kind: pieceClass(slot) + ":" + grade, grade: grade, fee: fee,
        options: allow ? opts : opts.slice(piece.refine, piece.refine + 1), start: allow ? piece.refine : 0,
        apply: function (st, o) { st.gear[slot] = { grade: grade, refine: o.level }; }
      };
    }

    /** Lines a character's Ancient pieces will hold, by class: five a piece once refined, or as they stand. */
    function finalLines(gear, refining) {
      var g = {};
      for (var s in gear) g[s] = gear[s].grade === "ancient" && refining ? { grade: "ancient", refine: GEAR.maxRefine } : gear[s];
      return M.lineCounts(g);
    }
    function lineSystem(lc, P, count, at) {
      var opts = M.refineLineOptions(lc.pieceClass, lc.pos, P).map(function (o) {
        return { label: o.label, cost: o.cost * count, rerolls: o.rerolls, floor: o.floor, contrib: o.contrib, pKeep: o.pKeep, per: o.per };
      });
      return {
        id: "line:" + lc.id, group: "Refine lines", name: lc.id, count: count, pieceClass: lc.pieceClass, pos: lc.pos, kind: lc.id,
        options: opts, start: Math.min(at || 0, opts.length - 1),
        apply: function (st, o) { st.lines[lc.id] = { c: o.contrib }; }
      };
    }

    function infusionSystem(slot, own, P) {
      var kind = INF.slots[slot], market = slot.replace(/\d$/, ""), per = INF.coresPerInfusion * P.core[kind] + INF.goldPerInfusion[kind];
      var table = slot === "sigil" ? INF.scrolls.sigil : (P.scroll[market] ? INF.scrolls.accessory : null);
      var starts = [], ownDef = own.scroll && table ? table[own.scroll] : null;
      if (ownDef) starts.push({ key: (slot === "sigil" ? "s" : "a") + own.scroll, label: "your grade " + own.scroll + " scroll", owned: true, grade: own.scroll, gold: 0, rank: ownDef.rank, lines: ownDef.lines });
      else starts.push({ key: "none", label: "no scroll", owned: true, grade: 0, gold: 0, rank: 1, lines: null });
      if (P.scroll[market]) Object.keys(INF.scrolls.accessory).forEach(function (g) {
        var def = INF.scrolls.accessory[g];
        starts.push({ key: "a" + g, label: "grade " + g + " scroll", owned: false, grade: +g, gold: P.scroll[market][g] + INF.scrolls.pheonFee * P.pheon, rank: def.rank, lines: def.lines });
      });
      var opts = [], start = 0, want = own.n || 0;
      starts.forEach(function (stt, si) {
        M.curveFrom(kind, stt.key, stt.rank, stt.lines).forEach(function (pt) {
          if (!si && pt.infusions <= want) start = opts.length;
          opts.push({
            label: stt.label + (pt.infusions ? " + " + pt.infusions + " infusions" : ""), si: si, owned: stt.owned, scroll: stt.grade, bought: !stt.owned,
            infusions: pt.infusions, meanRank: pt.meanRank, cost: stt.gold + pt.infusions * per, contrib: pt.contrib
          });
        });
      });
      return {
        id: "inf:" + slot, group: "Infusion", name: SLOT_NAME[slot], slot: slot, kind: slot === "halidom" || slot === "sigil" ? slot : market, infKind: kind, per: per,
        options: opts, start: start, starts: starts,
        /** Gold to go from option i to option j: more infusions on what the slot holds, or a scroll bought whole over it. */
        move: function (i, j) {
          var x = opts[i], y = opts[j];
          if (y.si === x.si) return y.infusions > x.infusions ? (y.infusions - x.infusions) * per : NaN;
          return y.owned ? NaN : y.cost;
        },
        apply: function (st, o) { st.inf[slot] = o.contrib; }
      };
    }

    function gridValue(n) {
      return Math.log(1 + M.nodeBp(n.attack, CPg.nodeBp.attackAt120) / 1e4) + Math.log(1 + M.nodeBp(n.additional, CPg.nodeBp.additionalAt120) / 1e4) +
             Math.log(1 + M.nodeBp(n.boss, CPg.nodeBp.bossAt120) / 1e4);
    }
    /** The side-node bands as a ladder, with the character's own nodes slotted in where their Combat Power puts them. */
    function gridSystem(nodes, P) {
      var scale = P.arkGridScale || 1, bands = GAME.arkGrid.bands, vals = bands.map(gridValue), v = gridValue(nodes);
      var opts = bands.map(function (b) { return { label: b.rank, cost: b.goldTotal * scale, nodes: { attack: b.attack, additional: b.additional, boss: b.boss } }; });
      var start = 0;
      if (v > 1e-9) {
        var k = 0; for (var i = 0; i < bands.length; i++) if (vals[i] <= v + 1e-9) k = i;
        if (Math.abs(vals[k] - v) < 1e-6) start = k;
        else {
          var cost = bands[k].goldTotal;
          if (k < bands.length - 1) {
            var t = (v - vals[k]) / (vals[k + 1] - vals[k]);
            cost = bands[k].goldTotal > 0 ? bands[k].goldTotal * Math.pow(bands[k + 1].goldTotal / bands[k].goldTotal, t) : t * bands[k + 1].goldTotal;
          }
          opts.splice(k + 1, 0, { label: "yours", cost: cost * scale, nodes: { attack: nodes.attack, additional: nodes.additional, boss: nodes.boss }, yours: true, after: bands[k].rank, before: k < bands.length - 1 ? bands[k + 1].rank : null });
          start = k + 1;
        }
      }
      return { id: "grid", group: "Ark Grid", name: "Side nodes", kind: "grid", options: opts, start: start, apply: function (st, o) { st.nodes = o.nodes; } };
    }

    /** Every system of one character, each with `start`, the option the character stands on. */
    function systemsOf(char, P, opts) {
      opts = opts || {};
      var refining = opts.refine !== false, systems = [];
      HONE.forEach(function (slot) {
        var kind = slot === "weapon" || slot === "vambrace" ? slot : "armor", tab = M.honeTable(kind), cum = 0, o = [{ label: "+0", cost: 0, level: 0 }], detail = [];
        for (var i = 0; i < 25; i++) { var d = M.honeLevel(tab, i, P); cum += d.cost; detail.push(d); o.push({ label: "+" + (i + 1), cost: cum, level: i + 1 }); }
        systems.push({ id: "hone:" + slot, group: "Slot honing", name: SLOT_NAME[slot], slot: slot, kind: kind, options: o, detail: detail, start: char.hone[slot] || 0, apply: function (st, x) { st.hone[slot] = x.level; } });
      });
      SLOTS.forEach(function (slot) { systems.push(refineSystem(slot, char.gear[slot], refining)); });
      var counts = finalLines(char.gear, refining);
      P2.LINE_CLASSES.forEach(function (lc) { systems.push(lineSystem(lc, P, counts[lc.id], (char.lineFloor || {})[lc.id])); });
      INFUSE.forEach(function (slot) { systems.push(infusionSystem(slot, char.inf[slot] || { scroll: 0, n: 0 }, P)); });
      char.gems.forEach(function (lv, gi) {
        var o = [];
        for (var l = 0; l <= 12; l++) o.push({ label: l ? "level " + l : "none", cost: P.gem[l] || 0, level: l });
        systems.push({ id: "gem:" + gi, group: "Skill gems", name: "Gem " + (gi + 1), kind: "gem", options: o, start: lv, apply: function (st, x) { st.gems[gi] = x.level; } });
      });
      ENGRAVINGS.forEach(function (e) {
        var o = [];
        for (var s = 0; s <= GAME.engravings.steps; s++) o.push({ label: s * GAME.engravings.booksPerStep + " books", cost: s * GAME.engravings.booksPerStep * P.book[e], level: s });
        systems.push({ id: "book:" + e, group: "Relic books", name: e, kind: "book:" + e, options: o, start: char.books[e] || 0, apply: function (st, x) { st.books[e] = x.level; } });
      });
      systems.push(gridSystem(char.nodes, P));
      return systems;
    }

    /** The model state of a character standing on each system's start. */
    function stateOf(char, systems) {
      var st = { gear: copy(char.gear), hone: {}, gems: [], inf: {}, books: {}, lines: {}, lineFloor: true, slotLevels: char.slotLevels.slice(), nodes: copy(char.nodes) };
      systems.forEach(function (s) { s.apply(st, s.options[s.start]); });
      return st;
    }

    function cpK(scale) { return CPg.k * CPg.levelFactorAt70 * M.givenFactor() * (scale || 1); }

    /** Raid entry figures and the milestones past them, lowest first. */
    function gates() {
      var out = GAME.raids.list.map(function (r) { return { cp: r.cp, raid: r, label: r.raid + " " + r.difficulty }; });
      GAME.raids.milestones.forEach(function (m) { out.push({ cp: m, raid: null, label: null }); });
      return out.sort(function (x, y) { return x.cp - y.cp; });
    }
    /**
     * The gear a raid's drops bring, as events on the Combat Power ladder: its
     * most likely grade when the raid opens, and a second grade that is at least a
     * quarter of the drops one figure later.
     */
    function dropEvents() {
      var G = gates(), ev = [];
      G.forEach(function (g, i) {
        if (!g.raid) return;
        var loot = Object.keys(g.raid.loot).sort(function (x, y) { return g.raid.loot[y] - g.raid.loot[x]; });
        var slots = g.raid.drops === "both" ? SLOTS : GAME.raids.dropSlots[g.raid.drops];
        ev.push({ at: g.cp, grade: loot[0], pct: g.raid.loot[loot[0]], slots: slots, raid: g.raid, label: g.label });
        if (loot[1] && g.raid.loot[loot[1]] >= 25 && G[i + 1]) ev.push({ at: G[i + 1].cp, grade: loot[1], pct: g.raid.loot[loot[1]], slots: slots, raid: g.raid, label: g.label, late: true });
      });
      return ev.sort(function (x, y) { return x.at - y.at || GRADES.indexOf(x.grade) - GRADES.indexOf(y.grade); });
    }

    // ───────────────────────── the walk ─────────────────────────

    function path(char, P, opts) {
      opts = opts || {};
      var refining = opts.refine !== false, systems = systemsOf(char, P, opts), st = stateOf(char, systems);
      var cur = {}, cache = {}, steps = [], K = cpK(opts.scale), ln = M.lnCP(st), ln0 = ln;
      systems.forEach(function (s) { cur[s.id] = s.start; });
      function cp(l) { return K * Math.exp(l); }

      function bestNext(s) {
        var i = cur[s.id], o = s.options, best = null;
        for (var j = 0; j < o.length; j++) {
          if (j === i) continue;
          var gold = s.move ? s.move(i, j) : (j > i ? o[j].cost - o[i].cost : NaN);
          if (!(gold >= 0)) continue;
          s.apply(st, o[j]);
          var d = 100 * (M.lnCP(st) - ln);
          if (d > 1e-4) { var r = gold / d; if (!best || r < best.rate - 1e-9) best = { to: j, gold: gold, d: d, rate: r }; }
        }
        s.apply(st, o[i]);
        return best;
      }
      function refresh() { systems.forEach(function (s) { cache[s.id] = bestNext(s); }); }

      var events = opts.drops === false ? [] : dropEvents(), ei = 0;
      /** Every drop the Combat Power has earned so far: pieces under the dropped grade are replaced, unrefined. */
      function fire() {
        var any = false;
        while (ei < events.length && cp(ln) >= events[ei].at - 1e-6) {
          var ev = events[ei++], hit = [], top = GEAR.gradeItemLevel[ev.grade];
          ev.slots.forEach(function (slot) {
            if (M.pieceLevel(st.gear[slot]) >= top) return;
            hit.push(slot);
            st.gear[slot] = { grade: ev.grade, refine: 0 };
          });
          if (!hit.length) continue;
          var counts = finalLines(st.gear, refining);
          systems = systems.map(function (s) {
            if (s.group === "Refining" && hit.indexOf(s.slot) >= 0) { var n = refineSystem(s.slot, st.gear[s.slot], refining); cur[n.id] = n.start; return n; }
            if (s.group === "Refine lines") { var lc = P2.LINE_CLASSES.filter(function (x) { return "line:" + x.id === s.id; })[0]; return lineSystem(lc, P, counts[lc.id], cur[s.id]); }
            return s;
          });
          var l2 = M.lnCP(st);
          steps.push({ event: ev, slots: hit, group: "Gear drops", gold: 0, d: 100 * (l2 - ln), rate: 0, ln: l2, cp: cp(l2), free: true });
          ln = l2; any = true;
        }
        return any;
      }

      fire();
      refresh();
      var since = 0;
      for (var guard = 0; guard < 6000; guard++) {
        var pick = null, second = Infinity;
        for (var k = 0; k < systems.length; k++) {
          var c = cache[systems[k].id];
          if (!c) continue;
          if (!pick || c.rate < cache[pick.id].rate) { if (pick) second = Math.min(second, cache[pick.id].rate); pick = systems[k]; }
          else second = Math.min(second, c.rate);
        }
        if (!pick) break;
        var f = bestNext(pick);
        if (!f) { cache[pick.id] = null; continue; }
        if (f.rate > second * 1.0001 + 1e-9) { cache[pick.id] = f; continue; }   // something else is cheaper now
        if (f.rate > (opts.rateCap || RATE_CAP)) break;
        var from = cur[pick.id];
        pick.apply(st, pick.options[f.to]); cur[pick.id] = f.to;
        ln = M.lnCP(st);
        steps.push({ sys: pick, id: pick.id, group: pick.group, from: from, to: f.to, gold: f.gold, d: f.d, rate: f.rate, ln: ln, cp: cp(ln), free: f.gold === 0 });
        cache[pick.id] = bestNext(pick);
        if (fire() || ++since >= 16) { refresh(); since = 0; }
      }
      return { char: char, systems: systems, start: { ln: ln0, cp: cp(ln0), state: stateOf(char, systemsOf(char, P, opts)) }, steps: steps, end: { ln: ln, cp: cp(ln), state: st }, K: K };
    }

    /** The walk cut at every entry figure above where the character starts. */
    function tiers(plan) {
      var G = gates(), cp0 = plan.start.cp, out = { cleared: [], tiers: [], beyond: null };
      var todo = [];
      G.forEach(function (g) { if (g.cp <= cp0 + 1e-6) out.cleared.push(g); else todo.push(g); });
      var gi = 0, cpNow = cp0, t = null;
      function open() { t = { gate: todo[gi] || null, steps: [], gold: 0, d: 0, cpFrom: cpNow, cpTo: cpNow, reached: false }; }
      open();
      plan.steps.forEach(function (s) {
        t.steps.push(s); t.gold += s.gold; t.d += s.d; t.cpTo = s.cp; cpNow = s.cp;
        var crossed = false;
        while (todo[gi] && cpNow >= todo[gi].cp - 1e-6) { gi++; crossed = true; }
        if (crossed && t.gate) {
          // a walk that clears several figures at one step closes on the highest of them
          t.gate = todo[gi - 1]; t.reached = true;
          out.tiers.push(t); open();
        }
      });
      if (t.steps.length) { if (t.gate) out.tiers.push(t); else out.beyond = t; }
      else if (t.gate) out.short = t.gate;           // nothing left to buy under this figure
      if (t.steps.length && t.gate && !t.reached) out.short = t.gate;
      return out;
    }

    return {
      GRADES: GRADES, SLOTS: SLOTS, SLOT_NAME: SLOT_NAME, HONE: HONE, INFUSE: INFUSE, RATE_CAP: RATE_CAP,
      fresh: fresh, translate: translate, gradeOfLevel: gradeOfLevel, oldLevels: oldLevels, scrollGradeOf: scrollGradeOf,
      sigilGradeOf: sigilGradeOf, slotLevelsOf: slotLevelsOf,
      systemsOf: systemsOf, stateOf: stateOf, cpK: cpK, gates: gates, dropEvents: dropEvents, path: path, tiers: tiers
    };
  }

  return { create: create, GRADES: GRADES, SLOTS: SLOTS, SLOT_NAME: SLOT_NAME, HONE: HONE, INFUSE: INFUSE };
});
