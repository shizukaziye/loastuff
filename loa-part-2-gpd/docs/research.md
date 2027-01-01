# Part 2: gold per 1% for every system, and what a character costs

Research note, 2026-12-28. Korea has had Part 2 since 2026-12-23; Global gets
it on 2027-01-20. This prices every Part 2 growth system on the chart's scale
(gold per 1% damage), says where each one stops at a given gold-per-1% bracket,
and adds the stops up into what a whole character costs. The page beside it
(`/loa-part-2-gpd/`) is the same model, live at any prices; this note keeps the
research, the sources and the full tables for every price set. The numbers come
from `model.js`, the game tables from `data/game.json`, the prices from
`data/prices.json`. Paths are this folder's unless they start with another.

    node tools/report.js                        # Korea's prices, as markdown
    node tools/report.js --prices na-projection
    node tools/report.js --all --write-doc      # rewrite the tables below
    node test.js                                # the model against published figures

## The short version

What a damage dealer costs from nothing, by the bracket the character is built
to. A bracket of 1M means: take every upgrade that costs less than 1,000,000
gold per 1% damage and nothing dearer.

<!-- part2-gpd:summary -->
| Gold from nothing, whole character | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Korea, traded average of 2026-12-27 (four days after the patch) | 2.63M | 6.05M | 13.8M | 41.5M | 86.3M | 135.5M | 206.6M | 335.3M | 313.8M |
| Korea, traded average of 2026-12-31 (eight days after the patch) | 2.98M | 7.43M | 15.9M | 44.1M | 89.3M | 147.5M | 168.1M | 253.8M | 250.3M |
| Korea, lowest listings on the morning of 2026-12-28 | 3.16M | 6.46M | 16.8M | 38.2M | 88.6M | 131.1M | 191.4M | 317.3M | 306.7M |
| Korea, first day (2026-12-23) | 2.42M | 6.28M | 13.0M | 37.7M | 91.4M | 152.3M | 267.0M | 407.8M | 404.3M |
| NA East projection: today's NA market (2026-12-27) carried through the official conversion ratios | 2.49M | 5.99M | 16.7M | 32.2M | 93.2M | 164.5M | 228.7M | 374.3M | 486.2M |
| Damage over the bare character, D% (first row's prices) | 72 | 96 | 118 | 156 | 187 | 201 | 211 | 219 | 215 |
| Combat Power, about, engraving slots at 0 / all at 7 (first row's prices) | 3900 / 4800 | 4900 / 6100 | 6100 / 7700 | 8900 / 11100 | 12200 / 15100 | 14100 / 17500 | 15500 / 19300 | 16800 / 20900 | 16100 / 20000 |
<!-- /part2-gpd:summary -->

The Korean rows are real markets. The NA row is a projection: Part 2 is not
live there, so it carries today's NA prices through the official conversion
ratios and guesses the two items that have no NA price yet (see "The NA
projection").

What each system costs per 1%, Korea's traded average of 2026-12-27, measured
beside the 1M-bracket character:

| System | Gold per 1% damage | Stops being worth it |
|---|---|---|
| Refining gear to refine 5 (fee only) | about 45k | never, but each step eats a spare piece that only drops |
| Refine lines, with tuning stones in hand | 13k to 35k | never; the stones are the limit, not the gold |
| Refine lines, with stones bought from the shop | to "any damage line": 200k to 340k on armour and accessories, 550k to 950k on weapon-type pieces; about a third more to hold out for a better one | 250k to 1M |
| Slot honing, weapon | +1 to +5 115k · +6 to +11 190k · +12 to +16 410k to 540k · +17 to +19 710k · +20 to +21 1.3M · +22 to +23 2.0M · +24 to +25 4.3M | +25 at a 5M bracket |
| Slot honing, vambrace | +1 to +5 210k · +6 to +10 325k · +11 to +15 600k · +16 to +20 840k · +21 to +25 1.35M | +25 at a 2.5M bracket |
| Slot honing, each armour slot and the belt | +1 to +5 100k · +6 to +11 190k · +12 to +16 430k to 580k · +17 to +19 770k · +20 to +21 1.4M · +22 to +23 2.1M · +24 to +25 4.4M | +25 at a 10M bracket |
| Infusion, halidom and sigil | first 12 infusions under 220k · 60 infusions 440k · rank 5 to 8 0.7M to 1.0M · to rank 11 1.2M to 1.9M · past rank 11, for lines only, 3M to 40M | about rank 10 to 11 at 2.5M |
| Infusion, accessories and bracelet | grade 5 scroll 180k · grade 4 scroll 560k to 610k · ranking a grade 4 up 1.0M to 2.4M · grade 3 scroll 3.2M to 4.2M · grade 1 or 2 scroll 10M to 20M | grade 4 at 1M, grade 3 at 5M, grade 1 at 25M |
| Skill gems, each | 6 to 7 120k · 7 to 8 340k · 8 to 9 910k · 9 to 10 2.5M · 10 to 11 7.5M · 11 to 12 14.5M | level 9 at 1M, 10 at 5M, 11 at 10M, 12 at 25M |
| Relic engraving books | Cursed Doll 350k · Raid Captain 0.9M · Adrenaline 1.0M · Grudge 1.1M · Keen Blunt Weapon 1.2M | all five at 20 books by 2.5M |
| Ark Grid side nodes | to B+ 100k · A- 660k · A 1.15M · A+ 3.0M · S- 7.1M · S 21M | one band per bracket from 1M up |
| Esther weapon (estimate, outside the model) | tier 3 to tier 4 about 9M to 11M; from nothing to tier 4 about 18M to 23M | 10M to 25M |
| Engraving slots, cards, stat points, companions | no gold | — |

Read in order of price, the guideline is:

1. **Free or nearly free, always:** refine every piece you have spares for,
   spend tuning stones you are given on "any damage line", put one infusion
   on every empty slot, level engraving slots with manuals.
2. **Under 250k per 1%:** weapon and armour to +11, vambrace to +5, level 7
   gems, a grade 5 scroll on the necklace and rings, a dozen infusions on
   the halidom, sigil and bracelet, Ark Grid to B+.
3. **Under 1M per 1%:** weapon and armour to +19, vambrace to +20, level 9
   gems, grade 4 scrolls, halidom and sigil to about rank 7, Cursed Doll and
   Raid Captain books, Ark Grid A-.
4. **Under 5M per 1%:** everything honed to +23 or better, level 10 gems,
   every infusion slot to rank 11 on grade 3 scrolls, all relic books, Ark
   Grid A+.
5. **Above that** what is left is level 11 and 12 gems, grade 1 and 2
   scrolls and infusing past rank 11, the last honing levels on armour, and
   the Ark Grid's last two bands. Together they are about 200M of the 335M a
   25M-bracket character costs, for its last 18% of damage.

Three cautions before the detail. Every percent here is Combat Power, which
the game computes from your sheet; nobody has yet measured Combat Power
against real damage on one character. A bracket's cost assumes buying
everything at the market, when much of it arrives bound for free. And Korea's
prices are still falling: material prices halved in five days.

## How the numbers are made

**The scale.** `D = 100 × ln(multiplier)`, as in `loa-gpd/docs/METHODOLOGY.md`. Gold
per 1% is gold divided by D. A stretch of a ladder that nobody would stop
inside is priced as one: steps are merged until gold per 1% never falls,
the same rule as `poolLadder` in `loa-gpd/lookup.js`.

**The damage.** Part 2 shows one number, Combat Power, and the Korean client's
formula for it is known (below). The tool builds that formula and takes its
logarithm. Combat Power is what gates raids, so a percent of it is at least
a percent of what the game lets you enter; whether it is a percent of damage
is the open question in "Where this could be wrong".

```
Combat Power = 0.000246 × 2.6983 (level 70) × base attack × the factor rows
base attack  = (sqrt(main stat × weapon power / 6) + flat attack)
               × (1 + attack amplification / 14,000) × (1 + attack %)
```

The factor rows are in basis points; entries in one row add and rows
multiply. Gems are one row (102 bp at level 1 up to 719 bp at level 12, summed
over eleven gems), every infusion line of Skill Power or Skill Damage on the
character is one summed row, each engraving is its own row (1,500 bp bare,
+75 per five relic books, +75 per engraving slot level), each of the three
Ark Grid side nodes is its own row, cards, stat points and each core are rows
that gold does not move.

**The bare character.** Level 70, sixteen pieces of Ancient gear at refine 0,
nothing honed, nothing infused, no gems, no relic books, Ark Grid side nodes
ungraded. What gold does not buy is taken as given: full cards, the usual
3,667 stat points, six Relic cores at 17 points, 2% attack from companions,
five damage engravings. "D% over the bare character" counts from there.

Gear grade comes from drops, not gold, and the table assumes Ancient. On lower
gear the same gold buys the same percent, so the gold columns stand; only the
Combat Power line moves, and the tables carry it for Relic and Legendary gear
too. (Refine lines exist only on Ancient gear.)

**A bracket.** At bracket G every system takes the stop that maximises
`100 × ln(Combat Power) × G − gold`. For a ladder that is "climb while the
pooled step costs less than G per 1%"; for infusion, where a scroll of a
better grade replaces a worse one, it picks the right one outright. Systems
share pools (all honing adds into one amplification sum, gems and infusion
ranks into one attack % sum), so the tool solves all of them together and
repeats until nothing changes.

**"At the caps"** is the last column: honing +25, level 12 gems, 20 books of
each engraving, Ark Grid S, a grade 1 scroll on every accessory and the 516
infusions it takes on average to reach rank 11. It can be cheaper than the
25M bracket, which keeps infusing past rank 11 for better lines.

**From nothing.** Each cell is the whole cost of getting there, not the step
from the bracket before.

## The systems

### Slot honing

Honing now belongs to the slot, not the item, and has 25 levels on eight
slots: weapon, vambrace, five armour pieces and the new belt. A level gives
attack amplification, which is a percent on base attack at 14,000 to the
100%: all eight slots at +25 is 10,710, or +76.5%. A try costs Stones of Life
(Destruction for weapon and vambrace, Guardian for the rest), Lumenter
fusion material, gold and silver. The base rate runs from 30% at +1 down to
1% at +25 on the weapon and armour, and to 3% on the vambrace. Failing fills
Artisan's Energy by the try's rate ÷ 2.15, and a full bar is a sure success,
so no level takes more than 2.15 ÷ rate tries.

A Great Ember (weapon side) or Great Needle (armour side) doubles the rate
of a try, and the doubled rate fills the bar. The tool chooses, try by try,
whether the full dose pays. In Korea it pays on the weapon and vambrace at
every level, and on armour only at some of the middle levels.

The whole ladder costs 57M gold at Korea's 2026-12-27 prices, 50M at the next
morning's, 88M on the first day, 98M on the NA projection. The last two levels
of the weapon and of each armour slot are over a third of that.

Community read: "up to +16 is fine for now", belt to +20 or +21 to match the
armour, do not all-in because materials keep getting cheaper. That is the
500k to 1M bracket here.

### Refining and refine lines

Refining a piece feeds it an unrefined spare of the same slot and grade, plus
a fee: 15,000 gold a step on Ancient weapon-type pieces (weapon, vambrace,
halidom, sigil), 4,500 on Ancient armour, belt and accessories. Five steps is
+25 item level, about 13% damage across sixteen pieces, for 570,000 gold in
fees. That is 45k gold per 1%, the cheapest thing in the game, and every
bracket takes all of it. The spares are the real cost and they only drop.
(The 4,500 is on an official screenshot; the 15,000 is from the datamine
only.)

Each refine step on Ancient gear also opens an effect line, five a piece.
Lines 1, 2 and 4 roll weapon power % (5% chance), flat attack (8%) or main
stat (12%) and are junk the other 75% of the time; lines 3 and 5 roll the
special effect (5%), weapon power % (8%) or flat attack (12%). A reroll costs
one tuning stone and 1,000 gold (300 on armour and accessories).

Tuning stones are the limit. A character gets them free from daily requests
(1 to 3 weapon or treasure stones, or 3 to 9 armour or accessory stones, on
the requests that offer them), from the weekly Guardian Frontier reward (3 to
7 and 9 to 21) and from Master and Nightmare raids: a few dozen a week in
all, against a few hundred to settle every line. Beyond that a shop sells 5
weapon, 5 treasure, 15 armour and 15 accessory stones a week at 1,000 Stones
of Life each. With stones you already have, a reroll is 13k to
35k gold per 1%: always worth it. Bought from the shop a weapon stone is
35,500 gold in Korea and 71,000 on the NA projection, and "any damage line"
comes to 200k to 950k per 1%. The bracket tables price every stone at the
shop, which is the worst case, and cap the rerolls at twelve weeks of the
shop's stock.

Do not spend accessory tuning stones late: the Tier 5 accessories due with
the Charnier raid take new stones and start their lines from nothing.

### Infusion

Eight slots take infusion: halidom, sigil, necklace, two earrings, two rings
and the bracelet. The progress stays with the slot when the item changes. One
infusion costs 10 cores and 3,000 gold on the halidom and sigil, 1,000 gold
on the rest: about 10,900 and 3,800 gold in Korea. It does two things.

It rolls three lines, each independently Skill Power (4.5%), Skill Damage
(7%), flat attack (10.5%), main stat (18%) or nothing (60%), at one of five
grades (32 / 28 / 24 / 10.5 / 5.5%, worst to best). You keep the old set or
save the new one.

It also adds rank experience. Ranks run 1 to 11; each rank adds 15% of the
rank 1 value to every saved line and a little attack %. Rank 11 takes 516
infusions on average: 5.6M gold on a halidom or sigil, 2.0M on an accessory.

So infusion is two ladders at once. The rank ladder is steady, 0.5M to 1.9M
per 1% from rank 2 to rank 11. The line ladder is cheap for the first dozen
rolls and then collapses: after 516 infusions you have already seen the best
set you are likely to see, and going on for lines alone costs 3M to 40M per
1%.

Accessory scrolls change this. A scroll sets a slot's rank and all three
lines at once, and the old accessories were converted into them by quality:
grade 6 is rank 1 with junk lines, grade 5 rank 3, grade 4 rank 5, grade 3
rank 7, grade 2 rank 8, grade 1 rank 9 with three top lines. A grade 5 scroll
(80k to 180k gold plus about 53k of Pheons) gives more than 60 infusions
would, for less gold, and a grade 4 (400k to 700k) is the natural 1M-bracket
stop. Grade 3 at 2.4M to 3.1M only makes sense from the 5M bracket. Rolling
is for the halidom, sigil and bracelet, which have no scrolls, and for rank
on top of a scroll.

Controllers, which reroll one line of an unsaved set, are left out. They are
untradable and a handful a week, and they raise the value of every roll, so
the line figures here are pessimistic. loaup's calculator, which spends them,
puts a grade 5 necklace scroll well under the 62 rolls it equals, a grade 4
level with 131 rolls and 13 controllers, and a grade 3 at twice the gold of
283 rolls and 28 controllers. With controllers saved up, roll for grade 3
quality instead of buying it.

`tools/scroll-sim.js` puts controllers in for one question: what a scroll is
worth on an empty accessory slot. It lives the slot 20,000 times from no
scroll and from each grade: roll, reroll, save the better set, gain rank (a
reroll is a quarter of an infusion's rank progress). A controller is spent
only on a roll that a reroll can lift past a bar, and the bar is set where an
empty slot spends about 6, or about 20, by rank 11. The bar matters: 14
controllers spent on any roll that beats the saved set leave the slot at
D 3.01 by rank 11, 12 held for rolls that can pass a bar between a grade 4
and a grade 3 scroll's set leave it at 3.12, and 20 take nearly everything
(3.19 against 3.22 for every reroll that helps, about 54).

| Scroll | Infusions saved to rank 11 | D ahead at rank 11, no controllers | About 6 a slot | About 20 a slot |
|---|---|---|---|---|
| Grade 1 | 347 | +1.11 | +0.76 | +0.51 |
| Grade 2 | 265 | +0.97 | +0.63 | +0.38 |
| Grade 3 | 217 | +0.74 | +0.42 | +0.17 |
| Grade 4 | 123 | +0.20 | +0.07 | -0.06 |
| Grade 5 | 60 | 0.00 | -0.03 | -0.03 |
| Grade 6 | 0 | 0.00 | 0.00 | 0.00 |

Rolling the slot yourself reaches rank 11 at D 2.58 with no controllers, 2.93
with 6 and 3.19 with 20. So a scroll is worth the infusions it saves times
the gold of one infusion, plus the D it ends ahead times what 1% is worth to
you: grades 4 to 6 are worth their infusions, and the lead of grades 1 to 3
halves once controllers are spent well, which is the same place loaup's
calculator lands for grade 3. The page prices this at any prices, over the
best plan each way. D is beside a character whose other slots hold 1,500 bp
of infusion lines, as everywhere in the model; a slot that starts on a scroll
keeps to the same bar and spends fewer controllers, which then go to another
slot and are not counted.

Community read matches: fill the empty slots, save the first decent set, then
press only for rank; buying scrolls beats rolling; "a gold sink past a point".

### Skill gems

Unchanged in shape, eleven gems, and now with levels 11 and 12 (three level
10s make an 11, two 11s make a 12). In Combat Power a gem is worth its level's
basis points in the shared gem row plus a little attack %; each level is
about 0.5% to 0.6% a gem, and the price triples each level. That makes the
gem ladder the cleanest bracket marker in the game: level 7 is 120k, 8 is
340k, 9 is 910k, 10 is 2.5M, 11 is 7.5M and 12 is 14.5M per 1%.

One player measured a single level 10 to 11 swap at 15,538 to 15,630 Combat
Power, +0.59%; the model gives 0.62%. Gems are the only upgrade here that can
be sold back, but level 12s are reported nearly unsellable right now.

### Relic engraving books

Every engraving is Relic grade by default now. Twenty relic books still raise
it four steps, 75 bp a step, about 0.65% per five books whichever engraving
it is. The price per 1% is therefore just the book price: about 350k for
Cursed Doll and 0.9M to 1.2M for the dear ones in Korea. On the NA projection
books are a third of that and are bought two brackets earlier.

Combat Power gives every damage engraving the same value, so five junk
engravings at 20 books read the same as the real five. Korean players use
that to pass raid gates on books that cost a few thousand gold. It does
nothing for damage; the table prices the real engravings.

### Engraving slots (no gold)

Each of the five engraving slots levels 0 to 7 with Engraving Manuals and
silver, always succeeding. A level is another 75 bp on that engraving, so all
five slots at 7 are worth about 22%, the largest free gain in the patch. The
manuals are untradable: about 15 to 25 a week from one character's requests
and compass, against 1,540 (loasplit) or 1,740 (mokoko) for one slot, 100 for
the first level and 140 for the second. Official screenshots show 140 on a
level 0 slot and 300 on a level 4 slot, which fit neither list cleanly, so
treat the totals as unsettled. Either way it is years of manuals; old ability
stones were converted into slot levels, which is where nearly all the levels
in play came from. The Combat Power line in the tables is given for
slots at 0 and at 7 to bracket this.

### Ark Grid

Not changed by Part 2. The six cores are taken as given; gold buys the side
nodes' grade through gem cutting, and the bands and their costs are the
site's existing ones (`loa-gpd/data/arkgrid-bands-dps.json`, NA prices), not re-priced
for Korea. In Combat Power the three side nodes are three rows worth up to
6.5%, 9.7% and 13% at level 120. Getting to B+ is cheap (100k per 1%); each
band after that roughly doubles in price per 1%, ending at 21M for S.
Korean tool authors call Ark Grid gems poor value at the moment, and the
system is expected to be superseded in the summer.

### Esther weapon (outside the model)

The Esther weapon is now four tiers. Tiers 1 to 3 grow with Esther's Energy
and Romantic kits; tier 4 refines 0 to 5 like other gear, carries refine
lines, and comes with the weapon slot's honing done. From nothing to tier 4
is 148 Energy and 31,310 kits; tier 3 to 4 is 60 Energy and 16,000 kits; each
tier 4 refine is 12 Energy, 3,100 to 3,900 kits and 10,000 gold.

Energy traded near 2.0M to 2.1M gold in Korea on 2026-12-27 and lists at 9.9M
in NA. One measured upgrade, tier 3 to tier 4 on a new character, went 4,118
to 4,709 Combat Power (+14.4%) for about 126M to 160M gold: roughly 9M to 11M
per 1%. From nothing, about 310M for an estimated 17%: 18M to 23M per 1%. At
NA's Energy price both are four to five times worse. The tool does not model
it; add it by hand at the 10M to 25M bracket.

### Systems that cost no gold

Cards, the stat-point screen that replaced Karma, companions and avatars all
feed Combat Power and take no tradable gold. They are given in the model.
Legendary avatars were measured at +3.8% Combat Power over none.

### What is coming

Korea's January patches: Combat Power alone gates raids from 2026-12-30 (item
level dropped), a balance patch and easier repeat rerolls on 2027-01-06, the
Charnier raid on 2027-01-20 with a new growth system, Consecration, and Tier 5
accessories with their own refine lines. No numbers are published for either.
Anything in this note about accessory refine lines has a short shelf life.

For reading a bracket's Combat Power against the raids: Cathedral and Serca
Master need 3,900 and 4,400, Belgardin Master 5,700, Serca Nightmare 6,900,
Belgardin Nightmare 8,800.

## The tables

### Korea, traded average of 2026-12-27

<!-- part2-gpd:kr-2026-12-27 -->
### Prices: Korea, traded average of 2026-12-27 (four days after the patch)

**Where each system stops, by bracket (gold per 1%)**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Weapon honing | +5 | +11 | +16 | +19 | +23 | +25 | +25 | +25 | +25 |
| Vambrace honing | +0 | +5 | +10 | +20 | +25 | +25 | +25 | +25 | +25 |
| Armour and belt honing (each of 6) | +5 | +11 | +13 | +19 | +23 | +23 to +24 | +25 | +25 | +25 |
| Refining (fee only) | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 |
| Refine lines, rerolls a line: weapon-type pieces, lines 1/2/4 (12 lines) | as rolled | as rolled | as rolled | 3.0 (any damage line) | 3.7 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: weapon-type pieces, lines 3/5 (8 lines) | as rolled | as rolled | as rolled | 3.3 | 5.2 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: armour, belt and accessories, lines 1/2/4 (36 lines) | as rolled | as rolled | 3.0 (any damage line) | 4.2 | 5.2 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: armour, belt and accessories, lines 3/5 (24 lines) | as rolled | 3.0 (any damage line) | 4.2 | 5.2 | 5.2 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Halidom and sigil infusion (each) | 3 (rank 1.1) | 12 (rank 1.3) | 60 (rank 2.8) | 265 (rank 7.5) | 516 (rank 10.2) | 650 (rank 10.8) | 800 (rank 11.0) | 1700 (rank 11.0) | 516 (rank 10.2) |
| Bracelet infusion | 3 (rank 1.1) | 12 (rank 1.3) | 60 (rank 2.8) | 200 (rank 6.4) | 516 (rank 10.2) | 650 (rank 10.8) | 800 (rank 11.0) | 1300 (rank 11.0) | 516 (rank 10.2) |
| Necklace infusion | 3 (rank 1.1) | grade 5 scroll + 0 (rank 3.0) | grade 5 scroll + 0 (rank 3.0) | grade 4 scroll + 0 (rank 5.0) | grade 4 scroll + 330 (rank 9.8) | grade 3 scroll + 400 (rank 10.8) | grade 3 scroll + 400 (rank 10.8) | grade 1 scroll + 400 (rank 11.0) | grade 1 scroll + 516 (rank 11.0) |
| Earring infusion (each) | 3 (rank 1.1) | grade 6 scroll + 0 (rank 1.0) | grade 5 scroll + 0 (rank 3.0) | grade 5 scroll + 122 (rank 6.0) | grade 4 scroll + 330 (rank 9.8) | grade 3 scroll + 400 (rank 10.8) | grade 3 scroll + 400 (rank 10.8) | grade 2 scroll + 400 (rank 10.9) | grade 1 scroll + 516 (rank 11.0) |
| Ring infusion (each) | 3 (rank 1.1) | grade 5 scroll + 0 (rank 3.0) | grade 5 scroll + 0 (rank 3.0) | grade 4 scroll + 0 (rank 5.0) | grade 4 scroll + 330 (rank 9.8) | grade 3 scroll + 400 (rank 10.8) | grade 3 scroll + 400 (rank 10.8) | grade 1 scroll + 400 (rank 11.0) | grade 1 scroll + 516 (rank 11.0) |
| Skill gems (11) | 11× lv 6 | 11× lv 7 | 11× lv 8 | 11× lv 9 | 11× lv 9 | 11× lv 10 | 11× lv 11 | 11× lv 12 | 11× lv 12 |
| Relic books (5 engravings, 20 each) | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 20 | 0 / 0 / 20 / 0 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 |
| Ark Grid side nodes | B+ | B+ | B+ | A- | A | A+ | S- | S | S |

Infusion cells are the scroll bought first, if any, then the number of infusions and the rank they reach on average. Refine-line cells are rerolls a line on average, what is kept at each is in the ladders below. Relic books are in the order Grudge / Keen Blunt Weapon / Raid Captain / Adrenaline / Cursed Doll.

**Gold from nothing to each bracket's stop**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Slot honing | 562k | 2.31M | 4.91M | 14.4M | 35.3M | 48.3M | 57.1M | 57.1M | 57.1M |
| Refining | 570k | 570k | 570k | 570k | 570k | 570k | 570k | 570k | 570k |
| Refine lines | 0 | 317k | 917k | 3.50M | 4.52M | 5.17M | 5.17M | 5.17M | 2.98M |
| Infusion | 133k | 829k | 2.41M | 9.30M | 22.3M | 38.0M | 41.8M | 85.6M | 66.3M |
| Skill gems | 319k | 976k | 3.05M | 8.81M | 8.81M | 25.4M | 76.3M | 139.9M | 139.9M |
| Relic books | 0 | 0 | 903k | 3.19M | 11.7M | 11.7M | 11.7M | 11.7M | 11.7M |
| Ark Grid | 1.05M | 1.05M | 1.05M | 1.72M | 3.07M | 6.29M | 13.9M | 35.3M | 35.3M |
| **Whole character** | **2.63M** | **6.05M** | **13.8M** | **41.5M** | **86.3M** | **135.5M** | **206.6M** | **335.3M** | **313.8M** |
| Tuning stones for those lines (weapon-type / other); weeks of the shop's stock | 0 / 0; 0 | 0 / 72; 3 | 0 / 208; 7 | 63 / 275; 10 | 86 / 312; 11 | 104 / 312; 11 | 104 / 312; 11 | 104 / 312; 11 | 60 / 180; 6 |
| Damage over the bare character, D% | 72 | 96 | 118 | 156 | 187 | 201 | 211 | 219 | 215 |
| …as a multiplier | ×2.05 | ×2.61 | ×3.26 | ×4.75 | ×6.47 | ×7.50 | ×8.26 | ×8.93 | ×8.56 |
| Combat Power, about (engraving slots at 0 / all at 7) | 3900 / 4800 | 4900 / 6100 | 6100 / 7700 | 8900 / 11100 | 12200 / 15100 | 14100 / 17500 | 15500 / 19300 | 16800 / 20900 | 16100 / 20000 |
| …the same on Relic gear (no refine lines) | 3300 / 4100 | 4100 / 5200 | 5100 / 6300 | 7100 / 8900 | 9600 / 12000 | 11100 / 13800 | 12300 / 15300 | 13300 / 16500 | 13000 / 16100 |
| …the same on Legendary gear (no refine lines) | 2900 / 3600 | 3600 / 4500 | 4400 / 5500 | 6200 / 7800 | 8400 / 10500 | 9700 / 12100 | 10700 / 13300 | 11600 / 14400 | 11300 / 14100 |
| Average gold per 1% so far | 37k | 63k | 117k | 266k | 462k | 672k | 978k | 1.53M | 1.46M |

**What each system gives at that stop, D% (the others held at their own stops)**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Slot honing | 7.5 | 18.9 | 25.9 | 40.2 | 52.4 | 55.1 | 56.8 | 56.8 | 56.8 |
| Refining | 13.4 | 13.4 | 13.2 | 13.0 | 13.0 | 13.0 | 13.0 | 13.0 | 13.0 |
| Refine lines | 0.0 | 1.7 | 3.4 | 7.0 | 7.7 | 7.9 | 7.9 | 7.9 | 6.1 |
| Infusion | 2.6 | 7.5 | 11.7 | 21.4 | 30.5 | 34.7 | 35.1 | 37.7 | 35.4 |
| Skill gems | 37.9 | 43.9 | 50.3 | 56.5 | 56.3 | 62.6 | 68.9 | 73.0 | 73.0 |
| Relic books | 0.0 | 0.0 | 2.6 | 5.2 | 12.9 | 12.9 | 12.9 | 12.9 | 12.9 |
| Ark Grid | 10.5 | 10.5 | 10.5 | 11.5 | 12.7 | 13.8 | 14.8 | 15.9 | 15.9 |

**Ladders, each stretch priced as one, measured beside the 1M-bracket character**

*Weapon*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +1 | 40k | 0.36 | 110k |
| +1 → +2 | 41k | 0.37 | 112k |
| +2 → +3 | 43k | 0.38 | 114k |
| +3 → +4 | 44k | 0.38 | 116k |
| +4 → +5 | 46k | 0.39 | 117k |
| +5 → +6 | 69k | 0.40 | 174k |
| +6 → +7 | 71k | 0.40 | 178k |
| +7 → +8 | 74k | 0.40 | 183k |
| +8 → +9 | 77k | 0.41 | 186k |
| +9 → +10 | 79k | 0.42 | 189k |
| +10 → +11 | 88k | 0.42 | 209k |
| +11 → +12 | 177k | 0.43 | 410k |
| +12 → +13 | 192k | 0.44 | 435k |
| +13 → +16 | 789k | 1.47 | 537k |
| +16 → +17 | 399k | 0.59 | 680k |
| +17 → +18 | 423k | 0.60 | 707k |
| +18 → +19 | 443k | 0.61 | 727k |
| +19 → +21 | 1.80M | 1.38 | 1.31M |
| +21 → +22 | 1.53M | 0.77 | 1.97M |
| +22 → +23 | 1.59M | 0.79 | 2.02M |
| +23 → +24 | 3.46M | 0.81 | 4.27M |
| +24 → +25 | 3.58M | 0.83 | 4.34M |

*Vambrace*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +1 | 75k | 0.37 | 205k |
| +1 → +2 | 77k | 0.37 | 207k |
| +2 → +3 | 79k | 0.38 | 207k |
| +3 → +5 | 162k | 0.77 | 209k |
| +5 → +6 | 128k | 0.40 | 321k |
| +6 → +7 | 131k | 0.40 | 325k |
| +7 → +10 | 407k | 1.25 | 327k |
| +10 → +11 | 253k | 0.43 | 593k |
| +11 → +12 | 259k | 0.44 | 594k |
| +12 → +13 | 265k | 0.44 | 597k |
| +13 → +15 | 549k | 0.91 | 606k |
| +15 → +17 | 974k | 1.17 | 836k |
| +17 → +18 | 505k | 0.60 | 839k |
| +18 → +20 | 1.04M | 1.24 | 843k |
| +20 → +21 | 1.01M | 0.76 | 1.33M |
| +21 → +22 | 1.04M | 0.78 | 1.33M |
| +22 → +24 | 2.16M | 1.61 | 1.35M |
| +24 → +25 | 1.12M | 0.83 | 1.35M |

*One armour slot or the belt*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +1 | 10k | 0.11 | 90k |
| +1 → +2 | 11k | 0.11 | 94k |
| +2 → +3 | 12k | 0.12 | 99k |
| +3 → +4 | 13k | 0.12 | 102k |
| +4 → +5 | 14k | 0.13 | 106k |
| +5 → +6 | 21k | 0.13 | 166k |
| +6 → +7 | 23k | 0.13 | 172k |
| +7 → +8 | 24k | 0.13 | 184k |
| +8 → +9 | 26k | 0.13 | 197k |
| +9 → +10 | 27k | 0.14 | 202k |
| +10 → +11 | 29k | 0.14 | 215k |
| +11 → +12 | 61k | 0.14 | 431k |
| +12 → +13 | 68k | 0.15 | 466k |
| +13 → +16 | 282k | 0.49 | 579k |
| +16 → +17 | 143k | 0.19 | 743k |
| +17 → +18 | 153k | 0.20 | 777k |
| +18 → +19 | 158k | 0.20 | 785k |
| +19 → +21 | 638k | 0.46 | 1.39M |
| +21 → +22 | 554k | 0.26 | 2.12M |
| +22 → +23 | 582k | 0.27 | 2.15M |
| +23 → +24 | 1.19M | 0.27 | 4.35M |
| +24 → +25 | 1.26M | 0.28 | 4.46M |

*One skill gem*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| level 5 → level 6 | 20k | 0.48 | 40k |
| level 6 → level 7 | 60k | 0.50 | 119k |
| level 7 → level 8 | 189k | 0.55 | 341k |
| level 8 → level 9 | 524k | 0.58 | 907k |
| level 9 → level 10 | 1.51M | 0.59 | 2.54M |
| level 10 → level 11 | 4.63M | 0.62 | 7.50M |
| level 11 → level 12 | 5.78M | 0.40 | 14.5M |

*Grudge books*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| 0 books → 5 books | 688k | 0.65 | 1.06M |
| 5 books → 10 books | 688k | 0.65 | 1.07M |
| 10 books → 15 books | 688k | 0.64 | 1.07M |
| 15 books → 20 books | 688k | 0.64 | 1.08M |

*Cursed Doll books*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| 0 books → 5 books | 226k | 0.65 | 347k |
| 5 books → 10 books | 226k | 0.65 | 349k |
| 10 books → 15 books | 226k | 0.64 | 352k |
| 15 books → 20 books | 226k | 0.64 | 354k |

*Refining, all 16 pieces, fee only*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| refine 0 → refine 5 | 570k | 13.00 | 44k |

*Refine lines, weapon, vambrace, halidom and sigil, lines 1/2/4 (12 lines; stones at the shop's price)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 1.31M | 1.40 | 941k |
| any damage line → keep WP% ≥0.3, atk ≥600, stat ≥4,680 | 144k | 0.08 | 1.80M |
| keep WP% ≥0.3, atk ≥600, stat ≥4,680 → keep WP% ≥0.3, atk ≥600, stat ≥5,460 | 170k | 0.08 | 2.16M |
| keep WP% ≥0.3, atk ≥600, stat ≥5,460 → keep WP% ≥0.3, atk ≥600, stat ≥6,240 | 203k | 0.08 | 2.65M |
| keep WP% ≥0.3, atk ≥600, stat ≥6,240 → keep WP% ≥0.3, atk ≥720, stat ≥6,240 | 159k | 0.05 | 3.06M |
| keep WP% ≥0.3, atk ≥720, stat ≥6,240 → keep WP% ≥0.3, atk ≥720, stat ≥7,020 | 286k | 0.09 | 3.33M |

*Refine lines, weapon, vambrace, halidom and sigil, lines 3/5 (8 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 876k | 1.62 | 541k |
| any damage line → keep special ≥15, WP% ≥0.4, atk ≥720 | 96k | 0.10 | 934k |
| keep special ≥15, WP% ≥0.4, atk ≥720 → keep special ≥15, WP% ≥0.4, atk ≥840 | 113k | 0.11 | 1.08M |
| keep special ≥15, WP% ≥0.4, atk ≥840 → keep special ≥15, WP% ≥0.4, atk ≥960 | 136k | 0.11 | 1.25M |
| keep special ≥15, WP% ≥0.4, atk ≥960 → keep special ≥15, WP% ≥0.48, atk ≥1,080 | 297k | 0.20 | 1.48M |

*Refine lines, armour, belt and accessories, lines 1/2/4 (36 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 475k | 1.40 | 340k |
| any damage line → keep WP% ≥0.1, atk ≥200, stat ≥1,560 | 52k | 0.08 | 648k |
| keep WP% ≥0.1, atk ≥200, stat ≥1,560 → keep WP% ≥0.1, atk ≥200, stat ≥1,820 | 61k | 0.08 | 778k |
| keep WP% ≥0.1, atk ≥200, stat ≥1,820 → keep WP% ≥0.1, atk ≥200, stat ≥2,080 | 74k | 0.08 | 953k |
| keep WP% ≥0.1, atk ≥200, stat ≥2,080 → keep WP% ≥0.1, atk ≥240, stat ≥2,080 | 58k | 0.05 | 1.10M |
| keep WP% ≥0.1, atk ≥240, stat ≥2,080 → keep WP% ≥0.1, atk ≥240, stat ≥2,340 | 103k | 0.09 | 1.20M |

*Refine lines, armour, belt and accessories, lines 3/5 (24 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 317k | 1.61 | 197k |
| any damage line → keep special ≥5, WP% ≥0.13, atk ≥240 | 35k | 0.10 | 341k |
| keep special ≥5, WP% ≥0.13, atk ≥240 → keep special ≥5, WP% ≥0.13, atk ≥280 | 41k | 0.10 | 394k |
| keep special ≥5, WP% ≥0.13, atk ≥280 → keep special ≥5, WP% ≥0.13, atk ≥320 | 49k | 0.11 | 459k |
| keep special ≥5, WP% ≥0.13, atk ≥320 → keep special ≥5, WP% ≥0.16, atk ≥320 | 38k | 0.07 | 529k |
| keep special ≥5, WP% ≥0.16, atk ≥320 → keep special ≥5, WP% ≥0.16, atk ≥360 | 69k | 0.13 | 541k |

*Ark Grid side nodes*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| ungraded → B+ | 1.05M | 10.51 | 100k |
| B+ → A- | 675k | 1.02 | 660k |
| A- → A | 1.35M | 1.17 | 1.15M |
| A → A+ | 3.22M | 1.07 | 3.01M |
| A+ → S- | 7.66M | 1.08 | 7.12M |
| S- → S | 21.3M | 1.01 | 21.0M |

*Refine lines with tuning stones already in hand (fee only) against stones from the shop, all lines of a kind, beside the 1M-bracket character*

| Lines, and what is kept | Rerolls a line | Stones | D% | Fees | Gold per 1%, stones in hand | Gold per 1%, shop stones |
|---|---:|---:|---:|---:|---:|---:|
| weapon-type pieces, lines 1/2/4: any damage line | 3.0 | 36 | 1.40 | 36k | 26k | 941k |
| weapon-type pieces, lines 1/2/4: keep WP% ≥0.3, atk ≥720, stat ≥7,020 | 5.2 | 62 | 1.77 | 62k | 35k | 1.29M |
| weapon-type pieces, lines 3/5: any damage line | 3.0 | 24 | 1.62 | 24k | 15k | 541k |
| weapon-type pieces, lines 3/5: keep special ≥15, WP% ≥0.48, atk ≥1,080 | 5.2 | 42 | 2.14 | 42k | 19k | 711k |
| armour, belt and accessories, lines 1/2/4: any damage line | 3.0 | 108 | 1.40 | 32k | 23k | 340k |
| armour, belt and accessories, lines 1/2/4: keep WP% ≥0.1, atk ≥240, stat ≥2,340 | 5.2 | 187 | 1.77 | 56k | 32k | 464k |
| armour, belt and accessories, lines 3/5: any damage line | 3.0 | 72 | 1.61 | 22k | 13k | 197k |
| armour, belt and accessories, lines 3/5: keep special ≥5, WP% ≥0.16, atk ≥360 | 5.2 | 125 | 2.12 | 37k | 18k | 259k |

*Infusion, one slot from empty, beside the 1M-bracket character*

Halidom or sigil

| Way | Gold from empty | Rank | D% | Gold per 1% over the row above |
|---|---:|---:|---:|---:|
| no scroll + 1 infusions | 11k | 1.0 | 0.28 | 38k |
| no scroll + 2 infusions | 22k | 1.1 | 0.46 | 62k |
| no scroll + 3 infusions | 33k | 1.1 | 0.59 | 85k |
| no scroll + 5 infusions | 54k | 1.1 | 0.77 | 116k |
| no scroll + 8 infusions | 87k | 1.2 | 0.98 | 162k |
| no scroll + 12 infusions | 131k | 1.3 | 1.18 | 217k |
| no scroll + 18 infusions | 196k | 1.5 | 1.41 | 283k |
| no scroll + 27 infusions | 294k | 1.7 | 1.68 | 362k |
| no scroll + 60 infusions | 654k | 2.8 | 2.50 | 440k |
| no scroll + 90 infusions | 980k | 3.7 | 3.08 | 558k |
| no scroll + 122 infusions | 1.33M | 4.6 | 3.65 | 614k |
| no scroll + 160 infusions | 1.74M | 5.5 | 4.22 | 723k |
| no scroll + 200 infusions | 2.18M | 6.4 | 4.75 | 830k |
| no scroll + 265 infusions | 2.89M | 7.5 | 5.48 | 964k |
| no scroll + 330 infusions | 3.59M | 8.5 | 6.08 | 1.17M |
| no scroll + 400 infusions | 4.36M | 9.3 | 6.62 | 1.43M |
| no scroll + 516 infusions | 5.62M | 10.2 | 7.30 | 1.86M |
| no scroll + 650 infusions | 7.08M | 10.8 | 7.76 | 3.11M |
| no scroll + 800 infusions | 8.71M | 11.0 | 8.01 | 6.70M |
| no scroll + 1000 infusions | 10.9M | 11.0 | 8.18 | 12.5M |
| no scroll + 1300 infusions | 14.2M | 11.0 | 8.38 | 16.7M |
| no scroll + 1700 infusions | 18.5M | 11.0 | 8.58 | 21.8M |
| no scroll + 2200 infusions | 24.0M | 11.0 | 8.77 | 28.5M |
| no scroll + 3000 infusions | 32.7M | 11.0 | 9.00 | 38.5M |

Ring

| Way | Gold from empty | Rank | D% | Gold per 1% over the row above |
|---|---:|---:|---:|---:|
| no scroll + 1 infusions | 4k | 1.0 | 0.09 | 41k |
| no scroll + 2 infusions | 8k | 1.1 | 0.15 | 66k |
| no scroll + 3 infusions | 11k | 1.1 | 0.19 | 91k |
| grade 6 scroll | 53k | 1.0 | 0.53 | 123k |
| grade 5 scroll | 133k | 3.0 | 0.99 | 175k |
| grade 4 scroll | 457k | 5.0 | 1.56 | 564k |
| grade 4 scroll + 122 infusions | 919k | 7.3 | 2.00 | 1.05M |
| grade 4 scroll + 160 infusions | 1.06M | 7.9 | 2.12 | 1.23M |
| grade 4 scroll + 200 infusions | 1.21M | 8.4 | 2.23 | 1.44M |
| grade 4 scroll + 265 infusions | 1.46M | 9.2 | 2.38 | 1.63M |
| grade 4 scroll + 330 infusions | 1.71M | 9.8 | 2.50 | 1.94M |
| grade 4 scroll + 400 infusions | 1.97M | 10.3 | 2.61 | 2.44M |
| grade 3 scroll + 330 infusions | 3.74M | 10.5 | 3.16 | 3.20M |
| grade 3 scroll + 400 infusions | 4.00M | 10.8 | 3.23 | 4.17M |
| grade 3 scroll + 516 infusions | 4.44M | 11.0 | 3.27 | 10.3M |
| grade 2 scroll + 400 infusions | 6.97M | 10.9 | 3.49 | 11.6M |
| grade 1 scroll + 330 infusions | 9.19M | 10.9 | 3.63 | 15.8M |
| grade 1 scroll + 400 infusions | 9.46M | 11.0 | 3.64 | 20.7M |

<!-- /part2-gpd:kr-2026-12-27 -->

### NA projection

<!-- part2-gpd:na-projection -->
### Prices: NA East projection: today's NA market (2026-12-27) carried through the official conversion ratios

**Where each system stops, by bracket (gold per 1%)**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Weapon honing | +0 | +10 | +11 | +16 | +21 | +23 | +25 | +25 | +25 |
| Vambrace honing | +0 | +0 | +10 | +15 | +25 | +25 | +25 | +25 | +25 |
| Armour and belt honing (each of 6) | +0 | +5 | +11 | +16 | +19 | +23 | +25 | +25 | +25 |
| Refining (fee only) | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 | refine 5 |
| Refine lines, rerolls a line: weapon-type pieces, lines 1/2/4 (12 lines) | as rolled | as rolled | as rolled | as rolled | 3.0 (any damage line) | 3.7 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: weapon-type pieces, lines 3/5 (8 lines) | as rolled | as rolled | as rolled | as rolled | 4.2 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: armour, belt and accessories, lines 1/2/4 (36 lines) | as rolled | as rolled | as rolled | as rolled | 3.0 (any damage line) | 3.7 | 5.2 | 5.2 | 3.0 (any damage line) |
| Refine lines, rerolls a line: armour, belt and accessories, lines 3/5 (24 lines) | as rolled | as rolled | as rolled | as rolled | 3.7 | 5.2 | 5.2 | 5.2 | 3.0 (any damage line) |
| Halidom and sigil infusion (each) | 3 (rank 1.1) | 8 (rank 1.2) | 27 (rank 1.7) | 160 (rank 5.5) | 516 (rank 10.2) | 650 (rank 10.8) | 800 (rank 11.0) | 1300 (rank 11.0) | 516 (rank 10.2) |
| Bracelet infusion | 2 (rank 1.1) | 8 (rank 1.2) | 27 (rank 1.7) | 160 (rank 5.5) | 400 (rank 9.3) | 650 (rank 10.8) | 800 (rank 11.0) | 1000 (rank 11.0) | 516 (rank 10.2) |
| Necklace infusion | 2 (rank 1.1) | grade 6 scroll + 0 (rank 1.0) | grade 5 scroll + 0 (rank 3.0) | grade 4 scroll + 0 (rank 5.0) | grade 4 scroll + 265 (rank 9.2) | grade 4 scroll + 400 (rank 10.3) | grade 3 scroll + 400 (rank 10.8) | grade 2 scroll + 400 (rank 10.9) | grade 1 scroll + 516 (rank 11.0) |
| Earring infusion (each) | 2 (rank 1.1) | grade 6 scroll + 0 (rank 1.0) | grade 6 scroll + 0 (rank 1.0) | grade 5 scroll + 12 (rank 3.3) | grade 4 scroll + 265 (rank 9.2) | grade 4 scroll + 400 (rank 10.3) | grade 3 scroll + 400 (rank 10.8) | grade 2 scroll + 400 (rank 10.9) | grade 1 scroll + 516 (rank 11.0) |
| Ring infusion (each) | 2 (rank 1.1) | grade 5 scroll + 0 (rank 3.0) | grade 5 scroll + 0 (rank 3.0) | grade 4 scroll + 0 (rank 5.0) | grade 4 scroll + 265 (rank 9.2) | grade 3 scroll + 330 (rank 10.5) | grade 3 scroll + 400 (rank 10.8) | grade 1 scroll + 330 (rank 10.9) | grade 1 scroll + 516 (rank 11.0) |
| Skill gems (11) | 11× lv 6 | 11× lv 7 | 11× lv 8 | 11× lv 8 | 11× lv 9 | 11× lv 10 | 11× lv 10 | 11× lv 11 | 11× lv 12 |
| Relic books (5 engravings, 20 each) | 0 / 0 / 0 / 0 / 20 | 0 / 0 / 0 / 0 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 | 20 / 20 / 20 / 20 / 20 |
| Ark Grid side nodes | B+ | B+ | B+ | A- | A | A+ | S- | S | S |

Infusion cells are the scroll bought first, if any, then the number of infusions and the rank they reach on average. Refine-line cells are rerolls a line on average, what is kept at each is in the ladders below. Relic books are in the order Grudge / Keen Blunt Weapon / Raid Captain / Adrenaline / Cursed Doll.

**Gold from nothing to each bracket's stop**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Slot honing | 0 | 1.77M | 5.37M | 13.8M | 35.3M | 59.5M | 98.2M | 98.2M | 98.2M |
| Refining | 570k | 570k | 570k | 570k | 570k | 570k | 570k | 570k | 570k |
| Refine lines | 0 | 0 | 0 | 0 | 10.0M | 12.8M | 15.4M | 15.4M | 8.90M |
| Infusion | 143k | 846k | 1.61M | 7.97M | 27.0M | 40.3M | 55.5M | 96.7M | 90.4M |
| Skill gems | 513k | 1.54M | 4.62M | 4.62M | 13.9M | 41.6M | 41.6M | 124.7M | 249.5M |
| Relic books | 216k | 216k | 3.48M | 3.48M | 3.48M | 3.48M | 3.48M | 3.48M | 3.48M |
| Ark Grid | 1.05M | 1.05M | 1.05M | 1.72M | 3.07M | 6.29M | 13.9M | 35.3M | 35.3M |
| **Whole character** | **2.49M** | **5.99M** | **16.7M** | **32.2M** | **93.2M** | **164.5M** | **228.7M** | **374.3M** | **486.2M** |
| Tuning stones for those lines (weapon-type / other); weeks of the shop's stock | 0 / 0; 0 | 0 / 0; 0 | 0 / 0; 0 | 0 / 0; 0 | 69 / 197; 7 | 86 / 259; 9 | 104 / 312; 11 | 104 / 312; 11 | 60 / 180; 6 |
| Damage over the bare character, D% | 67 | 87 | 117 | 138 | 178 | 197 | 205 | 214 | 215 |
| …as a multiplier | ×1.95 | ×2.39 | ×3.23 | ×3.96 | ×5.92 | ×7.14 | ×7.75 | ×8.52 | ×8.56 |
| Combat Power, about (engraving slots at 0 / all at 7) | 3700 / 4600 | 4500 / 5600 | 6100 / 7600 | 7500 / 9300 | 11100 / 13900 | 13400 / 16700 | 14600 / 18100 | 16000 / 19900 | 16100 / 20000 |
| …the same on Relic gear (no refine lines) | 3100 / 3900 | 3800 / 4800 | 5200 / 6500 | 6400 / 7900 | 8900 / 11100 | 10700 / 13200 | 11500 / 14300 | 12700 / 15700 | 13000 / 16100 |
| …the same on Legendary gear (no refine lines) | 2700 / 3400 | 3400 / 4200 | 4500 / 5600 | 5600 / 6900 | 7800 / 9700 | 9300 / 11600 | 10100 / 12500 | 11100 / 13800 | 11300 / 14100 |
| Average gold per 1% so far | 37k | 69k | 142k | 234k | 524k | 837k | 1.12M | 1.75M | 2.26M |

**What each system gives at that stop, D% (the others held at their own stops)**

| System | 100k | 250k | 500k | 1M | 2.5M | 5M | 10M | 25M | at the caps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Slot honing | 0.0 | 10.1 | 21.3 | 31.6 | 45.5 | 52.4 | 56.8 | 56.8 | 56.8 |
| Refining | 13.4 | 13.4 | 13.4 | 13.4 | 13.0 | 13.0 | 13.0 | 13.0 | 13.0 |
| Refine lines | 0.0 | 0.0 | 0.0 | 0.0 | 6.7 | 7.5 | 7.9 | 7.9 | 6.1 |
| Infusion | 2.3 | 6.5 | 8.8 | 17.8 | 29.6 | 32.9 | 35.3 | 37.3 | 35.4 |
| Skill gems | 37.9 | 43.9 | 50.4 | 50.2 | 56.3 | 62.6 | 62.6 | 68.9 | 73.0 |
| Relic books | 2.6 | 2.6 | 12.9 | 12.9 | 12.9 | 12.9 | 12.9 | 12.9 | 12.9 |
| Ark Grid | 10.5 | 10.5 | 10.5 | 11.5 | 12.7 | 13.8 | 14.8 | 15.9 | 15.9 |

**Ladders, each stretch priced as one, measured beside the 1M-bracket character**

*Weapon*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +1 | 62k | 0.39 | 159k |
| +1 → +2 | 65k | 0.40 | 163k |
| +2 → +3 | 67k | 0.40 | 165k |
| +3 → +4 | 69k | 0.41 | 170k |
| +4 → +5 | 72k | 0.42 | 172k |
| +5 → +6 | 109k | 0.43 | 255k |
| +6 → +7 | 113k | 0.43 | 263k |
| +7 → +8 | 117k | 0.43 | 270k |
| +8 → +9 | 122k | 0.44 | 275k |
| +9 → +10 | 127k | 0.45 | 280k |
| +10 → +11 | 140k | 0.46 | 308k |
| +11 → +12 | 280k | 0.46 | 605k |
| +12 → +13 | 304k | 0.47 | 644k |
| +13 → +16 | 1.26M | 1.58 | 800k |
| +16 → +17 | 636k | 0.63 | 1.01M |
| +17 → +18 | 675k | 0.64 | 1.05M |
| +18 → +19 | 708k | 0.65 | 1.09M |
| +19 → +21 | 2.88M | 1.47 | 1.96M |
| +21 → +22 | 2.42M | 0.83 | 2.93M |
| +22 → +23 | 2.53M | 0.84 | 3.01M |
| +23 → +24 | 5.45M | 0.86 | 6.31M |
| +24 → +25 | 5.66M | 0.88 | 6.44M |

*Vambrace*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +1 | 114k | 0.39 | 294k |
| +1 → +2 | 117k | 0.39 | 297k |
| +2 → +3 | 119k | 0.40 | 297k |
| +3 → +5 | 246k | 0.82 | 300k |
| +5 → +6 | 193k | 0.42 | 454k |
| +6 → +7 | 197k | 0.43 | 461k |
| +7 → +9 | 406k | 0.87 | 466k |
| +9 → +10 | 210k | 0.45 | 467k |
| +10 → +11 | 378k | 0.45 | 836k |
| +11 → +12 | 386k | 0.46 | 838k |
| +12 → +13 | 396k | 0.47 | 844k |
| +13 → +15 | 823k | 0.96 | 859k |
| +15 → +17 | 1.44M | 1.23 | 1.17M |
| +17 → +18 | 747k | 0.64 | 1.18M |
| +18 → +19 | 766k | 0.65 | 1.18M |
| +19 → +20 | 781k | 0.66 | 1.19M |
| +20 → +21 | 1.50M | 0.80 | 1.86M |
| +21 → +22 | 1.53M | 0.82 | 1.87M |
| +22 → +24 | 3.19M | 1.69 | 1.88M |
| +24 → +25 | 1.66M | 0.87 | 1.89M |

*One armour slot or the belt*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| +0 → +5 | 142k | 0.64 | 223k |
| +5 → +6 | 46k | 0.14 | 334k |
| +6 → +7 | 48k | 0.14 | 335k |
| +7 → +8 | 50k | 0.14 | 348k |
| +8 → +9 | 51k | 0.14 | 362k |
| +9 → +10 | 53k | 0.15 | 363k |
| +10 → +11 | 60k | 0.15 | 407k |
| +11 → +12 | 120k | 0.15 | 788k |
| +12 → +13 | 128k | 0.16 | 816k |
| +13 → +16 | 521k | 0.53 | 988k |
| +16 → +17 | 262k | 0.21 | 1.26M |
| +17 → +18 | 277k | 0.21 | 1.30M |
| +18 → +19 | 287k | 0.22 | 1.32M |
| +19 → +21 | 1.18M | 0.50 | 2.37M |
| +21 → +22 | 999k | 0.28 | 3.53M |
| +22 → +23 | 1.04M | 0.29 | 3.54M |
| +23 → +24 | 2.26M | 0.30 | 7.62M |
| +24 → +25 | 2.34M | 0.31 | 7.64M |

*One skill gem*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| level 5 → level 6 | 31k | 0.50 | 62k |
| level 6 → level 7 | 93k | 0.52 | 179k |
| level 7 → level 8 | 280k | 0.58 | 486k |
| level 8 → level 9 | 840k | 0.60 | 1.40M |
| level 9 → level 10 | 2.52M | 0.62 | 4.08M |
| level 10 → level 11 | 7.56M | 0.64 | 11.8M |
| level 11 → level 12 | 11.3M | 0.41 | 27.5M |

*Grudge books*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| 0 books → 5 books | 204k | 0.65 | 314k |
| 5 books → 10 books | 204k | 0.65 | 316k |
| 10 books → 15 books | 204k | 0.64 | 318k |
| 15 books → 20 books | 204k | 0.64 | 320k |

*Cursed Doll books*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| 0 books → 5 books | 54k | 0.65 | 83k |
| 5 books → 10 books | 54k | 0.65 | 84k |
| 10 books → 15 books | 54k | 0.64 | 84k |
| 15 books → 20 books | 54k | 0.64 | 85k |

*Refining, all 16 pieces, fee only*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| refine 0 → refine 5 | 570k | 13.42 | 42k |

*Refine lines, weapon, vambrace, halidom and sigil, lines 1/2/4 (12 lines; stones at the shop's price)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 2.60M | 1.45 | 1.79M |
| any damage line → keep WP% ≥0.3, atk ≥600, stat ≥4,680 | 285k | 0.08 | 3.38M |
| keep WP% ≥0.3, atk ≥600, stat ≥4,680 → keep WP% ≥0.3, atk ≥600, stat ≥5,460 | 336k | 0.08 | 4.03M |
| keep WP% ≥0.3, atk ≥600, stat ≥5,460 → keep WP% ≥0.3, atk ≥600, stat ≥6,240 | 402k | 0.08 | 4.91M |
| keep WP% ≥0.3, atk ≥600, stat ≥6,240 → keep WP% ≥0.3, atk ≥720, stat ≥6,240 | 315k | 0.05 | 5.80M |
| keep WP% ≥0.3, atk ≥720, stat ≥6,240 → keep WP% ≥0.3, atk ≥720, stat ≥7,020 | 566k | 0.09 | 6.12M |

*Refine lines, weapon, vambrace, halidom and sigil, lines 3/5 (8 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 1.73M | 1.68 | 1.03M |
| any damage line → keep special ≥15, WP% ≥0.4, atk ≥720 | 190k | 0.11 | 1.79M |
| keep special ≥15, WP% ≥0.4, atk ≥720 → keep special ≥15, WP% ≥0.4, atk ≥840 | 224k | 0.11 | 2.07M |
| keep special ≥15, WP% ≥0.4, atk ≥840 → keep special ≥15, WP% ≥0.4, atk ≥960 | 268k | 0.11 | 2.42M |
| keep special ≥15, WP% ≥0.4, atk ≥960 → keep special ≥15, WP% ≥0.48, atk ≥1,080 | 587k | 0.20 | 2.88M |

*Refine lines, armour, belt and accessories, lines 1/2/4 (36 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 2.74M | 1.45 | 1.88M |
| any damage line → keep WP% ≥0.1, atk ≥200, stat ≥1,560 | 300k | 0.08 | 3.56M |
| keep WP% ≥0.1, atk ≥200, stat ≥1,560 → keep WP% ≥0.1, atk ≥200, stat ≥1,820 | 354k | 0.08 | 4.25M |
| keep WP% ≥0.1, atk ≥200, stat ≥1,820 → keep WP% ≥0.1, atk ≥200, stat ≥2,080 | 424k | 0.08 | 5.18M |
| keep WP% ≥0.1, atk ≥200, stat ≥2,080 → keep WP% ≥0.1, atk ≥240, stat ≥2,080 | 332k | 0.05 | 6.11M |
| keep WP% ≥0.1, atk ≥240, stat ≥2,080 → keep WP% ≥0.1, atk ≥240, stat ≥2,340 | 596k | 0.09 | 6.45M |

*Refine lines, armour, belt and accessories, lines 3/5 (24 lines)*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| as rolled → any damage line | 1.83M | 1.66 | 1.10M |
| any damage line → keep special ≥5, WP% ≥0.13, atk ≥240 | 200k | 0.10 | 1.92M |
| keep special ≥5, WP% ≥0.13, atk ≥240 → keep special ≥5, WP% ≥0.13, atk ≥280 | 236k | 0.11 | 2.22M |
| keep special ≥5, WP% ≥0.13, atk ≥280 → keep special ≥5, WP% ≥0.13, atk ≥320 | 283k | 0.11 | 2.60M |
| keep special ≥5, WP% ≥0.13, atk ≥320 → keep special ≥5, WP% ≥0.16, atk ≥320 | 221k | 0.07 | 3.03M |
| keep special ≥5, WP% ≥0.16, atk ≥320 → keep special ≥5, WP% ≥0.16, atk ≥360 | 397k | 0.13 | 3.07M |

*Ark Grid side nodes*

| Stretch | Gold | D% | Gold per 1% |
|---|---:|---:|---:|
| ungraded → B+ | 1.05M | 10.51 | 100k |
| B+ → A- | 675k | 1.02 | 660k |
| A- → A | 1.35M | 1.17 | 1.15M |
| A → A+ | 3.22M | 1.07 | 3.01M |
| A+ → S- | 7.66M | 1.08 | 7.12M |
| S- → S | 21.3M | 1.01 | 21.0M |

*Refine lines with tuning stones already in hand (fee only) against stones from the shop, all lines of a kind, beside the 1M-bracket character*

| Lines, and what is kept | Rerolls a line | Stones | D% | Fees | Gold per 1%, stones in hand | Gold per 1%, shop stones |
|---|---:|---:|---:|---:|---:|---:|
| weapon-type pieces, lines 1/2/4: any damage line | 3.0 | 36 | 1.45 | 36k | 25k | 1.79M |
| weapon-type pieces, lines 1/2/4: keep WP% ≥0.3, atk ≥720, stat ≥7,020 | 5.2 | 62 | 1.85 | 62k | 34k | 2.43M |
| weapon-type pieces, lines 3/5: any damage line | 3.0 | 24 | 1.68 | 24k | 14k | 1.03M |
| weapon-type pieces, lines 3/5: keep special ≥15, WP% ≥0.48, atk ≥1,080 | 5.2 | 42 | 2.21 | 42k | 19k | 1.36M |
| armour, belt and accessories, lines 1/2/4: any damage line | 3.0 | 108 | 1.45 | 32k | 22k | 1.88M |
| armour, belt and accessories, lines 1/2/4: keep WP% ≥0.1, atk ≥240, stat ≥2,340 | 5.2 | 187 | 1.85 | 56k | 30k | 2.56M |
| armour, belt and accessories, lines 3/5: any damage line | 3.0 | 72 | 1.66 | 22k | 13k | 1.10M |
| armour, belt and accessories, lines 3/5: keep special ≥5, WP% ≥0.16, atk ≥360 | 5.2 | 125 | 2.19 | 37k | 17k | 1.45M |

*Infusion, one slot from empty, beside the 1M-bracket character*

Halidom or sigil

| Way | Gold from empty | Rank | D% | Gold per 1% over the row above |
|---|---:|---:|---:|---:|
| no scroll + 1 infusions | 14k | 1.0 | 0.29 | 48k |
| no scroll + 2 infusions | 28k | 1.1 | 0.47 | 78k |
| no scroll + 3 infusions | 42k | 1.1 | 0.60 | 108k |
| no scroll + 5 infusions | 70k | 1.1 | 0.79 | 147k |
| no scroll + 8 infusions | 112k | 1.2 | 1.00 | 206k |
| no scroll + 12 infusions | 169k | 1.3 | 1.20 | 276k |
| no scroll + 18 infusions | 253k | 1.5 | 1.44 | 359k |
| no scroll + 27 infusions | 379k | 1.7 | 1.71 | 459k |
| no scroll + 60 infusions | 843k | 2.8 | 2.54 | 556k |
| no scroll + 90 infusions | 1.26M | 3.7 | 3.14 | 706k |
| no scroll + 122 infusions | 1.71M | 4.6 | 3.72 | 776k |
| no scroll + 160 infusions | 2.25M | 5.5 | 4.31 | 914k |
| no scroll + 200 infusions | 2.81M | 6.4 | 4.84 | 1.05M |
| no scroll + 265 infusions | 3.72M | 7.5 | 5.59 | 1.22M |
| no scroll + 330 infusions | 4.64M | 8.5 | 6.21 | 1.48M |
| no scroll + 400 infusions | 5.62M | 9.3 | 6.75 | 1.81M |
| no scroll + 516 infusions | 7.25M | 10.2 | 7.44 | 2.35M |
| no scroll + 650 infusions | 9.13M | 10.8 | 7.92 | 3.94M |
| no scroll + 800 infusions | 11.2M | 11.0 | 8.17 | 8.50M |
| no scroll + 1000 infusions | 14.1M | 11.0 | 8.35 | 15.9M |
| no scroll + 1300 infusions | 18.3M | 11.0 | 8.54 | 21.3M |
| no scroll + 1700 infusions | 23.9M | 11.0 | 8.75 | 27.8M |
| no scroll + 2200 infusions | 30.9M | 11.0 | 8.94 | 36.4M |
| no scroll + 3000 infusions | 42.1M | 11.0 | 9.17 | 49.1M |

Ring

| Way | Gold from empty | Rank | D% | Gold per 1% over the row above |
|---|---:|---:|---:|---:|
| no scroll + 1 infusions | 5k | 1.0 | 0.10 | 51k |
| no scroll + 2 infusions | 10k | 1.1 | 0.15 | 83k |
| no scroll + 3 infusions | 15k | 1.1 | 0.20 | 115k |
| no scroll + 5 infusions | 25k | 1.1 | 0.26 | 157k |
| grade 6 scroll | 72k | 1.0 | 0.54 | 166k |
| grade 5 scroll | 184k | 3.0 | 1.01 | 239k |
| grade 4 scroll | 637k | 5.0 | 1.60 | 770k |
| grade 4 scroll + 122 infusions | 1.23M | 7.3 | 2.06 | 1.32M |
| grade 4 scroll + 160 infusions | 1.42M | 7.9 | 2.17 | 1.55M |
| grade 4 scroll + 200 infusions | 1.62M | 8.4 | 2.28 | 1.81M |
| grade 4 scroll + 265 infusions | 1.94M | 9.2 | 2.44 | 2.05M |
| grade 4 scroll + 330 infusions | 2.25M | 9.8 | 2.57 | 2.45M |
| grade 4 scroll + 400 infusions | 2.60M | 10.3 | 2.68 | 3.07M |
| grade 3 scroll + 330 infusions | 5.10M | 10.5 | 3.25 | 4.43M |
| grade 3 scroll + 400 infusions | 5.44M | 10.8 | 3.31 | 5.26M |
| grade 3 scroll + 516 infusions | 6.01M | 11.0 | 3.35 | 13.0M |
| grade 2 scroll + 400 infusions | 9.59M | 10.9 | 3.58 | 16.1M |
| grade 1 scroll + 330 infusions | 12.7M | 10.9 | 3.72 | 21.9M |
| grade 1 scroll + 400 infusions | 13.1M | 11.0 | 3.73 | 26.2M |

<!-- /part2-gpd:na-projection -->

## The NA projection

Part 2 reaches Global on 2027-01-20 with the publisher change, and nothing
trades there yet. The projection is built from what does:

- **Honing materials** from the official conversion: five Destiny
  Crystallized stones become one Stone of Life, one Superior Abidos fusion
  becomes one Lumenter fusion, Lava's Breath becomes a Great Ember and
  Glacier's Breath a Great Needle. Priced at NA East's market of 2026-12-27
  (`market/prices.json`). Global's article says "a set ratio" without
  repeating Korea's numbers, so the ratios themselves are an assumption.
- **Relic books and Esther's Energy** at NA's own listings.
- **Gems** at the chart's standing constant, 420,000 gold for a level 8, three
  of a level making the next.
- **Cores and scrolls** have no NA counterpart. They are Korea's 2026-12-27
  price times 1.4, a guess at the gap between the two economies.

Expect the first NA weeks to look like Korea's first day (the "first day" row
in the summary), not like this: Korean stones fell from 72 to 25 gold in five
days as bound materials flooded in. The projection's honing is dear for that
reason, 98M for the ladder against Korea's 50M to 57M.

## The character planner

The page no longer starts from a bracket. It starts from a character
(`planner.js`), looked up on lostark.bible or built by hand, and walks it up
the Combat Power ladder. The bracket tables above are still what
`tools/report.js` prints; the page's plan is the same model run from where a
character stands.

**The transfer.** Official tables, in `data/game.json` under `transfer`:

- An old piece's item level sets the new grade and refine in 5-level bands
  (1795 to 1800 is Ancient refine 3). The six old pieces set sixteen slots:
  the weapon also sets vambrace, belt, halidom, sigil and bracelet; helmet
  sets the necklace, pauldrons and chest the earrings, pants and gloves the
  rings.
- Slot honing is the old piece's honing level. Advanced honing is gone. The
  belt starts at 0 and the vambrace keeps its own level.
- A Tier 4 accessory becomes a scroll of grade 1 to 6 by its two main lines
  and, for grades 1 and 2, its third. The scroll is applied at once.
- The best bracelet becomes an untradable sigil scroll, grade 1 to 21. Which
  bracelet earns which grade is not published; the page reads it off the
  bracelet's rolled lines as the bracelet calculator scores them
  (`grade = 21 - 20 x (lines% / 17)^1.547`) and marks it an estimate.
- Ability stone nodes become engraving slot levels (10/10 or 10/9 nodes: all
  five slots at 7).
- Tier 4 gems keep their level. Astrogem effect levels are summed into the
  three side nodes.

A lostark.bible pull has no relic books, so 20 of each is assumed past 1720.

**The walk.** At every turn the cheapest stretch per 1% anywhere on the sheet
is bought, a stretch nobody stops inside priced as one. Nothing is un-bought.
More infusions on what a slot holds cost the difference; a bought scroll
costs its whole price because the old one cannot be sold. The walk stops at
30M a percent. That order is the cheapest route to any Combat Power, so
cutting it at a raid's entry figure gives the cheapest route to that raid.

**Gear.** Gear cannot be bought. With "gear from the raids you open" on, each
raid's most likely bonus-loot grade arrives on the slots that raid drops when
its entry figure is passed, and a second grade one figure later if it is at
least a quarter of the loot. Which slots "gear" and "accessories" fill is not
published: the eight honing slots are read as gear and the eight infusion
slots as accessories. Refining is priced at its fee and needs spare drops.

**Checked.** A transferred 1795 main at +24 with a +20 vambrace, level 10
gems and its scrolls used comes to about 10,800 on the page against a
reported figure of about 10,500; `test.js` holds it within 900.

## What the model was checked against

- **Honing tables** match a second datamine (vairgrys.fyi) on every level's
  rate, stones, fusion, gold, booster dose and amplification, and match both
  official screenshots exactly: vambrace +8 to +9 costs 584 stones, 40
  fusion and 9,604 gold and takes amplification 601 to 683; +21 to +22 costs
  652, 57 and 12,757 and takes it 1,990 to 2,155, at 6.00% with the Embers
  ticked.
- **Expected tries**: 3.20 at 30%, 88.59 at 1%, 1.65 and 44.47 with the
  booster, as published. `test.js` holds the model to these.
- **Infusion**: 516.1 infusions from rank 1 to 11, from the official rank
  table; line and grade odds from the official probability page.
- **A Korean calculator's route.** loaup.com builds the cheapest path for an
  empty character. Its honing and infusion spend when its steps first pass
  100k, 250k and 500k per 1% is 0.72M, 3.6M and 7.3M; this model's honing,
  infusion and line spend at those brackets is 0.70M, 3.5M and 8.2M. Its
  infusion-only route passes 1M, 2.5M, 5M and 25M per 1% at 14M, 28M, 39M and
  84M; this model's infusion column reads 9.3M, 22M, 38M and 86M (lower at 1M
  because it buys scrolls where that route rolls).
- **Refine lines.** loaup's reroll calculator gives +0.80% on a weapon for
  14.3 rerolls; this model's "any damage line" on one weapon-type piece is 15
  rerolls for 0.76%.
- **A second Combat Power model.** loasplit fits its own on about 10,000
  characters. One gem from level 8 to 9 is +0.62% there and 0.58% here; five
  engravings at 20 books are +128% and slots at 7 make it +181%, here +129%
  and +184%; eleven level 10 gems are +88%, here +89%. It reads honing a
  little higher: +80% for every slot at +25 against this formula's +76.5%.
- **The population.** Korea's median dealer on Ancient-level gear (item level
  1800 and up) reads 9,600 to 11,700 Combat Power five days in, which is this
  table's 1M bracket.
- **Players' own numbers**: the level 10 to 11 gem above; one tool author's
  five Keen Blunt Weapon books at 720,000 gold for +0.574% (1.25M per 1%,
  here 1.2M); a route from 5,240 to 5,700 Combat Power quoted at 2.5M to 3.7M
  gold without refining (290k to 430k per 1%, here the 250k and 500k
  brackets sit at 4,900 and 6,100).
- **Combat Power itself**: a capped model character reads 16,100 to 20,000;
  Korea's finished mains read 19,000 to 24,000 with an Esther weapon, which
  the model leaves out.

## Where this could be wrong

- **Combat Power is not damage.** Players divide dummy DPS by Combat Power and
  get 1.15 to 2.3 depending on class, so it does not compare classes. Whether
  +1% Combat Power is +1% damage on one character has not been tested by
  anyone found. Known gaps: any damage engraving scores the same, Skill Power
  is said to be worth more than its sheet value, and the orb and avatars are
  called inflated.
- **Everything is priced at the market.** Bound materials, daily requests,
  the conversion refunds and raid drops cover a large share of the cheap
  brackets for free. Read the low brackets as a ceiling.
- **Prices are moving.** The summary carries four Korean dates for that
  reason. Scroll prices for grades 1 and 2 rest on one to five trades a day.
- **Refine lines** are priced at shop stones and capped at twelve weeks of
  stock; a flash line staying put is ignored. Both push their cost up.
- **Infusion** ignores controllers and assumes you always keep the better of
  two sets by Combat Power.
- **Ark Grid** costs are the site's NA figures in every price set.
- **Engraving slot manual costs** disagree between the fan table and official
  screenshots. No gold rides on it.
- **The NA projection's** cores, scrolls and conversion ratios are assumptions.
- **Supports** are not modelled. This is the damage dealer's axis only.

## Sources

Game tables and the Combat Power formula: Kenivia's Honing-Forecast,
`research/combat-power-gate` (client tables and a fitted check against
characters; AGPL-3.0, facts used, nothing copied), cross-read against
vairgrys.fyi's slot honing page. Official: Lost Ark Korea's 2026-12-23 patch
notes and conversion notices (News/Notice 13608, 13623, 13624), the
probability pages for refining and infusion, the 2026-12-25 director's
letter, the roadmap; playlostark.com's Part 2 articles for Global. Prices:
loaup.com's market quotes (read 2026-12-28 08:46 KST and 2027-01-01 13:59 KST) and Honing-Forecast's
first-day capture; NA from `market/prices.json`. Calculators and statistics:
loaup.com, loasplit.co.kr, loagg.com. Community: Inven's Lost Ark
free and tips boards, arca.live's Lost Ark channel, mokoko.co.kr's guides,
Maxroll's translated overhaul list, all 2026-12-23 to 12-28. Reddit could not
be read from here.
