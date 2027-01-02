# Aion 2 Activity Values

https://www.loseii.com/aion2-activities/

Pick a Combat Power and see what every Season 2 activity (Global) pays in Kina a minute, which are worth doing, and what 80 Odyle Energy is worth.

## Files

No build. Bump a file's `?v=` pin in `index.html` whenever it changes.

- `index.html`: the page. It loads Damage Math's `style.css` from its folder.
- `style.css`: what that stylesheet does not have
- `model.js`: prices, clear times, reward pools and `evaluate()`. No DOM; also runs under node.
- `app.js`: the screen and saved state (`localStorage` key `aion2-activities-v1`)
- `test.js`: `node test.js`, also `npm run check:aion2-activities`

Live prices come from `/aion2-planner/prices.json`, baked every 6 hours by `aion2-planner/fetch_prices.py`. Its `act` block holds the logs, Odyle, refining stones and Balaur's Essence for this page. An item with fewer than 3 listings is left out, and the page falls back to `PRICES` in `model.js`.

## The method

1. **Gathering to the cap sets the price of a minute**: 1,000 Yggdrasil gathers in 4 hours, sold at market less the fee.
2. Everything else is its average reward over its minutes, compared with that.
3. **80 Odyle Energy** is worth what the best run with no weekly limit pays past its minutes. Runs with a limit (Ludra, Transcendence 1 to 10) do not set it. A run that pays under 90% of it is marked "Spare energy only".

Verdicts: 110% of the baseline or more is worth it, 90 to 110% is the same, less is not.

## Where the numbers are from

| Number | Source |
|---|---|
| Activity minutes, weekly Transcendence rewards (4 syncs at 3, 6 and 10 runs, 10 energy at 6), sync 300K, gold 1.5M, accessories 3M, artwork prices, scrap 4K, 1/20 in the highest damage force, 1M bound Kina and 1.5 golds at the Kina cap | Shizu |
| Kina for 40 energy: 570K Conquest, 720K Hard, 600K Stage 1, 720K Stage 3 | the December gear plan |
| Drop rates and Combat Power gates | MetaBot, Dec 30, 2026 client |
| Gathering rates (71K gathers), clear times by lowest Combat Power | kisk, read 2027-01-02 |

## Assumed, not read

- Loot rolls twice for 80 energy (`lootRolls`), confirmed by a player in Season 2. Season 1 notes said the second claim doubled only the Kina.
- Ludra takes 80 energy for its two claims.
- Stage 2 pays 660K, the midpoint of Stages 1 and 3.
- Scraps: Kashapa train 150 is Shizu's estimate. The chests list 16 each for its five bosses, so the other trains' listed 64 is scaled by the same 150/80 to 120. Trains: Gartua and Lagta; Kashapa, Dartan, Setram, Ansas and Kasia; Demiros, K'nash, Aullamu and Lawa (by which bosses die together on kisk).
- 1.25M for a bound Ego, Mind or Will, about half the market price (`boundMat`; the page can leave them out).
- Hidden Cube wings 1%, skins 1% and emotes 0.1% with a key are NCSOFT's disclosure for Korea (`probability.plaync.com/api/aion2/categories/69032b1757c8986afe4406ab/contents?version=20261229200501`), the same in all ten cube types. Global is assumed to match, with an even split between its two wings. Korea's other cube rewards differ from Global's, and its dungeon claim cubes (same site, 오드 에너지 큐브) hold no Curse and only bound Wrathful materials, so none of those are used. The 1,000 Soul Crystals are taken as certain, as in Korea; MetaBot calls them a roll. Power Shards and Lucky Auras are left out. Energy, Silentium (shops pay 5,000) and the Odyle bundle's table are from the client.
- Currencies with no market are priced by their shops: Centuryroot by Radiant Odyle (250, 3 a week) then Stigma Shards (300); Abyss Points by Stigma Shards at 25,000; Oath Coins by a Hidden Cube key (3,000); Soul Codex by Phantasmal Fragments (400 for 5); Soul Crystals by Radiant Odyle (3,000 crystals and 1 Radiant Odyle both cost 1,000 Wanderer's Coins). Festival Coins are not priced: the first 10 Shugo clears a week share what the coin shop sells until 2027-01-06 (`eventOn`).
- Weekly goals (MetaBot's Season 2 achievement pages) are spread over the clears they take: Shugo 9 clears, Nightmare 10, 5 field bosses, Transcendence 3, 6 and 10. All five Kashapa train bosses are assumed to count as Unique.
- Kina cap: on MetaBot's shared table for level 48 to 51 mobs a gold drops 1 kill in 2,026, so stones, Epics and Spiritstones are set by their rate over the gold rate (`PER_GOLD`).
- Silentium and Soul Codex in dungeon cubes are two thirds of Korea's table, the ratio of Global's Enhance Stones to Korea's. Transcendence's Enhance Stones are set the same way.
