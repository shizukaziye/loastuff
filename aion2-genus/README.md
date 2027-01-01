# Aion 2 Genus Boards

https://www.loseii.com/aion2-genus/

The most damage from Genus Insight for the fewest Soul Crystals, for PvE on the Global client. You set a budget; the page says which lines to lock on each of the five boards, when to lock them and when to stop. Enter a board as it stands and its card gives the next move and the cost left.

## Files

No build. Each file loads with a `?v=` pin:

- `index.html`: the markup and the static text (how it works, what it assumes, sources)
- `style.css`: only what Damage Math's stylesheet lacks (tiles, tabs, lock table, board cards)
- `genus.js`: the game's numbers and the solver (`A2G`). Pure functions, no DOM. Also runs under node.
- `app.js`: everything on screen and the saved state (`localStorage` key `aion2-genus-v1`)
- `test.js`: `node test.js`; also `npm run check:aion2-genus` at the repo root and a step in `checks.yml`

The page also loads three files from `/aion2-damage-math/`: `style.css` (the look), `model.js` (the damage model, `A2`) and `presets.js` (the built-in sheets, `A2P`). **When one of those changes, bump its pin in this folder's `index.html` too.** `tools/check-cross-pins.mjs` fails until you do.

**Bump a file's `?v=` pin in `index.html` whenever that file changes.** The zone caches `.css` and `.js` for hours.

## The game's numbers (`genus.js`, top of file)

- A press costs 4 Soul Crystals and 1,000 Kinah for each open slot, plus a lock charge: 0, 8, 16, 36, 76, 156, 236, 316, 396 for 0 to 8 locks (`PRESS_BASE`, `LOCK_EXTRA`). The whole press is 36, 40, 44, 60, 96, 172, 248, 324, 400, and Kinah is 250 a crystal throughout. Shizu reads these in game.
- At Insight 10 a slot rolls Heroic 5% and Unique 15%. The grade is drawn first, then the line, evenly from the slot's list for that grade: 10 lines in slots 1, 3, 5, 6, 9; 12 in slots 2 and 8; 14 in slots 4 and 7 (12 on Special). The value is drawn evenly from the line's range.
- `LINES` holds each line's Heroic and Unique range; `BOARDS`, `S15`, `S369`, `S7M`, `S7S` hold the lists.

**The 2026-12-22 recheck** (Shizu asked for every assumption to be checked against what has been learned since November):

