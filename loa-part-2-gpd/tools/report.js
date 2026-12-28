/**
 * report.js — the Part 2 model's tables as markdown, for docs/research.md.
 *
 *   node tools/report.js                        Korea's prices, markdown to stdout
 *   node tools/report.js --prices na-projection
 *   node tools/report.js --json out.json        also write the numbers
 *   node tools/report.js --all --write-doc      rewrite the tables in docs/research.md
 *
 * The model itself is ../model.js, which the page loads too; its checks are
 * ../test.js.
 */
"use strict";
var fs = require("fs"), path = require("path");
var G_DIR = path.dirname(__dirname) + path.sep;
var GAME = JSON.parse(fs.readFileSync(G_DIR + "data/game.json", "utf8"));
var PRICE_SETS = JSON.parse(fs.readFileSync(G_DIR + "data/prices.json", "utf8")).sets;
var Part2 = require("../model.js");
var M = Part2.create(GAME);
var BRACKETS = Part2.BRACKETS, LINE_CLASSES = Part2.LINE_CLASSES, GIVEN = M.given, fmt = Part2.fmt, gName = Part2.gName;
var lnCP = M.lnCP, combatPower = M.combatPower, buildSystems = M.buildSystems, solve = M.solve,
    evaluate = M.evaluate, maxPick = M.maxPick, gainOf = M.gainOf, ladder = M.ladder;

