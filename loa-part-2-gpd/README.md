# Part 2 GPD

https://www.loseii.com/loa-part-2-gpd/

The GPD Chart's successor for Lost Ark's Part 2 rework (Korea 2026-12-23,
Global 2027-01-20). One page: pick what you will pay for 1% damage and it
works out where every Part 2 growth system stops, what the whole character
costs, the buy order across all of them, and the math behind each number with
a live table at your prices. Damage dealers only.

Static, no Worker, no build. Everything runs in the browser from two JSON
files.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: prose, formulas and the empty tables |
| `style.css` | Its styles; colours come from `/shared/tokens.css` |
| `model.js` | The model, for the page and for Node (`Part2Model.create(GAME, given)`) |
| `app.js` | Reads the data, solves the build at the chosen bracket, fills the page |
| `data/game.json` | Game tables: the Combat Power formula's constants, honing, refining, lines, infusion, gems, engravings, Ark Grid bands |
| `data/prices.json` | Price sets, gold per one unit: three Korean dates and an NA projection |
| `test.js` | The model against published figures and against itself |
| `tools/report.js` | The same tables as markdown, for `docs/research.md` |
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
stat points, cores) is taken as given.

## Changing things

- **Prices.** Add or edit a set in `data/prices.json`. The page's Prices menu
  and `tools/report.js --prices <name>` both pick it up. Bump `DATA_V` in
  `app.js` so browsers fetch the new file, and the `?v=` on `app.js` in
  `index.html`.
- **Game tables.** Edit `data/game.json`, run `node test.js`, bump `DATA_V`.
- **The model.** Edit `model.js`, run `node test.js`, bump its `?v=` in
  `index.html`. `test.js` pins the whole-character cost at each bracket for
  Korea's 2026-12-27 prices to 1%; if a change is meant to move those, update
  the pins there and the tier figures in `index.html`'s Recommendations.
- **The write-up's tables.** `node tools/report.js --all --write-doc`.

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
- Infusion ignores controllers; refine lines ignore a flash staying put and
  price every tuning stone at the shop.
- The Esther weapon is an estimate outside the model.
- Supports are not modelled.

Game tables and the Combat Power formula are from Kenivia's Honing-Forecast
(`research/combat-power-gate`, AGPL-3.0): facts used, nothing copied. Full
sources are in `docs/research.md`.
