# Aion 2 KPD Chart

https://www.loseii.com/aion2-kpd/

Kinah per 1% damage, for PvE on the Global client. Every Enhance level, Amplify level and Sync is priced on one scale for one character. You set the Kinah you would pay for 1% damage; the page says where each piece should stop, what the next step costs and what the whole road costs. It can rank by Combat Power too.

## Files

No build. Each file loads with a `?v=` pin:

- `index.html`: the markup and the static text (how it works, what is read and what is assumed, sources)
- `style.css`: only what Damage Math's stylesheet lacks (tiles, piece cards, tabs, the ladder, the curve)
- `kpd.js`: the game's numbers and the model (`A2K`). Pure functions, no DOM. Also runs under node.
- `app.js`: everything on screen and the saved state (`localStorage` key `aion2-kpd-v1`)
- `prices.json`: the lowest Amplify Stone (Unique) listing on each server, baked by `fetch_prices.py`
- `fetch_prices.py`: writes `prices.json` from aion2.exchange; `refresh-data.yml` runs it every 6 hours
- `/functions/api/aion2-lookup.js` (repo root): the Pages Function that reads a character's gear from NC's lookup for the page
- `test.js`: `node test.js`; also `npm run check:aion2-kpd` at the repo root and a step in `checks.yml`

The page also loads three files from `/aion2-damage-math/`: `style.css` (the look), `model.js` (the damage model, `A2`) and `presets.js` (the built-in sheets, `A2P`). **When one of those changes, bump its pin in this folder's `index.html` too.** `tools/check-cross-pins.mjs` fails until you do.

**Bump a file's `?v=` pin in `index.html` whenever that file changes.** The zone caches `.css` and `.js` for hours.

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
| Sync line lists | `POOLS`: weights and ranges at item level 94 | Aion2Data's read of the client; ranges as in Damage Math |

NC's lookup returns a worn piece at any level you ask for, so the stat tables are exact where a character wearing that item level was read: weapon and guard at 70, 86 and 102; necklace, earrings and rings at 86 and 102; bracelet and armour at 86. Other item levels are a straight line through the nearest two and carry `est: true`, which the page shows as "an estimate".

Amplify adds 1% Damage Boost a level on a weapon or guard and 0.5% on a necklace, earring or ring. On a bracelet and on armour it adds HP and Damage Tolerance, which do no damage.

## The model

- **Tries.** `tries(p, add)` gives the average number of tries and the most it can take when each fail adds `add` to the chance. A step's cost is average tries times one try. "With bad luck" is the most tries times one try.
- **One try** is the Kinah fee plus stones at your price. Enhance Stones cannot be traded, so their price is what you say they are worth (default 30 Kinah). Amplify Stones use the server's lowest listing unless you type a price.
- **Damage.** `track` hands each level's added Attack and Damage Boost to Damage Math's `A2.gain` on the chosen sheet. Gains are counted from the piece as it stands today, as a share of today's damage, so the steps on one piece add up to the whole road.
- **Stretches.** A step that costs more per 1% than the step after it is only worth taking on the way to that later step, so `stretches` prices the two as one. What comes out has rising prices, and one cut-off price then picks a stopping level. On an item level 86 weapon, +13, +14 and +15 join Amplify 1 and 2: nobody should stop between +12 and Amplify 2.
- **The plan.** `plan(tracks, price, metric)` takes every stretch at or below your price on each piece. A step on one piece is priced as if the others stay where they are; the error is small because the gains are small.
- **Combat Power.** The game gives no formula. `CPW` holds weights fitted to what Aion 2 Maps showed for one Cleric: 20 a point of Attack, 180 for 1% Damage Boost, 0.75 a point of Defense, 0.1 a point of HP, 88 for an armour Amplify level. A rough guide.
- **Sync.** One Sync swaps one line for a random one from the slot's list; one roll in five is a +1 skill line (bracelets roll none). `syncOutcomes` values each line at the top of its range on the sheet. `syncRules` prices "keep syncing until the line is worth at least this" for each bar, and `bestSync` picks the bar that leaves the most behind at your price. No Kinah fee for a Sync is known; the default cost of 1,000,000 is the price of the piece or stone it eats, and you can change it.
- **The Sync plan on a card.** `syncAdvice` takes the lines the lookup read on a piece (`LINE_KEYS` maps NC's names to Damage Math's stats; any other name counts as no damage), offers up the stat line worth least, takes the stats on the kept lines off the slot's list, and runs `syncRules` and `bestSync` against that. Its rating is `high` when the best bar costs half your price or less for 1%, `medium` when a bar pays, `low` when the cheapest bar costs up to four times your price, and `none` past that or when nothing beats what you hold. +1 skill lines are never offered up. Both sides count at the top of the range: a piece's Soul Binding Rate looks to be the average of how high each line sits in its range, so 100% is every line at its top.

## The lookup (`/functions/api/aion2-lookup.js`)

NC's lookup sends no CORS headers, so the page cannot ask it directly. A Pages Function asks for it: `GET /api/aion2-lookup?server=1102&name=Limerent` returns the character and each worn piece's slot, name, grade, item level, Enhance and Amplify level and caps. It keeps no keys and stores nothing; answers are cached for 10 minutes. It sends no CORS headers, so only pages on this site can read it.

Pages builds `functions/` and deploys it with the site, so a push to `main` is the deploy; there is no `wrangler deploy` step. A plain file server has no Functions: to try the lookup locally, serve the site with `npx wrangler pages dev . --port 8788` from the repo root.

The lookup reads gear only. Damage per stat still comes from the chosen Damage Math sheet.

## Prices (`prices.json`)

```bash
python3 aion2-kpd/fetch_prices.py
```

One small request per server to aion2.exchange, a quarter of a second apart. A run that reads fewer than half the servers keeps the old file and exits 1. For a server the file lacks, the page uses 113,000 Kinah (Nezekan on the day this was written).

## Not charted

- Raising a piece's Soul Binding Rate to 100% (ten Binds: 2.13M Kinah and 408 Soul Codex). How the rate maps to a line's value is not published.
- Manastones (Damage Math prices them), the belt, the amulet and runes.
- Gear below Unique or below item level 62. The cards say so and let you chart a piece there anyway.

## Tests (`test.js`)

- Tries, average and most, against MetaBot's table for +11 to +15 and Amplify 1 to 5
- The +0 to +15 total at item level 86 (12,628,926 Kinah, 160,752 stones) and Amplify 1 to 5 (26.2M Kinah, 196 stones)
- Stat tables against NC's lookup, and that worked-out tables are marked
- One piece's books: costs and gains add up, and the whole road equals one jump in the damage model
- Stretches rise in price and cover every step once; a higher price never buys less
- Sync chances sum to 1 for every slot; a pickier bar takes more Syncs and lands a better line
- The Sync plan: it offers up the weakest stat line, drops kept stats from the list, and rates dead lines above good ones
- `prices.json` holds most servers at sane prices