function report(setName) {
  var P = PRICE_SETS[setName];
  if (!P) throw new Error("no price set " + setName + "; have " + Object.keys(PRICE_SETS).join(", "));
  var systems = buildSystems(P), byId = {};
  systems.forEach(function (s) { byId[s.id] = s; });
  var zero = solve(systems, 0);
  var sols = BRACKETS.map(function (G) { return solve(systems, G); });
  var top = evaluate(systems, maxPick(systems));
  var cols = sols.concat([top]), heads = BRACKETS.map(gName).concat(["at the caps"]);
  var out = { prices: setName, label: P.label, brackets: [], systems: {} };
  var L = [];
  function line(s) { L.push(s); }
  function table(head, rows) {
    line("| " + head.join(" | ") + " |");
    line("|" + head.map(function (h, i) { return i ? "---:" : "---"; }).join("|") + "|");
    rows.forEach(function (r) { line("| " + r.join(" | ") + " |"); });
    line("");
  }
  function costOf(sol, filter) {
    var c = 0;
    systems.forEach(function (s) { if (filter(s)) c += s.options[sol.pick[s.id]].cost; });
    return c;
  }
  function gainOfGroup(sol, filter) {
    var st = JSON.parse(JSON.stringify(sol.state)), a = lnCP(st);
    systems.forEach(function (s) { if (filter(s)) s.apply(st, s.options[0]); });
    return 100 * (a - lnCP(st));
  }

  line("### Prices: " + P.label);
  line("");

  // stops
  line("**Where each system stops, by bracket (gold per 1%)**");
  line("");
  var rows = [];
  function stopRow(name, f) { rows.push([name].concat(cols.map(f))); }
  stopRow("Weapon honing", function (c) { return "+" + c.state.hone.weapon; });
  stopRow("Vambrace honing", function (c) { return "+" + c.state.hone.vambrace; });
  stopRow("Armour and belt honing (each of 6)", function (c) {
    var a = ["helmet", "pauldrons", "chest", "pants", "gloves", "belt"].map(function (k) { return c.state.hone[k]; });
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a);
    return lo === hi ? "+" + lo : "+" + lo + " to +" + hi;
  });
  stopRow("Refining (fee only)", function (c) { return "refine " + c.state.refine; });
  LINE_CLASSES.forEach(function (lc) {
    stopRow("Refine lines, rerolls a line: " + lc.id + " (" + lc.count + " lines)", function (c) {
      var o = byId["line:" + lc.id].options[c.pick["line:" + lc.id]];
      return o.floor ? o.rerolls.toFixed(1) + (o.label === "any damage line" ? " (any damage line)" : "") : "as rolled";
    });
  });
  function infCell(slots) {
    return function (c) {
      var o = byId["inf:" + slots[0]].options[c.pick["inf:" + slots[0]]];
      return (o.scroll ? "grade " + o.scroll + " scroll + " : "") + o.infusions + " (rank " + o.meanRank.toFixed(1) + ")";
    };
  }
  stopRow("Halidom and sigil infusion (each)", infCell(["halidom"]));
  stopRow("Bracelet infusion", infCell(["bracelet"]));
  stopRow("Necklace infusion", infCell(["necklace"]));
  stopRow("Earring infusion (each)", infCell(["earring1"]));
  stopRow("Ring infusion (each)", infCell(["ring1"]));
  stopRow("Skill gems (11)", function (c) {
    var n = {}; c.state.gems.forEach(function (l) { n[l] = (n[l] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return b - a; }).map(function (l) { return n[l] + "× lv " + l; }).join(", ");
  });
  stopRow("Relic books (5 engravings, 20 each)", function (c) {
    return GIVEN.engravings.map(function (e) { return c.state.books[e] * 5; }).join(" / ");
  });
  stopRow("Ark Grid side nodes", function (c) { return GAME.arkGrid.bands[c.state.grid].rank; });
  table(["System"].concat(heads), rows);
  line("Infusion cells are the scroll bought first, if any, then the number of infusions and the rank they reach on average. " +
       "Refine-line cells are rerolls a line on average, what is kept at each is in the ladders below. " +
       "Relic books are in the order " + GIVEN.engravings.join(" / ") + ".");
  line("");

  // cost
  line("**Gold from nothing to each bracket's stop**");
  line("");
  var groups = ["Slot honing", "Refining", "Refine lines", "Infusion", "Skill gems", "Relic books", "Ark Grid"];
  rows = groups.map(function (g) {
    return [g].concat(cols.map(function (c) { return fmt(costOf(c, function (s) { return s.group === g; })); }));
  });
  rows.push(["**Whole character**"].concat(cols.map(function (c) { return "**" + fmt(costOf(c, function () { return true; })) + "**"; })));
  rows.push(["Tuning stones for those lines (weapon-type / other); weeks of the shop's stock"].concat(cols.map(function (c) {
    var n = { weaponTypes: 0, others: 0 };
    LINE_CLASSES.forEach(function (lc) { n[lc.pieceClass] += lc.count * byId["line:" + lc.id].options[c.pick["line:" + lc.id]].rerolls; });
    var cap = GAME.gear.lines.stoneShop.weeklyCap;
    var weeks = Math.max(n.weaponTypes / (cap.weapon + cap.treasure), n.others / (cap.armor + cap.accessory));
    return Math.round(n.weaponTypes) + " / " + Math.round(n.others) + "; " + Math.ceil(weeks - 1e-9);
  })));
  rows.push(["Damage over the bare character, D%"].concat(cols.map(function (c) { return (100 * (c.ln - zero.ln)).toFixed(0); })));
  rows.push(["…as a multiplier"].concat(cols.map(function (c) { return "×" + Math.exp(c.ln - zero.ln).toFixed(2); })));
  rows.push(["Combat Power, about (engraving slots at 0 / all at 7)"].concat(cols.map(function (c) {
    return Math.round(combatPower(c.state, 0) / 100) * 100 + " / " + Math.round(combatPower(c.state, 7) / 100) * 100;
  })));
  ["relic", "legendary"].forEach(function (grade) {
    rows.push(["…the same on " + grade[0].toUpperCase() + grade.slice(1) + " gear (no refine lines)"].concat(cols.map(function (c) {
      var st = JSON.parse(JSON.stringify(c.state));
      st.lines = {};
      return Math.round(combatPower(st, 0, grade) / 100) * 100 + " / " + Math.round(combatPower(st, 7, grade) / 100) * 100;
    })));
  });
  rows.push(["Average gold per 1% so far"].concat(cols.map(function (c) {
    var d = 100 * (c.ln - zero.ln); return d > 0 ? fmt(costOf(c, function () { return true; }) / d) : "—";
  })));
  table(["System"].concat(heads), rows);

  line("**What each system gives at that stop, D% (the others held at their own stops)**");
  line("");
  rows = groups.map(function (g) {
    return [g].concat(cols.map(function (c) { return gainOfGroup(c, function (s) { return s.group === g; }).toFixed(1); }));
  });
  table(["System"].concat(heads), rows);

  cols.forEach(function (c, i) {
    var b = { bracket: i < BRACKETS.length ? BRACKETS[i] : "max", gold: {}, total: costOf(c, function () { return true; }), damage: 100 * (c.ln - zero.ln), cp: [combatPower(c.state, 0), combatPower(c.state, 7)], stops: {} };
    groups.forEach(function (g) { b.gold[g] = Math.round(costOf(c, function (s) { return s.group === g; })); });
    systems.forEach(function (s) { b.stops[s.id] = s.options[c.pick[s.id]].label; });
    out.brackets.push(b);
  });

  // ladders, measured beside the 1M character
  var mid = sols[BRACKETS.indexOf(1e6)];
  line("**Ladders, each stretch priced as one, measured beside the 1M-bracket character**");
  line("");
  [["hone:weapon", "Weapon"], ["hone:vambrace", "Vambrace"], ["hone:belt", "One armour slot or the belt"],
   ["gem:0", "One skill gem"], ["book:Grudge", "Grudge books"], ["book:Cursed Doll", "Cursed Doll books"],
   ["refine", "Refining, all 16 pieces, fee only"],
   ["line:weapon-type pieces, lines 1/2/4", "Refine lines, weapon, vambrace, halidom and sigil, lines 1/2/4 (12 lines; stones at the shop's price)"],
   ["line:weapon-type pieces, lines 3/5", "Refine lines, weapon, vambrace, halidom and sigil, lines 3/5 (8 lines)"],
   ["line:armour, belt and accessories, lines 1/2/4", "Refine lines, armour, belt and accessories, lines 1/2/4 (36 lines)"],
   ["line:armour, belt and accessories, lines 3/5", "Refine lines, armour, belt and accessories, lines 3/5 (24 lines)"],
   ["grid", "Ark Grid side nodes"]].forEach(function (pair) {
    var s = byId[pair[0]], gl = ladder(s, mid);
    out.systems[pair[0]] = gl;
    if (s.group === "Skill gems") gl = gl.slice(5);

    line("*" + pair[1] + "*");
    line("");
    table(["Stretch", "Gold", "D%", "Gold per 1%"], gl.map(function (g) {
      return [g.from + " → " + g.to, fmt(g.gold), g.damage.toFixed(2), fmt(g.gold / g.damage)];
    }));
  });

  // refine lines again, for stones already in hand: only the fee is gold
  line("*Refine lines with tuning stones already in hand (fee only) against stones from the shop, all lines of a kind, beside the 1M-bracket character*");
  line("");
  var lrows = [];
  LINE_CLASSES.forEach(function (lc) {
    var s = byId["line:" + lc.id], fee = GAME.gear.lines.rerollGold[lc.pieceClass];
    [1, s.options.length - 1].forEach(function (i) {
      var o = s.options[i], d = gainOf(s, JSON.parse(JSON.stringify(mid.state)), 0, i), n = lc.count * o.rerolls;
      lrows.push([lc.id + ": " + o.label, o.rerolls.toFixed(1), Math.round(n), d.toFixed(2), fmt(n * fee), fmt(n * fee / d), fmt(o.cost / d)]);
    });
  });
  table(["Lines, and what is kept", "Rerolls a line", "Stones", "D%", "Fees", "Gold per 1%, stones in hand", "Gold per 1%, shop stones"], lrows);

  // infusion: what a slot's ways cost and give beside the 1M character
  line("*Infusion, one slot from empty, beside the 1M-bracket character*");
  line("");
  [["inf:halidom", "Halidom or sigil"], ["inf:ring1", "Ring"]].forEach(function (pair) {
    var s = byId[pair[0]], st = JSON.parse(JSON.stringify(mid.state));
    // the ways no cheaper way beats, then the corners of that curve: what some bracket would pick
    var pts = s.options.map(function (o, i) { return { o: o, d: gainOf(s, st, 0, i) }; }), hull = [];
    pts.forEach(function (p) {
      if (hull.length && p.d <= hull[hull.length - 1].d + 0.005) return;
      while (hull.length > 1) {
        var a = hull[hull.length - 2], b = hull[hull.length - 1];
        if ((b.o.cost - a.o.cost) * (p.d - b.d) >= (p.o.cost - b.o.cost) * (b.d - a.d)) hull.pop(); else break;
      }
      hull.push(p);
    });
    var rws = hull.slice(1).map(function (p, i) {
      var prev = hull[i];
      return [p.o.label, fmt(p.o.cost), p.o.meanRank.toFixed(1), p.d.toFixed(2), fmt((p.o.cost - prev.o.cost) / (p.d - prev.d))];
    });
    s.apply(st, s.options[mid.pick[s.id]]);
    line(pair[1]);
    line("");
    table(["Way", "Gold from empty", "Rank", "D%", "Gold per 1% over the row above"], rws);
  });
  out.label = P.label;
  return { text: L.join("\n"), data: out };
}