- **The press cost: a mistake made and undone the same day.** The recheck switched the page to a flat 4 crystals a press (4, 12, 20, 40 ... 400) because Aion 2 Maps says so (its calculator data has "analyze: 4 crystals, 1,000 Kinah" and its Hidden Cubes guide says one 1,000 crystal cube pays for 250 Analyzes). That was wrong: Shizu confirmed in game that a press costs 4 crystals for each open slot (36 with nothing locked; 400 crystals and 100,000 Kinah with eight locks), which is also what Raid Relay prints. The page was on the flat price for about an hour (genus.js pin 5) and is back on the per-slot price from pin 6. Lesson: a number the player can read on the Analyze button is not changed on the strength of a guide.
- **Ranges.** Every Unique and Heroic range now comes from that same client read. Four were off: PvE Accuracy at Unique is 20 to 40 (was 15 to 30) and PvE, Boss and Critical Attack at Unique are 8 to 16 (were 6 to 12). Penetration at Unique (75 to 150) and Front and Back Attack are not in its list (`uRead: false`).
- **Odds and even rolls.** NCSOFT's own disclosure for Korea (`probability.plaync.com/api/aion2/...`, version 2026-12-15) gives the same grade odds by Insight level, says the grade is drawn before the line, and says a range is drawn evenly. Korea's boards hold different lines (the Damage Boost lines sit in slots 3 and 9 of the genus boards, their tolerance twins in slot 6), so its line lists do not apply to Global.
- **Critical Hit increase** multiplies a Critical Hit line (`valuer`'s `ci`, from the sheet's `critInc`); Front and Back Attack Critical Hit are added after it. Crit amounts in the solver are points after the increase.
- **Accuracy: tried and put back.** The recheck set `OPTS.acc` and `OPTS.block` both to 1,100 (Aion 2 Maps' fight logs have Eternal Ludra parrying about 1% of hits), which priced Accuracy lines at nothing. It rests on one site and on a guess at the player's own Accuracy, so the defaults are back at 1,000 against 1,200 until Shizu gives a stat-window Accuracy and a parry rate from Combat Analysis.
- **PvE Attack and Boss Attack** can be switched in (`opts.bossAtk`, "PvE Attack and Boss Attack lines" on the page; off by default, Shizu's call of 2026-11-22). They sit in `S15.lines` and are priced at nothing while it is off. Switched in they add under 0.1% to a plan.
- Seen, not changed: Ludra's Critical Hit Resist stays 1,200 in Damage Math's target (Aion 2 Maps reads about 1,120 to 1,150 on the mid-bosses and 1,250 to 1,350 on Eternal Ludra); Power Shard Damage Bonus stays 1% on the shard for each 100 (Aion 2 Maps now reads it as flat Attack on shard skills, which comes to about the same for a 16 roll); the built-in sheets are still 16 November's.

The Auto Analysis window shows each grade's minimum and maximum, so the ranges are easy to check in game.

## The solver

A board's state is which slots are locked. After a press you may stop (every line stays), press again, or lock some of what shows and press again. `solveBoard` finds, for each of the 48 states, what one more press is worth:

```
W(state) = -cost(state) + E[ max( stop and keep it all,
                                  W(state),
                                  best over subsets L of the lines showing: value(L) + W(state + L) ) ]
```

Values are `price x % damage`, where price is the Soul Crystals paid for +1% damage. The page picks the price whose plan spends your budget (`sweep`, `priceFor`), then runs `plan` at that price.

- A press can land any mix of useful lines. `enumerate` lists every mix of up to four at once; values sit on a fine grid for one line (nine bands per line and grade, `ROLL`, narrowing to the top 1% of the range) and coarser grids for two, three and four (7, 3 and 2 bins). Slots of one class are alike, so each mix is counted once with its multiplicity.
- `forward` follows the policy from any state and returns the expected crystals, presses and damage. `simulate` plays the same policy with a seeded generator for the spread of the bill.
- **Critical Hit, Accuracy and Damage Boost are curves, not unit prices.** Each point makes the next worth less, and Critical Hit and Accuracy are worth nothing past their caps. `plan` prices all three at the slope of the curve where the plan ends. For the two capped stats it searches, one after the other, for the price at which the plan lands on the cap and no further (`settle`). Reported damage uses the curves themselves (`valuer.critAt`, `accAt`, `poolAt`).
- **One price cannot always land on a cap.** At a high price each slot holds out for one line, so a small move in the price flips that slot on all five boards at once and the plan jumps over the cap. When the shared price misses, `plan` gives each board its own prices for Critical Hit and Accuracy: it tries a few (`STEPS`) board by board and keeps whatever raises damage less cost.
- **Budgets in the millions.** `LADDER` ends at a plan of about 350,000 crystals. Past it the page climbs `LADDER_HIGH`, only as far as the budget needs. The top rung takes nothing but the top 1% of rolls on each slot's best line: about 6 million crystals on Paroxysmal's sheet. Its counted damage can edge a fraction past `perfect()`'s, because a plan prices Critical Hit on the average board; the page raises the ceiling it shows to match (`app.js`, `finish`). A budget above that has nothing left to buy, and the page says so. A perfect set itself (the top roll in every slot) has no finite price when rolls are even.
- Damage per line comes from Damage Math's `A2` model on the chosen sheet (`valuer`). A genus Damage Boost line counts only on its own board, against bosses of that genus.

## Line formulas (`valuer`)

All values are `100 x ln(damage after / damage before)`, so they add.

| Line | How it is priced |
|---|---|
| PvE, plain and genus Damage Boost | one sum: `1 + Damage Boost + PvE + Boss - target tolerance`; a curve (`poolAt`) |
| Double Chance, Weapon Damage Boost, Multi-hit, Perfect | `A2` gain per 1%, on the sheet |
| Front and Back Attack Damage Boost | `A2` gain on the share of hits from that side (below) |
| Attack Bonus, Max Attack | `A2` gain per point. Max Attack adds half its value to average Attack, plus Perfect |
| Penetration | each 100 adds 10 damage per skill use while the target's Defense is above it; the built-in sheets take Ludra at 10,000 Defense, so a 200 roll is the best line in slots 1 and 5 |
| Critical Hit | 10 points above the boss's resist = 1% crit, capped at 50%; a roll grows by the sheet's Critical Hit increase; a curve (`critAt`), zero past the cap |
| Front and Back Attack Critical Hit | Critical Hit times the share of hits from that side |
| Critical Damage Boost | `A2` gain at the crit rate the plan ENDS with (`critLines`), not today's |
| PvE, Boss, Front, Back and Critical Attack | left out (`LEFT_OUT`); see below |
| Accuracy Bonus, PvE Accuracy | parry chance = 6.7% per 100 Accuracy short of the boss's Block, capped at 80%; a parried hit loses half; hits from behind are never parried; a curve (`accAt`), zero once the gap is closed |
| Power Shard Damage Bonus | 100 points = 1% on the shard's bonus |

- **Left out: PvE Attack, Boss Attack, Front Attack, Back Attack, Critical Attack** (Shizu's call, 2026-11-22). The solver never locks them and the dropdowns do not list them; `valuer` still prices them so the tests can show the comparison. Why:
  - All five are added after Attack Increase, so Weapon Damage Boost, the Power Shard and Attack Increase never multiply them (Kanon's Bible: "Because this added after Attack Increase the value is less than Pure Attack").
  - Each counts only under a condition: on a boss (Boss Attack measured 0 on the training dummy), from one side, on a crit (and Critical Attack is cut by the target's Critical Damage Defense), never in PvP.
  - The one measured Global test (Aion 2 Maps, one Ranger, build of 2026-10-28): 10 Attack = +0.27% on bosses, 10 Boss Attack = +0.13% to +0.14%. That is half of Attack per point, and the `A2` formula agrees on that Ranger's sheet (0.46). On Paroxysmal's sheet, with less Weapon Damage Boost and Attack Increase, the formula gives 0.62: a Boss Attack 20 roll comes to +0.36% there, level with Attack Bonus 16 (+0.35%) and Max Attack 20 (+0.33%). So on that sheet the model does not rank Boss Attack last; it is left out on Shizu's call and Kanon's tiers.
  - Kanon's tiers: Attack, Max Attack, Attack Bonus first; PvE and Boss Attack second; Front, Back, Species and Critical Attack last. No source calls PvE or Boss Attack bad outright, and nobody has published a measured Global value for PvE Attack, Max Attack or Attack Bonus.
  - Cost of leaving them out: about 0.3% counted damage at a 100,000-crystal budget.
- **Sides.** `stance` is the side you fight from. Front lines count on `frontRate` (85%) of hits when you play the front and back lines on the rest; play the back and it is `backRate` (70%) from behind. The share that can be parried is everything not from behind.
- **Half for capped stats.** `capWeight` (50%) scales the Critical Hit and Accuracy curves when the solver chooses. `plan.total` is that counted damage; `plan.real` is every line at full on today's sheet.

## Checks (`test.js`)

- Press costs as read in game: 36, 40, 44, 60, 96, 172, 248, 324, 400.
- Raid Relay's finished-board table: four chosen Heroic lines 25,500 and four Unique-or-better lines 6,300; the solver returns 25,489 and 6,347.
- Line values on Paroxysmal's sheet: front and back shares, the accuracy formula by hand, crit-only lines at today's crit and at the cap, and Max Attack against Attack Bonus on a Korean and a Global sheet.
- The books balance: price x gain - cost equals the value the solver reports.
- Boards played roll by roll with true continuous rolls and the solver's rules: bill, gain and net within a few percent of what it expects. This is the test of the grids.
- The plan: a higher price never buys less, no plan beats a perfect set, it stops at the crit and accuracy caps, counted and real damage add up as defined, cold and warm starts agree, and a started board is left alone at a low price.
- Budgets in the millions: up `LADDER_HIGH` a higher price still never buys less, and the top rung lands between 99% and 100% of a perfect set.

## What is assumed

The page's own "What the page assumes" list is the full set. The ones most likely to move:

- **Rolls are even inside a grade's range.** NCSOFT states it for Korea; taken to hold on Global.
- **Lines below Unique count as nothing.**
- **Genus Damage Boost adds into the Damage Boost sum.** Asian-release tests say every Damage Boost shares one sum; untested on Global.
- **The parry figures are player tests** (Aion 2 Maps, Timesaver): 6.66 to 10 per 100 Accuracy, 20% to 50% lost on a parried hit. `OPTS` holds 6.7 and 50.
- **Accuracy starts at 1,000 against 1,200.** The sheets carry no Accuracy; the visitor types theirs.
- **Crystals a week** (6,500 free, 27,500 with three keys a day) are a late November 2026 estimate and sit in `index.html` as two buttons and a paragraph, and in `app.js` as `WEEKLY`. The recheck lowered them to 4,500 and 25,500 on an unconfirmed reading that the attendance boards had ended; put back the same day.
- **The built-in sheets are 16 November's**, before Season 2.

## Saved state

`app.js` keeps one object in `localStorage`, versioned by `v` (4 since 2026-12-22: a version 3 save still holding that version's starting Accuracy, Block or weekly crystals moves back to 1,000, 1,200 and 6,500). `merge()` drops anything it does not recognise. "My Damage Math sheet" reads Damage Math's own save (`aion2-damage-math-v3`) and never writes to it.

## The Combat Power plan (the "Plan for" switch)

Shizu, 2026-12-22: "i just wanted a toggle on the genus page to calculate with cp not damage", then, on seeing a separate layout behind the switch: "the whole ui should be identical ... it should be the same as the damage page just diff numbers". So there is one page. The switch in the masthead (`?mode=cp`, remembered under `aion2-genus-mode`) changes the table of lines the solver runs on and the unit the numbers are shown in. Nothing else.

- `genus.js` is a factory: `build(null)` is the damage solver (`A2G`, unchanged), `A2G.build(alt)` is the same code over another table, with slots 2 and 8 as a fifth class (144 states) and a flat valuer (`inputs.w` = value of one point of each line; no curves, no caps).
- `cp/cp.js` (global `A2GC`) is that table plus `A2G.build`. Weights are the CP Planner's (`A2K.tune(cp)`, `CPL`); `LINES[id].w` names the weight, `null` means no Combat Power figure has been read and the line counts as 0. The solver's value unit is `SCALE` (500) Combat Power, so the damage ladder of prices fits; `app.js` multiplies back in `fmtG`.
- `app.js`: `G` and `LINES` point at `A2G` or `A2GC` (`setMode`). Every render function is shared. Combat Power has its own boards in the saved state (`cpBoards`, and `cp` for the Combat Power typed), because the two tables list different lines.
- Text only one plan needs carries `only-dmg` or `only-cp` in `index.html` (the sheet picker and "The fight" against "Your Combat Power", a few words in headings, the notes on how lines are priced).
- **Estimates** (`est: true`, shown with a `*`): the Global ranges of the defence lines (slots 2, 7, 8), HP, MP, Block and Evasion are not published. Flat ones take NCSOFT's Korean ranges for the same line; percent ones take the range of the slot 4 line they mirror. Ask Shizu for tooltips.
- `cp/index.html` redirects to `../?mode=cp`. `cp/test.js` runs from `test.js`.

## Damage Tolerance lines

Shizu, 2026-12-31: "under damage on the genus page - can we add some sort of rating for the damage tolerance lines? they are incredible lines i think give them similar value to their cp gain compared to the respective damage boost line". Slot 7 now lists PvE Damage Tolerance (the four monster boards), Damage Tolerance and Critical Damage Tolerance (Cogni, Special) and Weapon Damage Tolerance (Fera). They add no damage; each is rated at its Damage Boost line's damage times Combat Power of 1% tolerance over Combat Power of 1% of that boost (`TOL_PAIR`, `tolRate` in `genus.js`; weights from `A2K.tune` at the Combat Power typed in the Combat Power view, 300,000 by default, where the ratio is about 0.6). The two pool lines take a first point of the Damage Boost sum. "Damage Tolerance lines" in The fight (`st.fight.tol`, on by default) turns it off. The rating is inside every damage total. Ranges are `cp/cp.js`'s estimates. Genus, Front and Back Attack tolerance have no Combat Power weight and stay out.

## The future-proof option

Shizu, 2026-12-22: "i want an option that is future proof which sounds like max attack prio"; asked how far ahead to plan, chose "Korean endgame sheet" (2026-12-24). "Price lines for" in The fight (`st.fight.future`, off by default) swaps the character for Damage Math's `kr` reference sheet (`futureSheet` in `app.js`) and keeps the boss, Penetration and the Global model settings of the sheet picked. On the default sheet a Max Attack 20 roll is then worth about twice Attack Bonus 16 or Penetration 200, and Critical Hit lines are worth nothing (the sheet is past the cap). The damage shown is damage on that sheet, not today's.

Shizu, 2026-12-31: "have a maxed global preset and maxed kr preset and also similar ones in between and below maxed". The select is now a ladder (`FUTURE` and `futureSheet` in `genus.js`; `st.fight.future` holds the rung's key, and an old save's `1` reads as `kr`): Halfway to maxed Global, Maxed Global, a third and two thirds of the way to Korea, Maxed Korea. Maxed Global (`GLOBAL_MAX`) is Purusa's sheet as NC's lookup showed it on 2026-12-22 with Perfect 50% and Weapon Damage Boost 40%. Those two are estimates of every source at once (gear tops out near 32 and 31; the rest is Marking Shot's 10%, a Chanter and genus lines) and want an in-game read. The rungs between blend the numbers in a straight line. Its Critical Hit is the picked sheet's own, and no number goes below the picked sheet's. The rungs between blend the numbers in a straight line.
