/**
 * tools.js — THE list of Loseii tools. Edit a tool's name, address or blurb here first.
 *
 *   window.LOSEII_TOOLS = { groups: [ { label, items: [ item, … ] }, … ] }
 *
 *   item = {
 *     name:    the tool's one name, everywhere (nav, hub card, page <title>)
 *     url:     its absolute address
 *     kind:    "profiles" | "calculator" | "market" | "community" | "recap" | "analyzer" | "planner"
 *     blurb:   one line on what it does (README, future cards)
 *     keyword: the word(s) the hub's meta description must name it by
 *     live:    true = counts toward the hub's "N live tools" pill
 *   }
 *
 * The groups are the nav's groups, in the nav's order. The LOA ON 2026 Summer and Part 2
 * Rework pages are recaps of broadcasts, not tools: they are listed (the nav and the hub
 * link them) but have live:false, so the pill does not count them.
 *
 * Other copies that must agree, all checked by `npm run check` (tools/check-tools.mjs):
 *   nav.js           its inline GROUPS (name + url). `node tools/check-tools.mjs --write`
 *                    rewrites that block from this file.
 *   index.html       one hub card per item (h3 = name, href = url), the pill's count,
 *                    and the meta description (every live item's keyword)
 *   each tool page   <title> contains the name and ends in " — Loseii"
 *                    (for tools on www.loseii.com with their own page)
 */
(function (root) {
  "use strict";
  root.LOSEII_TOOLS = {
    groups: [
      {
        label: "Lost Ark",
        items: [
          { name: "Character Profiles", url: "https://www.loseii.com/#find", kind: "profiles", keyword: "profiles",
            blurb: "Any NA or EU character: bracelet and astrogem grades and board ranks, one click into either calculator.", live: true },
          { name: "Accessory Value Calculator", url: "https://www.loseii.com/lost-ark-accessories/", kind: "calculator", keyword: "accessory",
            blurb: "Score any accessory by its real % damage gain and see what it is worth.", live: true },
          { name: "Astrogem Calculator", url: "https://www.loseii.com/loa-astrogem-calc/", kind: "calculator", keyword: "astrogem",
            blurb: "Cut / fuse / throw pipeline tables, a screenshot advisor, a grader and a leaderboard.", live: true },
          { name: "Bracelet Calculator", url: "https://www.loseii.com/loa-bracelet-calc/", kind: "calculator", keyword: "bracelet",
            blurb: "Score any T4 bracelet in % damage and get the exact lock-and-reroll play.", live: true },
          { name: "Stronghold Crafting Profit", url: "https://www.loseii.com/loa-crafting-calculator/", kind: "market", keyword: "crafting",
            blurb: "Every stronghold craft ranked by net gold, gold/hour and ROI from live prices.", live: true },
          { name: "Deal Finder", url: "https://www.loseii.com/loa-deal-finder/", kind: "market", keyword: "deal finder",
            blurb: "Market items ranked by how far they sit below a robust 14-day fair price.", live: true },
          { name: "GPD Chart", url: "https://www.loseii.com/loa-gpd/", kind: "calculator", keyword: "GPD",
            blurb: "Every progression system priced per 1% damage on one scale, support and DPS.", live: true },
          { name: "Part 2 GPD", url: "https://www.loseii.com/loa-part-2-gpd/", kind: "calculator", keyword: "Part 2 GPD",
            blurb: "Bring a character into Part 2: what it becomes, and the cheapest upgrades to each raid's Combat Power.", live: true },
          { name: "Hell Key Calculator", url: "https://www.loseii.com/loa-hell-key-calc/", kind: "calculator", keyword: "hell key",
            blurb: "Gold value of Paradise Hell keys: the middle jump, the altar, a season of keys.", live: true },
          { name: "LOA ON Bingo", url: "https://loa-on-bingo.shizukaziye.workers.dev/", kind: "community", keyword: "bingo",
            blurb: "Live multiplayer watch-party bingo for LOA ON broadcasts.", live: true },
          { name: "LOA ON 2026 Summer", url: "https://www.loseii.com/loa-on-2026-summer/", kind: "recap", keyword: "",
            blurb: "A recap of the announcements from the LOA ON 2026 Summer showcase.", live: false },
          { name: "Part 2 Rework", url: "https://www.loseii.com/loa-part-2-rework/", kind: "recap", keyword: "",
            blurb: "The November 2026 On-Air stream in English: the Part 2 growth rework and what current gear turns into.", live: false }
        ]
      },
      {
        label: "Aion 2",
        items: [
          { name: "Roster Checklist", url: "https://www.loseii.com/aion2-roster/", kind: "planner", keyword: "roster",
            blurb: "Main and alt daily/weekly checklist with per-server limits, Odyle and charge trackers, the Kina-tier counter.", live: true },
          { name: "Ranger Point Guide", url: "https://www.loseii.com/aion2-ranger-guide/", kind: "planner", keyword: "Ranger",
            blurb: "tgustafsson's AION 2 Ranger guide, mirrored with credit: every Daevanion node, skill rank, trait and stigma step by step to 45.", live: true },
          { name: "Damage Math", url: "https://www.loseii.com/aion2-damage-math/", kind: "calculator", keyword: "damage math",
            blurb: "What each damage stat is worth on your own sheet: the tested formula step by step, every stat ranked, and any upgrade in Kinah per 1% damage.", live: true },
          { name: "Genus Boards", url: "https://www.loseii.com/aion2-genus/", kind: "calculator", keyword: "genus boards",
            blurb: "The most Genus Insight damage for the fewest Soul Crystals: which lines to lock on each board, when to lock them and when to stop.", live: true },
          { name: "CP Planner", url: "https://www.loseii.com/aion2-planner/", kind: "calculator", keyword: "CP planner",
            blurb: "The cheapest way to a Combat Power target on your gear: what each Enhance level, Amplify level, Sync, stone and craft costs in Kinah and what it adds.", live: true },
          { name: "Activity Values", url: "https://www.loseii.com/aion2-activities/", kind: "calculator", keyword: "activity values",
            blurb: "What every Season 2 activity pays in Kina a minute at your Combat Power, measured against gathering: which are worth doing and what 80 Odyle Energy is worth.", live: true },
          { name: "Season 2 Growth Support", url: "https://www.loseii.com/aion2-season2-growth/", kind: "recap", keyword: "",
            blurb: "Every reward for maxing all 3 Season 2 Growth Support tracks with Premium on, and the runs it takes.", live: false }
        ]
      },
      {
        label: "League of Legends",
        items: [
          { name: "Champion Pool Coverage", url: "https://shizukaziye.github.io/lol-pool-coverage/", kind: "analyzer", keyword: "champion pool",
            blurb: "Your champion pool against the live meta: best adds, cuts and blind picks.", live: true }
        ]
      },
      {
        label: "Finance",
        items: [
          { name: "FIRE Calculator", url: "https://shizukaziye.github.io/fire-calculator/", kind: "planner", keyword: "FIRE",
            blurb: "Financial independence planner: fixed-return, historical and Monte-Carlo modes.", live: true }
        ]
      }
    ]
  };
})(typeof window !== "undefined" ? window : globalThis);
