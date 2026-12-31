# Aion 2 CP Planner

Once called the KPD Chart, at `/aion2-kpd/`. That address redirects here (`_redirects`), and the saved state keeps its old `localStorage` keys so characters carry over.

https://www.loseii.com/aion2-planner/

The cheapest road to a Combat Power target, for PvE on the Global client. Every Enhance level, Amplify level, Sync and crafted Dragon Lord rung, Season 2's Heroic gear included, is priced on one scale for one character. A switch at the top sets what the whole page counts: Combat Power (the default) or damage, as Kinah per 100 Combat Power or per 1%.

Page order (Shizu, 2026-12-15): the target and a compact breakdown by piece; Stigma and Daevanion; honing per piece; Sync per line with the line to settle for and every better one; crafting per slot.

## Files

No build. Each file loads with a `?v=` pin:

- `index.html`: the markup and the static text (how it works, what is read and what is assumed, sources)
- `style.css`: only what Damage Math's stylesheet lacks (tiles, piece cards, tabs, the ladder, the curve)
- `kpd.js`: the game's numbers and the model (`A2K`). Pure functions, no DOM. Also runs under node.
- `app.js`: everything on screen and the saved state (`localStorage` key `aion2-kpd-v1`, kept from the old address so saves carry over)
- `collect.js`: the wings and titles lists (`A2C`), data only
- `prices.json`: the lowest Amplify Stone (Unique) listing on each server, with the four stones and the item level 36 gold pieces, baked by `fetch_prices.py`
- `fetch_prices.py`: writes `prices.json` from aion2.exchange; `refresh-data.yml` runs it every 6 hours
- `/functions/api/aion2-lookup.js` (repo root): the Pages Function that reads a character's gear from NC's lookup for the page
- `test.js`: `node test.js`; also `npm run check:aion2-planner` at the repo root and a step in `checks.yml`

The page also loads three files from `/aion2-damage-math/`: `style.css` (the look), `model.js` (the damage model, `A2`) and `presets.js` (the built-in sheets, `A2P`). **When one of those changes, bump its pin in this folder's `index.html` too.** `tools/check-cross-pins.mjs` fails until you do.

**Bump a file's `?v=` pin in `index.html` whenever that file changes.** The zone caches `.css` and `.js` for hours.

## Compare (`compare/`)

https://www.loseii.com/aion2-planner/compare/?a=NameA&b=NameB&sa=1102&sb=1102

Two characters side by side: where their Combat Power differs, source by source (Shizu, 2026-12-16). Files: `index.html`, `style.css`, `model.js` (`A2CMP`, pure, tested in `../test.js`), `page.js`. It loads `../kpd.js`: **keep that pin equal to the one in the planner's `index.html`.**

