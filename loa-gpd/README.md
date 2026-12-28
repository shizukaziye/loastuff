# loa-gpd

A gold-per-damage chart for Lost Ark: every progression system on one scale, so
you can see what your next million gold is actually worth.

Two axes. **Support**, where "damage" means the damage a support hands to the
party — the accessory calculator's model, with the party multiplier on the gold
axis so the numbers match the astrogem calculator. **DPS**, where it is the
character's own damage on the bracelet calculator's model.

Systems charted:

- **Honing** — T4 Upper (1675) normal track, +11 through +25. Two rows: all five
  armour pieces together, and the weapon on its own.
- **Vambrace** — the Belgardin piece, +0 through +25. The step that reaches +10,
  +15 or +20 carries that level's limit break (raid drops, no gold), and a
  stretch nobody stops inside is priced as one.
- **Karma** — Karmic Enlightenment past level 21.
- **Ability stone** — 7-7 up to 9-7.
- **Skill gems** — levelling the set.
- **Bracelet** — the bracelet calculator's F to S+ ladder, priced by rolling.
- **Accessories** — neck, earring and ring, built live from the accessory
  calculator's price lattice, starting from the growth shop piece (one high line,
  two low flats). Switches above the plan choose which flat-line and main-stat
  families count and whether sidegrades count; the default is no flat line,
  high main stat, sidegrades allowed.
- **Ark grid** — a simulated account cutting rares or epics, one ladder each,
  priced tier by tier from 250k to 100M gold per 1%.

A character lookup (lostark.bible) places one character on every ladder and
names the cheapest next upgrade. That placement, and every row the chart draws,
lives in `lookup.js`, which the loseii profile pages load too:
`await GpdLookup.ready()`, then `GpdLookup.place({ record, astro, axis })`. An
edit to it bumps its `?v=` pin on every page that loads it.

**Loseii Score** — the plan's build, and on the profile pages a looked-up
character, as damage on the in-game Combat Power scale: every system's damage
against the chart's reference character, multiplied, times one constant fitted
so the median NA character scores its own CP. `model/loseii-score.js` (Python
twin `model/loseii_score.py`); `GpdLookup.score({ record, astro, axis })` is the
one call. Check it with

    node tools/verify-loseii-score.js            # panel, scale, cases, invariants, Python parity
    node tools/verify-loseii-score.js --capture  # after an intended model or table change

and `node tools/verify.js` for the chart's model. Method, what is not scored,
and the check against lopec.kr: [docs/METHODOLOGY.md](docs/METHODOLOGY.md#loseii-score).

Game tables come from Maxroll's planner feed and are re-baked by
`python tools/fetch-game-data.py` (the two honing tables, karma and the
vambrace), which cross-checks itself against bebkok's gear sheet. After a
vambrace table change, `node tools/build-vambrace-dps.js` re-bakes the DPS
axis's vambrace damage into `data/rows-dps.json`; `tools/verify.js` fails if
the two disagree. See [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

**Part 2** (Korea 2026-12-23, Global 2027-01-20) replaces every system this
chart prices. Its chart is a page of its own, [Part 2 GPD](../loa-part-2-gpd/)
(`/loa-part-2-gpd/`), on the same scale: the model, the game tables, the price
sets and the research write-up all live in that folder.

Lives at https://www.loseii.com/loa-gpd/ inside the [loastuff](https://github.com/shizukaziye/loastuff)
monorepo (`loa-gpd/`), since 2026-09-22. `shizukaziye.github.io/loa-gpd` redirects here.
