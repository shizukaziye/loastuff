# Part 2 GPD

https://www.loseii.com/loa-part-2-gpd/

The GPD Chart's successor for Lost Ark's Part 2 rework (Korea 2026-12-23,
Global 2027-01-20). One page: look a character up on lostark.bible (or start
a fresh one), see what it becomes in Part 2, and get the cheapest upgrades to
each raid's entry Combat Power, tier by tier: gold, damage gained, Combat
Power after. Every upgrade opens into what it takes, where the materials come
from and how the system works, and the math behind each system sits under the
plan with a live table at your prices. Damage dealers only.

Static, no build. Everything runs in the browser from two JSON files; the
lookup asks the site's two lostark.bible Workers (`astrogem-bible` and
`bracelet-bible`, the same calls `loa-gpd/` makes). A `?region=NA&name=…`
query looks that character up on load.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: prose, formulas and the empty tables |
| `style.css` | Its styles; colours come from `/shared/tokens.css` |
| `model.js` | The model, for the page and for Node (`Part2Model.create(GAME, given)`) |
| `planner.js` | One character: the Part 1 to Part 2 transfer, the character's own systems, the walk up the Combat Power ladder and its tiers (`Part2Planner.create(Part2Model, model)`) |
| `app.js` | The lookup, the character editor, the plan and its details, the reference tables |
| `data/game.json` | Game tables: the Combat Power formula's constants, honing, refining, lines, infusion, gems, engravings, Ark Grid bands, the raids' entry figures and loot odds, the official transfer tables |
| `data/prices.json` | Price sets, gold per one unit: three Korean dates and an NA projection |
| `data/scrolls.json` | One accessory infusion slot simulated from no scroll and from each scroll grade, with and without controllers; written by `tools/scroll-sim.js` |
| `test.js` | The model against published figures and against itself |
| `tools/report.js` | The same tables as markdown, for `docs/research.md` |
| `tools/scroll-sim.js` | The scroll simulation: 20,000 seeded lives of a slot from each start, recorded at every stop a plan could end on |
| `docs/research.md` | The research write-up: what each system is, every source, every table for every price set, what was checked and what is not settled |

## The model in one paragraph

Damage is `D = 100 · ln(multiplier)`, gold per 1% is `gold / D`
(`loa-gpd/docs/METHODOLOGY.md`). The multiplier is the client's Combat Power
formula, which is exact on what a character wears. Each system is a list of
stops with a gold cost from nothing. At a bracket G every system takes the
stop that leaves the most over, `D × G − gold`; the systems share additive
pools (amplification, attack %, the gem row, the infusion row), so they are
solved one at a time against the others until none moves. Everything is
bought at the market; what gold cannot buy (engraving slot levels, cards,
stat points, cores) is taken as given. That bracket solver is what
`tools/report.js` and the write-up's tables use.

## The planner in one paragraph

`planner.js` starts from a character instead of from nothing. `translate()`
applies the official transfer tables (`game.json`, `transfer`) to a
lostark.bible pull: old item level to grade and refine, honing kept by slot,
accessories to scroll grades, the bracelet to a sigil scroll, stone nodes to
engraving slot levels, astrogems to side-node levels. Each system is then the
same ladder as in the model with a `start`, and `path()` walks it: at every
turn it buys the stretch that costs the least gold per 1% anywhere on the
sheet, never un-buys, prices a scroll whole when it replaces what a slot
holds, and stops at 30M a percent. When the Combat Power passes a raid's
entry figure, the gear that raid drops arrives as a step with no gold.
`tiers()` cuts the walk at each entry figure and then every 2,000.

What the planner guesses, and says so on the page: the sigil scroll's grade
(Smilegate published the lines a grade can carry, not which bracelet earns
it), relic books (no pull carries them), the vambrace when the pull is older
than the vambrace reader, which slots a raid's drops fill and at what grade,
and where a character's own Ark Grid nodes sit between the priced bands.

## Changing things

- **Prices.** Add or edit a set in `data/prices.json`. The page's Prices menu
  and `tools/report.js --prices <name>` both pick it up. Bump `DATA_V` in
  `app.js` so browsers fetch the new file, and the `?v=` on `app.js` in
  `index.html`.
- **Game tables.** Edit `data/game.json`, run `node test.js`, bump `DATA_V`.
- **The planner or the page.** Edit `planner.js` or `app.js`, run
  `node test.js`, bump that file's `?v=` in `index.html`.
- **The model.** Edit `model.js`, run `node test.js`, bump its `?v=` in
  `index.html`. `test.js` pins the whole-character cost at each bracket for
  Korea's 2026-12-27 prices to 1%; if a change is meant to move those, update
  the pins there and the tier figures in `index.html`'s Recommendations.
- **The write-up's tables.** `node tools/report.js --all --write-doc`.
- **The scroll simulation.** After a change to `data/game.json`'s infusion
  tables, or to the rule in `tools/scroll-sim.js`, run
  `node tools/scroll-sim.js --write` (about two minutes; the same arguments
  write the same file), then `node test.js`, and bump `SIM_V` in `app.js`
  and the `?v=` on `app.js`.

The zone caches `.js` and `.css` for hours: every local file is loaded with a
`?v=` pin, and a change is not live until its pin moves.

## Checks

```bash
node test.js
```

Runs in CI (`.github/workflows/checks.yml`) and in the root `npm run check`.

## Known limits

- Combat Power is not damage. Nobody has yet measured +1% Combat Power
  against +1% damage on one character.
- Ark Grid costs are the site's NA figures in every price set (scalable on
  the page).
- The planner's infusion ignores controllers; only the scroll table on the
  page spends them, by one simple rule. Refine lines ignore a flash staying
  put and price every tuning stone at the shop.
- The Esther weapon is an estimate outside the model.
- Supports are not modelled.

Game tables and the Combat Power formula are from Kenivia's Honing-Forecast
(`research/combat-power-gate`, AGPL-3.0): facts used, nothing copied. Full
sources are in `docs/research.md`.