`compare(K, a, b)` takes two lookup answers, calls `tune` at the average of the two Combat Powers (so one piece is worth the same on both sides) and prices every stat by name (`STAT` maps NC's names to `CPL` keys). The chart is mega categories that open into rows, and a row opens into its pieces (Shizu, 2026-12-21), set in `CATS`: Gear (item level, Enhance, Amplify, Manastones), Soul Binding (stat lines, Soul Fuse lines, Active and Passive skill lines), Skills (Active and Passive levels trained, Stigma's five highest), Daevanion (stat nodes, Active and Passive skill nodes), Arcana (Pantheon points and Primal Vigor's set, Active and Passive skill lines), Runes/Amulet/Belt, Titles (worn; owned = count x `TITLE_AVG` 26, an estimate). A skill's level as NC lists it already holds what gear lines, Arcana and board nodes add, so its Combat Power is split by share of levels (each level at the skill's average) between those three and "trained". `rest` is the real gap minus everything counted: pets, closet, owned wings, Pantheon and the model's own error.

**Typed Stigma levels (2026-12-29).** NC's lookup can list a leveled Stigma at level 0 while the character's Combat Power counts the real level: barkbark on Siel read about 33,000 Combat Power under six characters of his size, all of it Stigma, and Aion 2 Maps' analyzer asks for his Noble Aura level for the same reason. The "Stigma levels" panel under the chart lists every Stigma that is leveled or slotted (`stigmaList`), one number box each; a typed level replaces NC's in a copy of the lookup answer (`withStigma`) and the chart recounts, so the Combat Power moves from "Not in the lookup" to the Stigma row. Typed levels are kept in the browser per server and name (`st.sg`) and ride in the link as `ta` and `tb` (`skill id.level`, comma separated). Which Stigma a character really has leveled cannot be read from NC; "slotted at level 0" alone is common and usually true.

## The game's numbers (`kpd.js`, top of file)

Read 14 December 2026.

| What | Value | From |
|---|---|---|
| Enhance chance | +1 to +10 always; +11 65%, +12 50%, +13 35%, +14 25%, +15 20%; each fail adds 5% | MetaBot's read of the Global client |
| Amplify chance | 66%, 50%, 33%, 25%, 20%; each fail adds 5, 4, 3, 2, 1% | MetaBot |
| A fail | keeps the level and the piece | MetaBot |
| Enhance cost | `ENH_COST`: Kinah and Enhance Stones per try, by item level 62 to 102 | MetaBot (62, 86, 102); the Korean official table (70, 78, 94) |
| Amplify cost | 600K, 900K, 1.4M, 2M, 3M Kinah and 6, 9, 12, 15, 20 Amplify Stone (Unique); the same for every slot | MetaBot |
| Amplify cap | 1 at item level 54 and 56, 3 at 62 and 70, 5 from 78 | MetaBot |
| Stats per level | `GAINS`: Attack, Defense and HP at every level | NC's character lookup |
| Sync line lists | `POOLS`: every line a slot can roll, weights and ranges at item level 86 | Aion 2 Maps' Build Analyzer (Sync tab) on three Nezekan Rangers, 2026-12-17; lows of the lines added that day are estimates |

NC's lookup returns a worn piece at any level you ask for, so the stat tables are exact where a character wearing that item level was read: weapon and guard at 70, 86 and 102; necklace, earrings and rings at 86 and 102; bracelet and armour at 86. Other item levels are a straight line through the nearest two and carry `est: true`, which the page shows as "an estimate".

Amplify adds 1% Damage Boost a level on a weapon or guard and 0.5% on a necklace, earring or ring. On a bracelet and on armour it adds 0.5% HP increase and 0.5% Damage Tolerance a level, which do no damage but are Combat Power (`CPW.armourAmp`, counted for both since 2026-12-17; the bracelet's was left out before).

## The model

- **Tries.** `tries(p, add)` gives the average number of tries and the most it can take when each fail adds `add` to the chance. A step's cost is average tries times one try. "With bad luck" is the most tries times one try.
- **One try** is the Kinah fee plus stones at your price. Enhance Stones cannot be traded, so their price is what you say they are worth (default 30 Kinah). Amplify Stones use the server's lowest listing unless you type a price.
- **Damage.** `track` hands each level's added Attack and Damage Boost to Damage Math's `A2.gain` on the chosen sheet. Gains are counted from the piece as it stands today, as a share of today's damage, so the steps on one piece add up to the whole road.
- **Stretches.** A step that costs more per 1% than the step after it is only worth taking on the way to that later step, so `stretches` prices the two as one. What comes out has rising prices, and one cut-off price then picks a stopping level. On an item level 86 weapon, +13, +14 and +15 join Amplify 1 and 2: nobody should stop between +12 and Amplify 2.
- **The plan.** `plan(tracks, price, metric)` takes every stretch at or below your price on each piece. A step on one piece is priced as if the others stay where they are; the error is small because the gains are small.
- **Combat Power.** The game gives no formula; the weights follow Aion 2 Maps' Build Analyzer, read on 30 characters (40k to 408k, all classes) on 2026-12-15. Offence is one product, `10 x E x (1 + Attack increase) x M`, where `E` is the attack sum and `M = 1 + Combat Speed + Double + 0.645 Damage Boost + 0.6 Weapon Damage Boost + 0.3 Critical Damage Boost + 0.26 Multi-hit + 0.2 Perfect`; a list of stats is flat (Cooldown Reduction 300 for 1%, Penetration 2 a point, and so on). The page only knows total Combat Power, so `tune(cp)` sets every weight in `CPL` from a straight line in `cp` (Attack `8.1 + 0.074 x cp / 1000`, 1% Combat Speed `20 + 1.57 x cp / 1000`, 1% Attack increase `3.15 x cp / 1000 - 59`), keeps the fixed ratios inside `M`, and builds Main and Pantheon stats from their two effects. `CPW` (levels) is filled from `CPL`. Typical miss 7 to 10%, worst about 20%. With no Combat Power typed the weights are a 172k character's. `CPL_GUESS` marks Time and Space, the only two not read. The page calls `tune(st.cp)` at the top of every render: `CPW` and `CPL` are module state, so a test that needs fixed weights calls `tune` first.
- **The scale.** Sync sums read a line's `gain` as a fraction (0.01 = one unit). `metricOuts(outs, 'cp')` swaps in Combat Power / 10,000 (`CP_UNIT`), so `syncRules`, `bestSync` and `syncAdvice` (`o.metric`) work unchanged on either scale.
- **The target.** `cheapest(groups, maxNeed, unit)` is a multiple-choice knapsack: one option from each group, least Kinah for at least the Combat Power asked. The page's groups (`solve` in `app.js`): for each piece, every level of the worn piece and every level of every crafted rung above it; for each stat line read by the lookup, every Sync bar. Exact for its inputs to within 10 Combat Power. It uses today's weights for every step and treats a Sync's average as certain.
- **Skill levels and Stigma.** `skillStep(kind, n)` is the Combat Power of level `n` of an Active, a Passive or a Stigma, read on 2026-12-15 by stepping skills up and down in the Build Analyzer on one Cleric at 180,000 (a Ranger at 276,000 shows the same 1,000 for an Active's level 20, so they are taken as flat). Active: 100 a level to 15, 200 from 16, plus 400, 700 and 800 at levels 12, 16 and 20. Passive: 100 to 14, 200 from 15 to 20, 300 from 21. Stigma: 100 for each point the level costs (1, 2, 4, 8 a level), plus 1,000, 1,500 and 2,000 at 10, 15 and 20; one Stigma from 0 to 20 is 75 points. `stigmaPlan(skills, points)` takes the five highest Stigmas as the slotted ones and finds the levels that add the most inside the points the character can hold (default 350, what a member can collect today; five at 20 take 375).
- **Daevanion.** `boardModel` turns the lookup's nodes into a graph (neighbours are up, down, left, right). A node costs 1, 2, 3 or 4 crystals by grade (Common, Rare, Legend, Unique), which gives the known 134, 134, 134, 168 and 232 for the boards. `BOARD_W` holds Combat Power per point of each node stat on the same Cleric; every stat but Cooldown Reduction is scaled by `CPW.atk / 20.4`. PvP and Status Effect stats add nothing, so Azphel is shown and not routed. A skill node is worth the level it adds (`nodeGain`). `reach` is the cheapest road to every unopened node; `grow` spends crystals on the road with the most Combat Power a crystal; `bestBoard(M, budget)` keeps what is open or first closes end nodes under a bar per crystal, and takes the bar that ends highest. It is a search, not a proof. `boardPlan` returns what is open, the best route for the same crystals (`same`), the best at the crystals that exist (`best`: 416 for the four stat boards, 180 for Ariel, both editable) and every node (`full`). The four stat boards share one pool; Ariel has its own. Pools are picked by the board's name (`BOARD_GROUPS`), because board ids differ by class (a Cleric's are 71 to 77, a Ranger's 31 to 37). Marchutan, the Season 2 board of 2026-12-16, is a fourth pool with its own crystals (232 to fill, 45 obtainable today, 90 once Dying Dramata's Nest opens). Its Weapon Damage Tolerance (as Damage Tolerance) and HP increase (1% as 250 HP) are guesses; Endurance, Restoration and their Penetrations count as 0. Since 2026-12-22 the planner's section shows `bestBoard` only as a first route: `growSearch` (app.js) then runs the Daevanion Optimizer's search (`daevanion/optimizer.js` `runner`: same rounds, seed, resets allowed, skill points taken as maxed by `skillPoints`) and swaps its board in, so the two pages show the same board at default settings. The Combat Power shown is that board at today's skill levels; the figure with skill points maxed sits beside it.
- **The three switches.** Stigma, Stat boards and Ariel at the top of the target count their `best` gain as done, so the gear has less Combat Power to find. They cost no Kinah (20 Stigma Shards a character sell for 250,000 each, members only).
- **Crafting.** `CRAFT` holds the six Dragon Lord rungs per slot (item level 62 to 102) and `MATS` the material names and Nezekan prices of 2026-12-15 (not refreshed by `fetch_prices.py` yet; the page lets you type over them). `craftRoad` bills a rung's own base craft and, for a Splendent rung, the upgrade on top: the base rungs (True, White, Wise) are each crafted from an Artisan's Splendent piece, not from the rung below, so nothing lower is billed. A Splendent rung reached right after its base craft counts at 75% (the 25% great success). The worn piece is Transferred onto the new one (`moveCost`), so `swap` starts at the worn piece's level and nothing is Enhanced again. `swap` prices a piece at another item level against the worn one, from `BASE` (base stats by item level) and the per-level tables. A crafted piece has five lines to a dropped piece's four, so a swap from dropped to crafted adds one line, priced by `freshLine` (it arrives rolled; Sync only if it pays).
- **Transfer.** Moves a piece's Enhance and Amplify levels and its Soul Binding lines onto another Unique piece of the same slot (Shizu, 2026-12-15): the target keeps its Manastones, and a line is added or removed at random when the counts differ. MetaBot's read of the client: always succeeds, no Kinah, `transferStones` Transfer Stone (Unique) (Bound): 2 onto item level 86 to 102, 1 below. The stone does not trade, so its worth is typed (`st.prices.transfer`, default `TRANSFER_WORTH` 500,000). Assumed: the source piece is used up, a moved line reads at the target's item level, item level 78 takes 2.
- **Gold pieces.** `goldPlan` prices buying an item level 36 Unique piece (the Wisdom and Fantasy sets, `GOLD_PRICE`, or the server's listing in `prices.json` under `gold`), Enhancing it on `ENH_COST[36]` and Transferring it onto the worn piece. `pieceRules` walks every way four lines can land (a piece holds each stat once) and prices "keep buying until the piece holds one, or two, lines at least this good". The bought piece's lines and levels replace the worn piece's, so an option's Combat Power is counted against both; Amplify is bought after the Transfer because a 36 piece cannot Amplify. Weapon, guard and armour only. In `solve`, a slot that can take a gold piece is one group: a gold option, or a mix of the worn piece's own steps and Syncs (the slot's own `cheapest`, kept every 50 Combat Power), so the two never stack. In the target, `goldRoads` (app.js) also lets the bought piece land on any crafted rung (the worn piece's own Transfer is then saved), settle on up to four good lines, and have its leftover lines Synced (`leftoverSync`); a crafted piece's fifth line can stop on any bar, not only the one that pays at your price; and the lines held read at the new piece's item level (`scale` on a craft option). Option lists are thinned to one every 40 Combat Power for speed. The section says Buy when the best gold option leaves more behind at your price than the best worn-piece mix.
- **The 2026-12-17 audit.** Checked against Aion 2 Maps' Build Analyzer on Paroxysmal (290,682), Shizukaziye (183,118) and Perry (298,519): the Stats tab for the weights, the Sync tab for every line of every slot (684 rows), the Enhance tab for levels. What changed: `POOLS` now lists every line (it held only the damage lines, so Accuracy, Damage Tolerance, Weapon Damage Tolerance, Defense and the rest counted 0 both as a line held and as a line landed); `TIER` reads 1 at item level 86 and 0.916 at 70 (it had 0.958 and 0.874, so every 86 piece's lines were 4% short of what the piece really rolls); a reroll no longer lands the stat it replaces; +1 skill lines are priced from the character's skill levels (`skillLineCp`, `skillOutCp` in app.js) instead of 0, as lines held, as lines to reroll and as what a gold piece replaces; a bracelet's Amplify counts its Damage Tolerance and HP increase; a Manastone's Evasion is 0.8 a point, not 0.2 of Attack. Still off by design: weights are the average character's (Attack increase read 17% high for Shizukaziye, Defense increase 12% high for Paroxysmal); Might and Precision ranges scale less with item level than `TIER` says (a point at 102).
- **The Sync tab (Shizu, 2026-12-24).** `renderSyncPieces` draws every slot as a card (`#syncGrid`: lines held as chips, a bar of held against perfect lines, and what the piece lacks from Soul Codex, Philosopher's Stones and Syncs) and the picked one (`st.syncSel`) in full underneath (`#syncDetail`): each line with what it reads, its top, its worth, Keep or Reroll with the bar to settle at, then every line the slot rolls, best first. `pieceView` builds it from `syncAll`. A low roll of a line is a Bind, never a Sync or a new piece.
- **Bind cost.** `bindCost(rate, worth)`: `BIND_STEPS` is ten rising steps; a piece part of the way up is taken to owe the last `ceil((100 - rate) / 10)` of them. **A guess**: how far one Bind moves a piece is not read. A Soul Codex does not trade; `st.prices.codex` (default 0) is its typed worth. Heroic is priced as Unique.
- **Gold pieces and lines held (Shizu, 2026-12-24).** `goldPlan` takes `bind` (ten Binds less what the worn piece owes: the bought piece's lines arrive low) and `heldLines`. A rule is dropped unless the lines it waits for beat the worn piece's best lines one for one, and "any lines" is dropped when the worn piece holds anything above an average roll. So Combat Speed gloves are never swapped for Combat Speed gloves.
- **Sync.** One Sync swaps one line for a random one from the slot's list; one roll in five is a +1 skill line (bracelets roll none). `syncOutcomes` values each line at the top of its range on the sheet. `syncRules` prices "keep syncing until the line is worth at least this" for each bar, and `bestSync` picks the bar that leaves the most behind at your price. No Kinah fee for a Sync is known; the default cost of 1,000,000 is the price of the piece or stone it eats, and you can change it. A piece holds each stat once: a reroll cannot land a stat on the piece's other lines, and when several lines of one piece are rerolled, each later line is priced without the stat the earlier one is after (so two lines never both count Combat Speed).
- **The Sync plan for a line.** `o.rank` picks the line (0 the weakest). `syncAdvice` takes the lines the lookup read on a piece (`LINE_KEYS` maps NC's names to Damage Math's stats; any other name counts as no damage), offers up the stat line worth least, takes the stats on the kept lines off the slot's list, and runs `syncRules` and `bestSync` against that. Its rating is `high` when the best bar costs half your price or less for 1%, `medium` when a bar pays, `low` when the cheapest bar costs up to four times your price, and `none` past that or when nothing beats what you hold. +1 skill lines are never offered up. Both sides count at the top of the range: a piece's Soul Binding Rate looks to be the average of how high each line sits in its range, so 100% is every line at its top.

## Season 2: Heroic gear (2026-12-17)

Season 2 opened on 16 December 2026. What the page now holds, and where each figure comes from:

| What | Value | From |
|---|---|---|
| Item levels | 98 Unique drop (Afflicted Bakarma: weapons, accessories), 110 Heroic drop (Ancient Spirit), 118 and 126 crafted Heroic (Noble and Splendent Noble Dragon Lord; Asmodian: Horned Dragon) | NC's patch notes, 16 December |
| Heroic caps | Enhance to +20, then Amplify 5; five Manastone slots | NC's lookup (`maxEnchantLevel`, `maxExceedEnchantLevel`) on worn pieces |
| Stats per level | `GAINS`: weapon 118 and 126, armour 102 and 110 | NC's lookup, level by level, on a Noble and a Splendent Noble longsword, a Splendent Wise breastplate and Ancient Spirit armour |
| Base stats | the 94 to 102 line carried up (`baseAt`) | NC shows a 110 breastplate at 817 Defense (815 here) and 440 HP (exact); longswords 525, 608, 650 at 102, 118, 126, one straight line |
| Enhance cost | `ENH_COST` 98 is the Asian release's row; 110, 118, 126 are a line through the Asian rows either side (`COST_EST`); a +16 to +20 try costs what +15 does | Aion 2 Maps' Enhancement calculator data (`/guides/tool-enhancement/`, the JSON in the page) |
| +16 to +20 chances | 5, 4, 3, 2, 1%, each fail adds 2% | **assumed**: the same calculator's `uniqueHigh` rows, from the Asian release |
| Heroic Amplify | Unique's Kinah, stone counts and chances, paid in Amplify Stone (Heroic) (`ampH`) | **assumed**; NC confirms only the stone and that 2 Unique transmute into 1 |
| Superior Transfer | Unique onto Heroic for 1 Transfer Stone (Heroic); Amplify 5 becomes +20, Amplify 1 becomes +16 | NC's patch notes |
| Line ranges | `TIER` 98: 1.028, 110 and 118: 1.2, 126: 1.27 | a few worn pieces and their Soul Binding Rate; estimates |
| Line counts | dropped Heroic 5, crafted Heroic 5 (`linesOf`) | NC's lookup (`subStatCount`) |

**One level number.** A piece's level runs 1 to 15 + cap on Unique and 1 to 20 + cap on Heroic (`enhMax(ilvl)`). The same number carries across a Superior Transfer or a Transfer craft, so `swap(pc, toIlvl, prices, pc.enh + pc.amp)` is right for both grades: a Unique Amplify 5 piece (20) arrives as Heroic +20. It leaves its Amplify Damage Boost behind until the Heroic piece Amplifies, which is why a like-for-like move can lose Combat Power at first.

**Continuing from a crafted piece.** When the worn piece is crafted (`craftRoad` gets `from >= 0`), the road is `keep`: every craft above it is a Transfer craft of that piece, so levels and lines ride up, `via` is null, no Transfer Stone is billed and no line is Synced (Shizu, 2026-12-19). A gold piece on such a slot lands on the worn piece first and the craft then carries it up. Shizu confirmed (2026-12-19) that a Transfer craft is one step of regular crafting and still eats the Artisan's Splendent piece: an 86 piece goes to 102 on the Wise recipe alone, so a Splendent piece reaching a higher Splendent rung is one step (`step.one`). A base piece held (78) still pays the Splendent step, and the Heroic rungs stay two crafts; neither is confirmed. Heroic recipes: `HERO_REAL` is MetaBot's list (weapons, breastplate, pauldrons); the other slots are scaled from their Wise recipes (`heroFull`) and flagged as guesses.

**The Heroic rungs.** `RUNG_ILVL` is the ladder (rungs 6 and 7 are 118 and 126); `ILVLS` is every item level the page charts. NC's notes say Noble is a Transfer craft made from the Wise piece plus Wrathful Curse and Rampaging Fearsome Mind, and Splendent Noble also takes an Artisan's Splendent piece. `craftRoad` to rung 6 or 7 bills the Wise rung first when the slot holds less (`via: 4`, one Transfer onto it), then each Heroic craft; no Transfer Stone after that. The Noble craft has the 25% great success that skips the Splendent Noble craft (Shizu, 2026-12-19). Both rungs are full recipes with an Artisan's Splendent piece. `HERO_REAL` holds MetaBot's amounts (weapons, breastplate, pauldrons, read 2026-12-19); **the other slots are guesses** from `heroFull`. Each crafting card has fields to type Curse, Mind and part over (`st.heroQty[pool][rung] = [curse, mind, part]`), and a typed row stops being flagged `guess`.

**Seen, not modelled.** A Noble longsword read at +20 held a 102 piece's top lines at a 13.6% Soul Binding Rate: a Transfer craft keeps a line's value, not its place in the range. The page still counts moved lines at the top of the new range (Shizu, 2026-12-15), so the gain needs the piece bound back up. The fifth Manastone slot and a dropped Heroic piece's fifth line are not counted in the drops table.

**Prices.** `fetch_prices.py` now also bakes `ampH` (Amplify Stone (Heroic)) and `mats` (Wrathful materials, the refining stone, Balaur parts; three listings or more) per server. The page uses a typed price, then the server's, then `MATS`. A Heroic Amplify Stone is never priced above two Unique ones. Transfer Stone (Heroic) does not trade; `TRANSFER_HEROIC_WORTH` (3M) is a placeholder.

MetaBot answered 403 from the cloud environment on 2026-12-17, so nothing here is from it.

## The lookup (`/functions/api/aion2-lookup.js`)

NC's lookup sends no CORS headers, so the page cannot ask it directly. A Pages Function asks for it: `GET /api/aion2-lookup?server=1102&name=Limerent` returns the character and each worn piece's slot, name, grade, item level, Enhance and Amplify level and caps, plus `skills` (Stigma is NC's category `Dp`) and `boards` (the six Daevanion boards node by node: row, column, grade, type, open, effects). It keeps no keys and stores nothing; answers are cached for 10 minutes. It sends no CORS headers, so only pages on this site can read it.

Pages builds `functions/` and deploys it with the site, so a push to `main` is the deploy; there is no `wrangler deploy` step. A plain file server has no Functions: to try the lookup locally, serve the site with `npx wrangler pages dev . --port 8788` from the repo root.

The lookup reads gear only. Damage per stat comes from a sheet picked for you: the one you saved in Damage Math if there is one, else the built-in sheet for the character's class.

**Saved characters.** A lookup saves the character in this browser (`localStorage`, up to 20), and every later change is written to that save. The list at the top of the rail switches between them; Save keeps a hand-set character under the typed name, Delete removes the one shown. Nothing leaves the browser.

## Prices (`prices.json`)

```bash
python3 aion2-planner/fetch_prices.py
```

One small request per server to aion2.exchange, a quarter of a second apart. A run that reads fewer than half the servers keeps the old file and exits 1. For a server the file lacks, the page uses 113,000 Kinah (Nezekan on the day this was written).

- **Below item level 86.** The "Gear below item level 86" section runs `swap` to 86 at the worn piece's own level (a Transfer carries it) for every piece under it, including pieces the cards do not chart (the lookup keeps their real item level and Enhance in `gear[slot].real`). `baseAt` and `heldAt` work at any item level: below 62 they carry the read tables down a straight line, and a bracelet follows the earrings (`est`). These swaps are not in the target solver yet, because the 86 piece has no price.

## Runes, Amulet and Belt

Slots 23/24, 22 and 17 in NC's lookup. `extraTrack` (kpd.js) gives every Enhance step still open with its Combat Power and chance; `XTAB` holds the per-level stats read from NC for the Clash Rune, Revelation Amulet and Noble Belt, and any other item runs a straight line to its top level (the lookup function reads it as `top`). Chances are Aion 2 Maps' read of the client: Rune +1 100%, then 80, 66, 50, 33, 25, 20, 15, 12, 10% with no pity, and a fail destroys the Rune; Belt and Amulet steps are 100%. No Kinah cost, so these are not in the target solver. The page keeps them in `st.extra` and in each saved character.

The ratios inside `M` (kpd.js, `tune`): Double Chance equals Combat Speed; Damage Boost 0.645, PvE Damage Boost 0.66, Boss Damage Boost 0.31, Weapon Damage Boost 0.6, Critical Damage Boost and Front or Back Damage Boost 0.3, Multi-hit 0.26 and Perfect 0.2 of it, read on 30 characters. Before 2026-12-15 Multi-hit and Perfect were guessed equal to Damage Boost, which was 2.5 to 3 times too high.

## Manastones and Soulstones

The lookup passes each piece's stones and slot count. `stoneSetCp` values the set held; `stoneDist` is every set one engraving can leave; `stoneRules` prices "engrave until the set is worth at least this" for a spread of bars. An engraving rerolls every slot and replaces the set, 500 Kinah a slot plus the stone. The page (`stoneAll`) picks the best bar and stone grade at your price and hands every bar to the target solver as one group per piece (`kind: 'stone'`). Superior odds are Aion 2 Maps' read of the client. Intermediate is a weaker stone with its own values (Attack 2/4/8, Critical Hit, Accuracy and Evasion 6/9/13, no damage lines), read off the stones public characters wear; its tier odds are taken as Superior's 50/35/15, which fits the Build Analyzer's figures on one 114k Ranger, as do the `other` lump and Evasion, so treat those as guesses. `STONE_MAX_TRIES` (500) drops any bar that needs more engravings than that on average, which is where Superior takes over from Intermediate. `STONE_PRICE` is Nezekan on 2026-12-15, typed over on the page (`st.stonePrice`); not refreshed by `fetch_prices.py`. Abyssal and Lesser stones are not modelled.

With the scale on damage the Manastone table (`c.stoneView`) values every line with the damage model instead (`stoneAll(lam, 'dmg', c)` passes `val` to `stoneRules`, in points of 0.001%): only Attack, Critical Hit and the Damage Boost lines count. The target solver keeps using the Combat Power plan (`c.stones`).

The Manastones tab (`renderStones`) shows three things: summary tiles, a grid of what every line adds on each stone grade (one colour scale, `sv-want` / `sv-ok` / `sv-dead`, judged against the best ordinary Superior line), and a card per piece with the held stones, a bar from the set today to the mark to keep a roll at, and the likeliest set that clears it (`stoneExample`). Older text below describes the model.

The table marks each held stone (`stoneMark`: strong is a line only 15 in 100 Superior rolls match, weak is below the average line) and calls each piece Roll or Settle, with the average engravings and the count nine players in ten finish by (`triesBy`). `fetch_prices.py` now bakes the four stones' lowest listings per server into `prices.json` (`stones`), and the page uses them before the built-in Nezekan figures.

`tune` now sets Critical Hit at `7 + 0.005 x cp / 1000` a point (7.56, 7.5 and 8.4 read at 114k, 180k and 276k): it does not follow Attack.

## Pets and the Pantheon (read off the stat totals, 2026-12-22)

NC's lookup lists neither, but `info.stat.statList` gives each character's total of the primary attributes and the ten Pantheon stats; the lookup returns it as `stats`. `hiddenStats(d)` in `kpd.js` takes away what gear, stones, board nodes, Arcana and worn titles show. Read on 15 characters of two accounts:

- What is left of Might, Dexterity, Constitution and Precision is the same on every character of an account and never above the family's pet count (one account read exactly 48 Precision; 48 Natura pets exist). A level-3 pet gives 1 point (Cogni Might, Fera Dexterity, Varian Constitution, Natura Precision: Aion 2 Maps, pets guide), so the rest is the count of level-3 pets (`PETS`, `petCount`, `petCp`). Pets below level 3 are not counted; what they give is not read. Natura's "Stamina 900" is left out (two accounts four Natura pets apart show no such gap).
- What is left of the ten Pantheon stats is the Pantheon screen: colossus, statues, artworks (`PANTHEON`).

The planner shows both under Other CP (`renderPets`, `renderPantheon`; the points are kept in `st.coll.hid`). The compare page has a Pets row and a Pantheon row, counted only when both lookups carry `stats`; its `rest` is then closet, owned wings, pets below level 3 and the model's own error.

## Soul Fuse, Arcana, Wings, Titles (Combat Power only)

None has a Kinah price, so none is in the target solver. The lookup function now also returns `arcana` (slots 41 to 45, one call a card), `titles` (the three worn and NC's owned counts), `wing` (the pair worn) and an `added` flag on each stat line (the Fuse line). One lookup is about 38 subrequests.

- **Soul Fuse** (`renderFuse`): pieces of item level 54+ with no `added` line, their Soul Binding Rate, and what a line from the slot's Sync list is worth on average and at best. That the Fuse line rolls from the Sync list is a guess.
- **Arcana** (`renderArcana`): card level and cap, Pantheon points priced with `CPL`, set count, and each skill line priced with `skillCp` at the skill's level today. A card level is one Pantheon point (read on two cards).
- **Wings and Titles** (`renderWings`, `renderTitles`): tick lists priced with `effectCp`. `collect.js` (`A2C`) holds the 26 pairs and 307 titles; the title list is one Elyos character's from the Build Analyzer. Ticks live in `st.coll` (`wings`: names owned, `lack`: title ids not earned) and in each saved character. Titles start ticked because NC gives counts, not names.

## Guesses to settle

- Stigma levels under 9 and the level 5 perk's 500 (no character read had a Stigma that low). Whether Stigmas past the five highest count.
- Combat Power for Damage Tolerance, PvE Damage Tolerance (both taken as Boss Damage Tolerance's 94 for 1%) on board nodes.
- Board weights come from one Cleric; `tune` puts Attack at 23.3 on that Cleric where the Build Analyzer shows 20.4, so board figures run about 14% over the Analyzer's for it.

- Transfer: whether a moved line reads at the target's item level, whether the source piece is used up, the stone count onto item level 78, and what a Transfer Stone is worth. What Normal and Superior Transfer differ in.
- A bought piece is taken to roll four lines the way a Sync rolls one (one in five a skill line).
- Crafts never fail (the client has success tables by proficiency that are not read).
- A weapon's base Attack is a longsword's. Dropped and crafted pieces at one item level hold the same base stats where both were read (86).
- Precision on a Sync line is set at 25 Combat Power a point on a 276,000 character (a guess, about a quarter of Might). It was first set equal to Might, which put a Precision 33 line above Damage Boost 6.8%.
- Restoration Penetration (a Marchutan node) is not read and counts as 0.

## Not charted

- Bind as a step in the target plan. Its Combat Power (`bindGain`) and an estimated cost (`bindCost`) are on the Sync tab; how many Binds a piece part of the way up needs is not read.
- Manastones (Damage Math prices them), the belt, the amulet and runes.
- Gear below Unique or below item level 62. The cards say so and let you chart a piece there anyway.

## The 2026-12-21 audit: nothing that gives Combat Power counts as 0

A reader asked whether Accuracy, Move Speed and the Soul Binding Rate were ignored (the page said so). Everything was read again in Aion 2 Maps' Build Analyzer on one 297,220 Ranger: every slot's Sync tab, four Daevanion boards and 25 titles.

- **Sync lines.** The full lists from the 2026-12-17 audit were never merged; they are in now. Seven lines read +0 there and are 0 here: Willpower, Intelligence, Flight Power, Incoming Heal, Status Effect Chance, Status Effect Resist, Multi-hit Resist. `test.js` fails if any other line in `POOLS` has no weight.
- **Boards, titles, wings** (`BOARD_W`, `effectCp`). Newly priced: Endurance (a +1% node reads 45), Restoration (24), Endurance Penetration (15), Stamina (1 a point), Block Penetration (4), HP Potion Recovery increase (16.7 for 1%), HP Potion Recovery (about 1), Front and Back Defense, and the spellings gear uses for stats the boards name differently. HP increase is ten Constitution (read 32 for 1%), not 250 HP; Weapon Damage Tolerance is read (187), no longer a guess; the Damage Tolerance cap moved from 175 to 190. Read as +0 and left out on purpose: every PvP stat, Status Effect, Power Shard Damage Bonus, Flight Speed, Combat and Out-of-Combat Natural HP Regen, Out-of-Combat MP and Stamina Regen.
- **Compare.** A stat name its own list lacks now falls back to `LINE_KEYS` and `BOARD_W`, so the Belt's HP Potion Recovery increase and Restoration count.
- **Soul Binding Rate.** The analyzer's wording: a new line comes in lower and Soul Binding raises it to the top of its range. NC's rate is the average place of a piece's stat lines in their ranges (checked on five pieces, within 2 points). `bindGain(pool, ilvl, lines, rate)` gives what each line gains; the Soul Fuse table shows it per piece.
- **Seen, not changed** (one character is not a refit): at 297,000 Defense reads 1.02 a point against 1.19 here, Defense increase 139 against 159, Precision 13.8 against 12.1, Might 95 against 88.

## Tests (`test.js`)

- Tries, average and most, against MetaBot's table for +11 to +15 and Amplify 1 to 5
- The +0 to +15 total at item level 86 (12,628,926 Kinah, 160,752 stones) and Amplify 1 to 5 (26.2M Kinah, 196 stones)
- Stat tables against NC's lookup, and that worked-out tables are marked
- One piece's books: costs and gains add up, and the whole road equals one jump in the damage model
- Stretches rise in price and cover every step once; a higher price never buys less
- Sync chances sum to 1 for every slot; a pickier bar takes more Syncs and lands a better line
- The Sync plan: it offers up the weakest stat line, drops kept stats from the list, and rates dead lines above good ones
- Combat Power weights against the Build Analyzer's figures at 43k, 181k and 276k; Sync on the Combat Power scale
- The target solver: reached, books add up, never dearer than buying the ladder cheapest-first, one option per group
- Swaps and the crafted ladder: a like-for-like swap changes nothing, one bill by hand, the 25% great success, no rung below the base craft billed
- Transfer and gold pieces: stone counts, the item level 36 bill against MetaBot's total, the odds a bought guard holds Combat Speed, one gold option's bill by hand
- Skill levels and Stigma against the Build Analyzer's steps; the Stigma knapsack; a five-node board (costs, the best single buy, a respend that moves one crystal, a skill node's worth)
- `prices.json` holds most servers at sane prices

## Daevanion Optimizer (`daevanion/`, 2026-12-21)

A page of its own at `/aion2-planner/daevanion/`: type a character and a crystal count, and it draws the nodes that add the most Combat Power on Marchutan, the four stat boards (one pool) or Ariel. It reads the same lookup and uses `boardModel` and the weights here (`tune` at the character's Combat Power), so a node is worth the same on both pages.

- `optimizer.js` (`A2DV`) is the search. `grow` is the planner's greedy rule (the road with the most Combat Power a crystal). A board is a tree hanging off the start, and inside one spanning tree the best board for B crystals is exact (`treeBest`, a knapsack over the tree). The boards are nearly trees (Marchutan: 152 nodes, 178 links), so `search(K, M, budget, o)` walks from spanning tree to spanning tree by swapping one link (`swapLink`), and now and then tears a piece of the board out and grows it back with noise, or starts from a fresh random tree. It keeps a result that is no worse, or slightly worse early in each 400-round cycle. Skill nodes are priced flat inside a tree and at their true price when a board is scored. Seeded, so one board and budget always give one answer. `step(n)` runs n rounds; the page runs it in 30 ms slices and redraws when the best board improves.
- Checked on one Ranger (202,863) on 2026-12-21. Against an exact solver (a flow ILP in HiGHS, run offline, stat-only boards): Marchutan at 45 crystals is the proven best, +1,865.8, on every seed (the planner's `bestBoard` gives +1,787); Ariel at 180 is +2,637 to +2,647 against a proven +2,654.8 (`bestBoard` +2,542). The solver did not finish Marchutan at 90 or 135 in four minutes; the search's +3,653.5 and +5,359.6 are at or above what it had. The stat boards at 416: +1,166 to +1,179 (`bestBoard` +852). The planner's own section still uses `bestBoard`.
- Options: `keep` (no reset: open nodes stay open and the budget is never under what is spent), `must` and `ban` (the page's pins: click a node for always open, again for never open). A banned node that is open is closed with whatever hung off it. A `must` node counts as 10,000,000 Combat Power inside the search and is reported in `missed` when the crystals cannot reach it.
- `order(K, M, plan)` is the order to open the plan's nodes in, best Combat Power a crystal first ("Number the order").
- "Weights" (2026-12-21) is where a node is priced your way, kept in this browser for every character. Each skill on the board has a weight in percent (`st.skw`, by skill name; "Useless" sets 0), which the page hands the search as `M.skillW` and which scales every level the pool adds to that skill. Each kind of stat node has its Combat Power to type over (`st.vals`, by the node's text; "Useless" sets 0): that is also the way to try another value for Marchutan's guesses (HP increase, and Endurance, Restoration and their Penetrations at 0). With any weight changed the headline reads "your weights" and shows the planner's own Combat Power for the same route beside it (`M.real`); a useless skill's open nodes are closed when reset is allowed, so the two can differ a lot.
- Skill icons come from NCSOFT's asset host (`assets.playnccdn.com/static-aion2-gamedata/resources/`). NC's skill list carries each skill's icon address; the lookup returns `icons` (skill name to file name) and the page builds the address. A picture that fails to load is removed and the skill's initials show instead. Stat nodes have only a generic grade sprite on NC's side, so they keep their short text.
- Caps (2026-12-22): Accuracy and Critical Hit nodes (any flat stat whose name matches `CAPPED` in page.js) can be capped. NC's lookup gives no stat totals, so the user types "You have" (the character sheet) and "Cap" (`st.caps`, per character and stat). The board's nodes of that stat then count only up to the cap. The page hands the search `M.groups` ({ name, idx, steps }): a group is priced like a skill, by how many of its nodes are open, and a grouped node's `stat` is only what the cap leaves out. A node carrying two capped stats sits in the first group; its other stat counts in full, or 0 when already past its cap. Board points are taken at face value (the Precision percent on top is ignored).
- Looking at it (2026-12-22): on the stat boards, "All 4" or one board at a time (`st.one`; the search always covers the shared pool). "Show" (`st.view`): Plan, To open (no red), Changes only (the rest faded), New board (the end state), Board now.
- Polish (2026-12-22): `S.polish(ms)` closes each open node in turn (with what then hangs loose), regrows greedily and keeps any better board, until a whole pass finds nothing. `step` runs it at the end of each 400-round cycle and the page runs it once more after the rounds. Before it, a plan could keep a worthless node that joined nothing (a Critical Hit Resist marked useless, on a Sorcerer's Nezekan board): on that character it took the worthless nodes that could be dropped from 3 to 0 and added about 120 Combat Power at 416 crystals. Seeds still differ by about 0.3% on the four stat boards, so it is not the proven best there.
- Cap defaults: Critical Hit 1,750 (a boss with 1,250 Critical Hit Resist, 50% crit rate the most; Shizu's numbers), Accuracy Bonus and PvE Accuracy 1,250 (a reading of the same message, not confirmed). A cap is only on once "You have" is typed.
- Priorities and Calculate (2026-12-22, Shizu's ask): each skill and each kind of stat node has Zero, Low, Mid, High (0, 50, 100, 150 percent of the planner's Combat Power; `st.skw` by skill, `st.sw` by node text). "Custom weights" (`st.custom`) adds a percent box and the box to type over a stat node's Combat Power (`st.vals`). Nothing is searched while settings change: `changed()` marks the plan old (faded, `view.stale`) and redraws the tables from `view.next`; the Calculate button runs `start()`. Reading a character or switching pool still calculates once. Every Combat Power number on the page is the real one (`M.real`: every priority at Mid, no cap); with priorities or caps set, an "Adjusted score" tile shows what the search climbed.
- Skill settings (2026-12-22, Shizu's ask). "Maxed skill points" (`st.maxpts`, on by default): skill points take a skill to level 10 (read on two characters: level less board nodes less gear and Arcana lines is 10 on most skills, lower on the ones left unspent). A skill short of that is priced as if the points were spent (`M.lv0` raised by `M.short`; `M.lv00` keeps today's levels for the real Combat Power). "Smooth level jumps" (`st.smooth`, off by default): `stepOf` shares an Active's extra at 12, 16 and 20 across the four levels before each; the search gets it through `KX`, the planner's model with that `skillStep`. The tracker is the skills table's "From boards" and "Plan adds" columns and the line above it (`track()`), redrawn as the search improves.
- Lock nodes (2026-12-31, Shizu's ask: "set defiance to exactly 2 always"). Each skill row has Any, 0, 1, ... up to its nodes in the pool (`st.locks`, per character and pool). The page hands the search `count` ({ skill: n }) and the plan opens exactly that many of the skill's nodes. Inside the search (`P.locks`, `assign`) the nodes that fill a count are `must` and the skill's other nodes are `ban`, so a board never holds more; which nodes are counted is searched too (`reassign`, one round in eight, and `shift` gives another choice every other cycle to itself). With no lock the search does exactly what it did. A pinned node of a locked skill is counted first. With Allow reset off, open nodes stay, so a count under what is open cannot be kept; a count the crystals do not reach is short. Both are in `result().locks` ({ skill, want, got, held }) and the page says so above the skills table. On one Ranger's stat boards (416 crystals, Defiance, three seeds) a lock lands within about 2% of the best board found by pinning every choice of nodes by hand, the same spread the search has between seeds there.
- State is `localStorage` key `aion2-daevanion-v1` and the address (`?server=&name=&board=marchutan|stat|ariel`, and `&crystals=` once).
- `test.js` runs the search on small boards with known answers (`npm run check:aion2-planner` runs both test files).

## Speed (2026-12-24)

The sums (`ctx`) took about 300 ms and ran on every click. Now:

- `sums()` in `app.js` keeps the last `ctx` and runs it again only when something it reads has changed. The fields in `VIEW_ONLY` (the target, the open row, the picked Sync piece, the tab) are read only when drawing, so they are left out of the key. **A new field that only changes what is drawn belongs in `VIEW_ONLY`; one the sums read must not be there.**
- `render()` draws the Target and the open tab; the other tabs are marked stale and drawn when opened (`DRAW`, `draw`). A new section's drawing function goes in `DRAW` under its tab.
- Typed fields draw 140 ms after the last key (`renderSoon`), or at once on blur. The price slider draws once a frame.
- The first drawing waits for `prices.json` (up to 800 ms) so the sums run once on load.
- `kpd.js` keeps three answers by the figures they depend on: the tables of `cheapest`, the bars of `pieceRules` and the spread of `stoneDist` on the Combat Power scale. They return what they returned before, to the digit.
- The Daevanion search runs in 12 ms slices. When it lands it refreshes `C.extras` itself, because the kept sums are not run again.

Checked by reading every tab's text on the old and new code through the same clicks (target, prices, slider, damage, a Sync piece, an opened step): no difference.