/** The whole-character line of every price set, side by side. */
function summary(all) {
  var names = Object.keys(all), heads = BRACKETS.map(gName).concat(["at the caps"]), L = [];
  function row(name, cells) { L.push("| " + [name].concat(cells).join(" | ") + " |"); }
  L.push("| Gold from nothing, whole character | " + heads.join(" | ") + " |");
  L.push("|---|" + heads.map(function () { return "---:"; }).join("|") + "|");
  names.forEach(function (n) { row(all[n].label, all[n].brackets.map(function (b) { return fmt(b.total); })); });
  var first = all[names[0]];
  row("Damage over the bare character, D% (first row's prices)", first.brackets.map(function (b) { return b.damage.toFixed(0); }));
  row("Combat Power, about, engraving slots at 0 / all at 7 (first row's prices)", first.brackets.map(function (b) {
    return Math.round(b.cp[0] / 100) * 100 + " / " + Math.round(b.cp[1] / 100) * 100;
  }));
  return L.join("\n");
}

// ───────────────────────── main ─────────────────────────

if (require.main === module) {
  var argv = process.argv.slice(2);
  var pi = argv.indexOf("--prices"), ji = argv.indexOf("--json");
  var names = pi >= 0 ? [argv[pi + 1]] : ["kr-2026-12-27"];
  if (argv.indexOf("--all") >= 0) names = Object.keys(PRICE_SETS);
  var all = {}, texts = {};
  names.forEach(function (n) { var r = report(n); texts[n] = r.text; all[n] = r.data; });
  if (ji >= 0) fs.writeFileSync(argv[ji + 1], JSON.stringify(all, null, 1) + "\n");
  if (argv.indexOf("--write-doc") >= 0) {
    // the write-up carries each price set's tables between a pair of markers
    var docFile = G_DIR + "docs/research.md", doc = fs.readFileSync(docFile, "utf8");
    names.forEach(function (n) {
      var a = "<!-- part2-gpd:" + n + " -->", b = "<!-- /part2-gpd:" + n + " -->";
      var i = doc.indexOf(a), j = doc.indexOf(b);
      if (i < 0 || j < 0) return;
      doc = doc.slice(0, i + a.length) + "\n" + texts[n] + "\n" + doc.slice(j);
    });
    if (names.length > 1) {
      var sa = "<!-- part2-gpd:summary -->", sb = "<!-- /part2-gpd:summary -->", si = doc.indexOf(sa), sj = doc.indexOf(sb);
      if (si >= 0 && sj >= 0) doc = doc.slice(0, si + sa.length) + "\n" + summary(all) + "\n" + doc.slice(sj);
    }
    fs.writeFileSync(docFile, doc);
  } else names.forEach(function (n) { console.log(texts[n]); });
}
module.exports = { report: report, summary: summary };
