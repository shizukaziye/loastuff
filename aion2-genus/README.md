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

- A press costs 4 Soul Crystals for each open slot plus a lock charge: 0, 8, 16, 36, 76, 156, 236, 316, 396 for 0 to 8 locks. Each crystal also costs 250 Kinah.
- At Insight 10 a slot rolls Heroic 5% and Unique 15%. The line is drawn evenly from the slot's list: 10 lines in slots 1, 3, 5, 6, 9; 12 in slots 2 and 8; 14 in slots 4 and 7 (12 on Special).
- `LINES` holds each line's Heroic and Unique range; `BOARDS`, `S15`, `S369`, `S7M`, `S7S` hold the lists.

Heroic ranges and the lists are from Aion2Data's read of the client (build 2026.11.11). Unique ranges marked `uRead` are printed in a guide; the rest are the printed minimum doubled. The Auto Analysis window shows each grade's minimum and maximum, so they are easy to check in game.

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
- **Critical Hit, Accuracy and Damage Boost are curves, not unit prices.** Each point makes the next worth less, and Critical Hit and Accuracy are worth nothing past their caps. `plan` prices all three at the slope of the curve where the plan ends. For the two capped stats it searches, one after the other, for the price that equals that slope (`settle`). A higher price buys more and the slope falls as you buy, so the two cross once. At a kink in the curve (a cap; with two sheets mixed, each sheet's cap: `critKinks`, `accKinks`) the slope drops at a step, and the plan lands on the kink and goes no further. Reported damage uses the curves themselves (`valuer.critAt`, `accAt`, `poolAt`).
- **One price cannot always land on a cap.** At a high price each slot holds out for one line, so a small move in the price flips that slot on all five boards at once and the plan jumps over the cap. When the shared price misses, `plan` gives each board its own prices for Critical Hit and Accuracy: it tries a few (`STEPS`) board by board and keeps whatever raises damage less cost.
- **Budgets in the millions.** `LADDER` ends at a plan of about 660,000 crystals. Past it the page climbs `LADDER_HIGH`, only as far as the budget needs. The top rung takes nothing but the top 1% of rolls on each slot's best line: about 14 million crystals and 99.4% of a perfect set at the page's defaults. A budget above that has nothing left to buy, and the page says so. A perfect set itself (the top roll in every slot) has no finite price when rolls are even.
- Damage per line comes from Damage Math's `A2` model on the chosen sheet (`valuer`). A genus Damage Boost line counts only on its own board, against bosses of that genus.

## Two sheets (`mix`, `LATER`)

Boards last and stats grow, so the page prices every line twice: on the visitor's sheet (today) and on a Korean endgame Ranger's (`LATER`). The slider in the rail sets the weight on the Korean price, 50% by default.

- `mix(a, b, t)` takes two `valuer` results and returns one with the same shape. Lines priced by the unit average their units; the three curves average point by point. Each sheet keeps its own caps.
- `plan` reports three figures. `total` is the mixed, counted damage. `real` is today's sheet alone, every line at full; `realLater` is the Korean sheet alone. To split them, each atom carries `vt`, the worth of its unit-priced line on today's sheet, and `forward` sums it next to `v`.
- Both sides share the stance, the side rates, the boss genus and `capWeight`. The Korean side has its own boss and Accuracy (`LATER.opts`).

**The Korean sheet, read 2026-12-11.** `LATER.values` goes on top of Damage Math's `MODEL_DEFAULTS`.

| Field | Value | From |
|---|---|---|
| Attack 13,461, Critical Hit 4,717, Accuracy 3,507, Damage Boost 107.8%, Weapon 88.6%, Critical 78.8%, Front 34.2%, Double 62.8%, Perfect 72.2%, Multi-hit 38.1%, Combat Speed 96.7%, Front Attack 28 | read in game | one Ranger's stat window, [Inven, 2026-12-11](https://www.inven.co.kr/board/aion2/6450/22683) |
| Attack Increase 62.4%, PvE Damage Boost 57.5%, Penetration 2,650, bow 678 to 853, PvE and Boss Attack 252, shard bonus 242, cooldown 24.5% | summed from gear | [aion2tool](https://aion2tool.com/), the top-ranked Korean Ranger that day. The window was scrolled past these rows. |
| Critical Attack 100 | read in game | a second Ranger's window, [Inven, 2026-12-09](https://www.inven.co.kr/board/aion2/6450/22626) |
| Attack Bonus 583, base Attack 237 | guessed | 448 on the gear (aion2tool) plus the 135 a Global Daevanion board gives; base Attack as on the Global sheets |
| Boss Damage Boost 0 | not found | |
| Double resist 30% | Korean tests | 64% on the dummy fell to 31.7% on a boss over 312 hits ([Inven](https://www.inven.co.kr/board/aion2/6438/15615)); Kanon's Bible says every boss from Dramata on carries 30% |
| Critical Damage tolerance 25%, Weapon tolerance 15% | Korean test | the last Transcendence 4 boss ([DC Inside](https://gall.dcinside.com/mgallery/board/view/?id=aion2&no=1724014)) |
| Damage Tolerance 65%, Defense 10,000 | not found | nobody has published either for a current Korean raid, so both stay at the Global Ludra figures and the two sheets differ only by what is known. Older Korean bosses measured 44% and about 80%. |
| Crit rate 80%, cap 80% | Korean client and logs | the cap is in the [July 1, 2026 patch note](https://www.inven.co.kr/board/aion2/6388/231368); dummy logs at 4,100 to 5,000 Critical Hit sit on it ([Inven](https://www.inven.co.kr/board/aion2/6449/26878)). No Korean boss's Critical Hit Resist is published. |
| Accuracy cut 2,800 | Kanon's Bible | Muspel's Grail, the last raid with a published cut. The current raid's is not published. |

- **Critical Hit and Accuracy are worth nothing on the Korean sheet.** That rests on the two rows above. If the current Korean raid asks for more than those players carry, both are worth more than the page says.
- **Global's rules on the Korean side** for Multi-hit (one proc, 11%), the skill multiplier and flat skill damage. Korea's aion2tool counts Multi-hit as a chain, worth about three times as much per point.
- **A Ranger's sheet for every class.** There is one Korean sheet. Other classes will differ, most of all in Front and Back Damage Boost.
- The top Global Rangers have moved since the default sheet was read (gear score about 3,850 on aion2tool on 2026-12-11 against Paroxysmal's 3,396 in November). The default sheet is unchanged.

## Line formulas (`valuer`)

All values are `100 x ln(damage after / damage before)`, so they add.

| Line | How it is priced |
|---|---|
| PvE, plain and genus Damage Boost | one sum: `1 + Damage Boost + PvE + Boss - target tolerance`; a curve (`poolAt`) |
| Double Chance, Weapon Damage Boost, Multi-hit, Perfect | `A2` gain per 1%, on the sheet |
| Front and Back Attack Damage Boost | `A2` gain on the share of hits from that side (below) |
| Attack Bonus, Max Attack | `A2` gain per point. Max Attack adds half its value to average Attack, plus Perfect |
| Penetration | each 100 adds 10 damage per skill use while the target's Defense is above it; the built-in sheets take Ludra at 10,000 Defense, so a 200 roll is the best line in slots 1 and 5 |
| Critical Hit | 10 points above the boss's resist = 1% crit, capped at 50%; a curve (`critAt`), zero past the cap |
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
- **Capped stats.** `capWeight` scales the Critical Hit and Accuracy curves when the solver chooses. It was 50% until the Korean sheet arrived (Shizu's call: both are worth nothing past the cap, and gear takes you there). The Korean sheet counts both at nothing, so at the default 50% weight they still come out at half, and `capWeight` now starts at 100%. `plan.total` is the counted damage; `plan.real` is every line at full on today's sheet.

## Checks (`test.js`)

- Press costs against the client's table.
- Raid Relay's finished-board table: four chosen Heroic lines 25,500 crystals (solver 25,489), four Unique-or-better 6,300 (6,347), Special about 2,400 cheaper (2,438).
- Line values on Paroxysmal's sheet: front and back shares, the accuracy formula by hand, crit-only lines at today's crit and at the cap, and Max Attack against Attack Bonus on a Korean and a Global sheet.
- The books balance: price x gain - cost equals the value the solver reports.
- Boards played roll by roll with true continuous rolls and the solver's rules: bill, gain and net within a few percent of what it expects. This is the test of the grids.
- The plan: a higher price never buys less, no plan beats a perfect set, it stops at the crit and accuracy caps, counted and real damage add up as defined, cold and warm starts agree, and a started board is left alone at a low price.
- Two sheets: a mix at weight 0 gives today's plan and at weight 1 the Korean sheet's own; units and curves are weighted averages; with the capped stats at full, counted damage = the weighted average of the two sheets' figures; the ladder still rises on a mix.
- Budgets in the millions: up `LADDER_HIGH` a higher price still never buys less, and the top rung lands between 99% and 100% of a perfect set.

## What is assumed

The page's own "What the page assumes" list is the full set. The ones most likely to move:

- **The Korean sheet** is one player's window with gaps filled from a tool's sums, against a boss whose Damage Tolerance and Defense nobody has published. See "Two sheets".
- **Rolls are even inside a grade's range.** The client does not say.
- **Lines below Unique count as nothing.**
- **Genus Damage Boost adds into the Damage Boost sum.** Untested. If it multiplies on its own it is worth more.
- **The parry figures are player tests** (Aion 2 Maps, Timesaver): 6.66 to 10 per 100 Accuracy, 20% to 50% lost on a parried hit. `OPTS` holds 6.7 and 50.
- **Accuracy starts at 1,000 against 1,200.** The sheets carry no Accuracy, so this is a guess until the visitor types theirs.
- **Crystals a week** (6,500 free, 27,500 with three keys a day) are as of late November 2026 and sit in `index.html` as two buttons and a paragraph.

## Saved state

`app.js` keeps one object in `localStorage`, versioned by `v` (3 since the Korean sheet; `later` is the slider, 0 to 100). `merge()` drops anything it does not recognise. A save from before v3 loses its `capWeight`, which then starts at 100%. "My Damage Math sheet" reads Damage Math's own save (`aion2-damage-math-v3`) and never writes to it.
