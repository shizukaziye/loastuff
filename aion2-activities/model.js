/* Aion 2 Activity Values (www.loseii.com/aion2-activities/): what each activity pays, in Kina a minute.
   Pure functions and tables, no DOM. Runs in the page (window.A2ACT) and under node (test.js).

   The rule: an hour of capped gathering sets the price of a minute. Everything else is measured against it, and what
   a dungeon run pays beyond its minutes is what its Odyle Energy is worth. README.md says where each number is from. */
(function (root) {
  'use strict';

  /* ---------- prices, Nezekan NA East, 2027-01-02. The page lays the chosen server's prices.json over these. ---------- */
  const PRICES = {
    log: 2497, logFine: 9999, logPure: 149999, logRadiant: 788875,
    odyle: 1997, odyleFine: 4198, odylePure: 59948, odyleRadiant: 719946,
    refining: 700, expert: 78888, artisan: 599999, ultimate: 233300,
    curse: 18888870, ego: 2700000, mind: 2000000, will: 2800000, fmind: 38000000,
    essence: 82221, amp: 175000, stoneMid: 74000, soulMid: 9000,
  };
  /* Settings a player can disagree with. Every one is an input on the page. */
  const SETTINGS = {
    fee: 12,            // market fee, %
    gold: 1500000,      // a tradable gold (Unique) piece
    goldAcc: 3000000,   // a tradable gold accessory off a field boss
    sync: 300000,       // a bound gold piece or a Sync Stone
    heroic: 1000000,    // Heroic gear: what a 1% drop chance stands for
    wings: 1000000, art: 2000000,            // dungeon wings and artwork
    artGartua: 80000000, artTop: 10000000, artLow: 6000000,   // field boss artworks
    scrap: 4000,        // one Artwork Scrap
    stoneLow: 30000,    // a Lesser Manastone or Soulstone
    enh: 15,            // an Enhance Stone
    stigma: 250000,     // a Stigma Shard: sets what Centuryroot is worth past the weekly Radiant Odyle
    ap: 10,             // an Abyss Point: a Stigma Shard at its dearest tier, 25,000
    oath: 100,          // a Season 2 Oath Coin: a Hidden Cube key is 3,000
    codex: 5500,        // a Soul Codex: 80 Phantasmal Fragments
    epic: 50000,        // a tradable Epic piece off a monster
    spirit: 888,        // a Spiritstone
    arcana: 0,          // a Unique Arcana card: bound, no price
    eventOn: true,      // the Festival Coin shop, until 2027-01-06
    silentium: 5000,    // what a shop pays, in bound Kina
    cubeWing: 1, cubeEmote: 0.1, cubeSkin: 1,   // Hidden Cube odds with a key, %: NCSOFT's disclosure for Korea
    wingLove: 800000, wingMotif: 9200000, emote: 1500000, skin: 1350000,
    crystal: 240,       // a Soul Crystal: 3,000 cost the same shop coins as one Radiant Odyle
    countBound: true,   // count bound Wrathful Ego, Mind and Will at all
    boundMat: 1250000,  // what one is worth to you: they cannot be sold, so this is not the market price
    lootRolls: 2,       // how many times an 80-energy claim rolls the loot
    kinaRate: 100,      // the server's Conquest and Transcendence Kina rate this week, %
    damageForce: false, // in the force that did the most damage to a field boss
    forceSize: 20,
    setup: 1,           // minutes between dungeon runs
    energyBuy: 2500,    // Kina for 1 Odyle Energy, bought or crafted
    gathers: 1000, golds: 1.5,
  };
  /* Minutes as played. Dungeons take theirs from TIMES by Combat Power. */
  const MINUTES = { gather: 240, kinacap: 30, ludra: 30, cube: 1, shugo: 10, shugokey: 10, shugo10: 10, ascension: 1.5, nightmare: 0.5,
    gartua: 10, kashapa: 10, kashapa1: 10, demiros: 10 };

  /* Usual clear in minutes by the group's lowest Combat Power (kisk.app, read 2027-01-02): [from, minutes]. */
  const m = (t) => { const p = t.split(':'); return +p[0] + p[1] / 60; };
  const T = (from, ...list) => list.map((t, i) => [(from + i * 10) * 1000, m(t)]);
  const TIMES = {
    cradle: T(180, '9:20', '8:41', '8:28', '7:58', '7:33', '6:47'),
    cradleHard: T(220, '9:47', '9:35', '8:53', '8:09', '7:24', '6:44', '6:07', '5:28'),
    dramata: T(180, '9:07', '8:42', '8:05', '7:50', '7:28', '6:55', '6:22'),
    dramataHard: T(220, '9:53', '9:43', '9:11', '8:29', '7:44', '6:59', '6:28', '5:51'),
    trans1: T(180, '10:27', '10:07', '9:35', '9:20', '8:46', '7:51', '6:38'),
    trans2: T(210, '12:12', '11:20', '11:00', '10:26', '9:30', '8:37'),
    trans3: T(240, '12:00', '11:10', '10:16', '9:24', '8:31', '7:47', '6:55'),
  };
  function clearTime(key, cp) {
    let t = null;
    for (const [from, min] of TIMES[key]) if (cp >= from) t = min;
    return t;
  }

  const row = (name, qty, each, how) => ({ name, qty, each, how: how || 'sold', value: 0 });
  /** A list of reward rows priced: 'sold' pays the market fee, 'bound' and 'kina' do not. */
  function price(rows, s) {
    const keep = 1 - s.fee / 100;
    for (const r of rows) r.value = r.qty * r.each * (r.how === 'sold' ? keep : 1);
    return rows;
  }
  const sum = (rows) => rows.reduce((a, r) => a + r.value, 0);

  /** 4 bound fragments and 2,500 Enhance Stones make one Amplify Stone (Unique). */
  const fragment = (p, s) => Math.max(0, (p.amp - 2500 * s.enh) / 4);

  /* ---------- reward pools ---------- */
  function conquest(p, s, hard) {
    const n = s.lootRolls;
    return price([
      row('Kina', 2, (hard ? 720000 : 570000) * s.kinaRate / 100, 'kina'),
      row('Maddened Wrathful Curse, 3.96%', n * 0.0396, p.curse),
      row('Wrathful Ego, Mind and Will, 1.49% each', n * 0.0149, p.ego + p.mind + p.will),
      row('Rampaging Fearsome Mind, 0.01%', n * 0.0001, p.fmind),
      row('Radiant Odyle, 1.49%', n * 0.0149, p.odyleRadiant),
      row('Pure Odyle, 6.39%', n * 0.0639, p.odylePure),
      row('Artisan\'s Refining Stone, 2.66%', n * 0.0266, p.artisan),
      row('Artisan\'s Ultimate Refining Stone, 2.22%', n * 0.0222, p.ultimate),
      row('Expert\'s Refining Stone, 25%', n * 0.25, p.expert),
      row('Balaur\'s Essence, 43%', n * 0.43, p.essence),
      row('Wings or artwork, 2.5%', n * 0.025, (s.wings + s.art) / 2),
      row('Heroic gear, ' + (hard ? '2%' : '1%'), n * (hard ? 0.02 : 0.01), s.heroic, 'bound'),
      row('Gold gear as Sync Stones, 15%', n * 0.15, s.sync, 'bound'),
      row('Amplify Stone Fragment, 49%', n * 0.49, fragment(p, s), 'bound'),
      row('Enhance Stones', n * 2500, s.enh, 'bound'),
      row('Silentium, sold to a shop', n * 9, s.silentium, 'bound'),
      row('Soul Codex', n * 3, s.codex, 'bound'),
      row('Bound Ego, Mind and Will, 0.5% each', n * 0.015, s.countBound ? s.boundMat : 0, 'bound'),
      row('Odyle and Fine Odyle', n, p.odyle + 0.4 * p.odyleFine),
      row('Refining Stone', n * 3, p.refining),
    ], s);
  }
  const TRANS_KINA = { trans1: 600000, trans2: 660000, trans3: 720000 };
  /** syncs and energy: this run's share of the weekly rewards at 3, 6 and 10 runs */
  function trans(p, s, stage, syncs, energy, oath, perEnergy) {
    const n = s.lootRolls;
    const rows = [
      row('Kina', 2, TRANS_KINA[stage] * s.kinaRate / 100, 'kina'),
      row('Manastone or Soulstone', n, s.stoneLow, 'bound'),
      row('Amplify Stone Fragment, 49%', n * 0.49, fragment(p, s), 'bound'),
      row('Radiant Odyle, 1.5%', n * 0.015, p.odyleRadiant),
      row('Pure Odyle, 6.5%', n * 0.065, p.odylePure),
      row('Odyle and Fine Odyle', n, p.odyle + 0.4 * p.odyleFine),
      row('Enhance Stones', n * 2000, s.enh, 'bound'),
      row('Silentium, sold to a shop', n * 7, s.silentium, 'bound'),
      row('Soul Codex', n * 3, s.codex, 'bound'),
      row('Unique Arcana cards', n * 1.5, s.arcana, 'bound'),
    ];
    if (oath) rows.push(row('Oath Coins, this run\'s share', oath, s.oath, 'bound'));
    if (syncs) rows.push(row('Sync Stones, this run\'s share', syncs, s.sync, 'bound'));
    if (energy) rows.push(row('10 Odyle Energy, this run\'s share', energy, perEnergy, 'bound'));
    return price(rows, s);
  }
  function ludra(p, s, hard) {
    const n = s.lootRolls, emw = p.ego + p.mind + p.will;
    return price([
      row('Kina', 2, 1000000, 'kina'),
      row('Wrathful Ego, Mind and Will, 10% each', n * 0.1, emw),
      row('Bound Ego, Mind and Will, 23.3% each' + (s.countBound ? '' : ' (not counted)'), n * 0.233 * 3, s.countBound ? s.boundMat : 0, 'bound'),
      row('Gold gear as Sync Stones, ' + (hard ? 2.13 : 1.15) + ' a clear', n * (hard ? 2.13 : 1.15), s.sync, 'bound'),
      row('Balaur\'s Essence', n, p.essence),
      row('Expert\'s Refining Stone, 42.9%', n * 0.429, p.expert),
      row('Artisan\'s Refining Stone, 4.29%', n * 0.0429, p.artisan),
      row('Artisan\'s Ultimate Refining Stone, 3.58%', n * 0.0358, p.ultimate),
      row('Sealed Abyssal Waves Wings, 2.5%', n * 0.025, s.wings),
      row('Artwork: Abyssal Ludra, 2.5%', n * 0.025, s.art),
      row('Lesser Manastone and Soulstone', n * 2, s.stoneLow, 'bound'),
      row('Amplify Stone Fragment', n, fragment(p, s), 'bound'),
      row('Silentium, sold to a shop', n * 9, s.silentium, 'bound'),
      row('Soul Codex', n * 3, s.codex, 'bound'),
      row('Refining Stone', n, p.refining),
    ], s);
  }
  function gather(p, s) {
    // rates are shares of all gathers, fails included; great successes lift 0.948 finds to 1.225 items a gather
    const k = s.gathers * 1.225 / 0.948;
    return price([
      row('Yggdrasil Log, 75%', k * 0.75, p.log),
      row('Fine Yggdrasil Log, 17%', k * 0.17, p.logFine),
      row('Pure Yggdrasil Log, 2.2%', k * 0.022, p.logPure),
      row('Radiant Yggdrasil Log, 0.57%', k * 0.0057, p.logRadiant),
    ], s);
  }
  /* The level 48 to 51 mobs all roll one table, and a gold drops 1 kill in 2,026. So the golds say how much of
     everything else came with them: these are the other rates over the gold rate. */
  const PER_GOLD = { refining: 13.1, expert: 3.28, artisan: 0.82, epic: 4.62, spirit: 77.5 };
  function kinacap(p, s) {
    const g = s.golds;
    return price([
      row('Bound Kina', 1, 1000000, 'kina'),
      row('Gold pieces', g, s.gold),
      row('Artisan\'s Refining Stone, 0.82 a gold', g * PER_GOLD.artisan, p.artisan),
      row('Expert\'s Refining Stone, 3.3 a gold', g * PER_GOLD.expert, p.expert),
      row('Refining Stone, 13 a gold', g * PER_GOLD.refining, p.refining),
      row('Epic gear, 4.6 a gold', g * PER_GOLD.epic, s.epic),
      row('Spiritstones, 78 a gold', g * PER_GOLD.spirit, s.spirit),
    ], s);
  }
  /* Centuryroot buys 3 Radiant Odyle a week at 250 each, then Stigma Shards at 300. Festival Coins buy, each week and
     at 10 apiece, 4 Odyle Energy (40 each), 2 Ascension Trial tickets and 2 lots of 500 Soul Crystals. Ten clears
     cover all of it with or without keys, so the first ten share it. */
  const SHUGO_FIRST = 10;
  function shugo(p, s, key, first, perEnergy, ticket) {
    const root = 75 + (key ? 60 : 0), prime = first ? 750 / SHUGO_FIRST : 0;
    const rows = [
      row('Enhance Stones', 1050 + (key ? 1800 : 0), s.enh, 'bound'),
      row('Centuryroot, as Stigma Shards', root - prime, s.stigma / 300, 'bound'),
      row('Abyss Points', 600 + (key ? 1200 : 0), s.ap, 'bound'),
      row('Odyle', 2.53, p.odyle), row('Fine Odyle', 0.84, p.odyleFine),
      row('Pure Odyle', 0.28, p.odylePure), row('Radiant Odyle', 0.09, p.odyleRadiant),
      row('Refining Stone', 2.68, p.refining), row('Expert\'s Refining Stone', 0.27, p.expert),
      row('Artisan\'s Refining Stone', 0.03, p.artisan), row('Artisan\'s Ultimate Refining Stone', 0.022, p.ultimate),
    ];
    if (key) {
      rows.push(row('Gold gear as Sync Stones, 23%', 0.23, s.sync, 'bound'), row('Soul Codex', 4.5, s.codex, 'bound'));
      rows.push(row('Seed of Detection', 0.45, 1195));
    }
    if (first) {
      rows.push(row('3 Radiant Odyle a week for Centuryroot, a tenth', 3 / SHUGO_FIRST, p.odyleRadiant, 'bound'));
      rows.push(row('Weekly goal: 60,000 Abyss Points, a tenth', 60000 / SHUGO_FIRST, s.ap, 'bound'));
      rows.push(row('Weekly goal: 600 Oath Coins, a tenth', 600 / SHUGO_FIRST, s.oath, 'bound'));
      if (s.eventOn) {
        rows.push(row('Coin shop: 160 Odyle Energy a week, a tenth', 160 / SHUGO_FIRST, perEnergy, 'bound'));
        rows.push(row('Coin shop: 2 Ascension Trial tickets, a tenth', 2 / SHUGO_FIRST, ticket, 'bound'));
        rows.push(row('Coin shop: 1,000 Soul Crystals, a tenth', 1000 / SHUGO_FIRST, s.crystal, 'bound'));
      }
    }
    return price(rows, s);
  }
  function ascension(p, s) {
    return price([
      row('Amplify Stone Fragments', 21, fragment(p, s), 'bound'),
      row('Lesser Manastones and Soulstones, 15 chests', 13.5, s.stoneLow, 'bound'),
      row('Intermediate Manastones and Soulstones', 0.75, p.stoneMid + p.soulMid, 'bound'),
      row('Enhance Stones', 10500, s.enh, 'bound'),
    ], s);
  }
  /* 14 clears a week. Weekly goals: 10 Odyle Energy and 1,240 Oath Coins for 10 clears, 1,340 for kills inside 1, 2 and
     3 minutes, 480 for 3,000 fragments. Spread over the 14. */
  const nightmare = (p, s, perEnergy) => price([
    row('400 Phantasmal Fragments, as Amplify Stone Fragments', 400 / 500, fragment(p, s), 'bound'),
    row('Weekly goals: 10 Odyle Energy, a 14th', 10 / 14, perEnergy, 'bound'),
    row('Weekly goals: 3,060 Oath Coins, a 14th', 3060 / 14, s.oath, 'bound'),
  ], s);
  const cube = (p, s, perEnergy) => price([
    row('10 Odyle Energy, 50%', 5, perEnergy, 'bound'),
    row('1,000 Soul Crystals', 1000, s.crystal, 'bound'),
    // the bundle's own table: 20-30 Odyle 40%, 5-8 Fine 30%, 1-3 Pure 25%, 1 Radiant 5%, all bound
    row('Mysterious Odyle Bundle', 1, 0.4 * 25 * p.odyle + 0.3 * 6.5 * p.odyleFine + 0.25 * 2 * p.odylePure + 0.05 * p.odyleRadiant, 'bound'),
    row('Silentium, sold to a shop', 11, s.silentium, 'bound'),
    row('Radiant Love or Golden Motif Wings, ' + s.cubeWing + '%', s.cubeWing / 100, (s.wingLove + s.wingMotif) / 2),
    row('Soul Codex', 5, s.codex, 'bound'),
    row('Helm, earring or necklace skin, ' + s.cubeSkin + '%', s.cubeSkin / 100, s.skin),
    row('Kurukuru or Techno Dance emote, ' + s.cubeEmote + '%', s.cubeEmote / 100, s.emote),
  ], s);

  /* Field boss trains. big: bosses that always drop gold and hold a 25% chance of bound gold in the chest. */
  const TRAINS = {
    gartua: { scraps: 120, big: 2, small: 0, arts: ['artGartua', 'artTop'] },
    kashapa: { scraps: 150, big: 2, small: 3, arts: ['artTop', 'artTop', 'artLow', 'artLow', 'artLow'] },
    demiros: { scraps: 120, big: 0, small: 4, arts: ['artLow', 'artLow', 'artLow', 'artLow'] },
  };
  function train(p, s, key, first) {
    const t = TRAINS[key];
    const rows = [row('Artwork Scraps', t.scraps, s.scrap, 'bound')];
    if (t.big) rows.push(row('Bound gold from the chests, 25% each', t.big * 0.25, s.sync, 'bound'));
    if (s.damageForce) {
      const art = t.arts.reduce((a, k) => a + s[k], 0);
      rows.push(row('Artworks, 25% each, 1 in ' + s.forceSize, 0.25 / s.forceSize, art));
      // ring and earrings are 25.8% of the gold a boss drops
      if (t.big) rows.push(row('Tradable gold, 1 in ' + s.forceSize, t.big / s.forceSize, 0.742 * s.gold + 0.258 * s.goldAcc));
    }
    if (s.damageForce) {
      const big = 0.467 * p.refining + 0.117 * p.expert + 0.0583 * p.artisan;
      const small = 0.389 * p.refining + 0.0972 * p.expert + 0.0486 * p.artisan + 0.607 * p.essence;
      rows.push(row('Refining stones and essence, 1 in ' + s.forceSize, 1 / s.forceSize, t.big * big + t.small * small));
    }
    if (first) {
      rows.push(row('Weekly goal for 5 bosses: Sync Stones', 7, s.sync, 'bound'));
      rows.push(row('Weekly goal for 5 bosses: Oath Coins', 2700, s.oath, 'bound'));
    }
    return price(rows, s);
  }

  /* What an activity gives that the Kina number leaves out or cannot price. Shown on its row. */
  const ALSO = {
    cradle: 'Heroic gear: Ancient Spirit weapons, Breastplate and Pauldrons. The number counts a piece as only 1M. Also Marchutan Fragments and a 1% Philosopher\'s Stone.',
    dramata: 'Heroic gear: Ancient Spirit Guard, Greaves and Helm. The number counts a piece as only 1M. Also Marchutan Fragments and a 1% Philosopher\'s Stone.',
    trans: 'Arcana cards, about 1.5 Unique and 2 Epic a claim. They are bound and have no market price.',
    ludra: 'the Abyssal Bracelet, which drops nowhere else, plus Ludra\'s Heart, Ludra weapons and Philosopher\'s Stones.',
    ascension: '30 Growth Pet Chests.',
    nightmare: 'first clears pay several times more. Spend fragments on the 2 bound Rampaging Fearsome Minds first (4,000 each).',
    cube: 'Power Shards, potions and Lucky Auras.',
    shugo: 'bound Epic and Rare gear.', shugokey: 'bound Epic and Rare gear.',
    shugo10: '2 bound Rampaging Fearsome Minds for 700 Centuryroot each, once an account. Buy those first.',
    gartua: 'progress on the Eternal Gartua artwork.',
  };
  ALSO.trans6 = ALSO.trans10 = ALSO.trans;

  /* ---------- every activity at one Combat Power ---------- */
  function evaluate(cp, prices, settings, minutes) {
    const p = Object.assign({}, PRICES, prices), s = Object.assign({}, SETTINGS, settings), own = minutes || {};
    const list = [];
    const baseRows = gather(p, s);
    const time = (id, auto) => (own[id] > 0 ? own[id] : auto);
    const base = sum(baseRows) / time('gather', MINUTES.gather);
    const add = (a) => {
      a.also = ALSO[a.id] || '';
      a.value = a.rows ? sum(a.rows) : 0;
      a.perMin = a.open ? a.value / a.min : 0;
      a.surplus = a.open ? a.value - a.min * base : 0;
      a.per80 = a.open && a.energy ? a.surplus / a.energy * 80 : null;
      list.push(a);
      return a;
    };
    /** the version of a dungeon that pays the most for its energy at this Combat Power */
    const best = (id, name, group, versions, build) => {
      let top = null;
      for (const v of versions) {
        if (cp < v.cp) continue;
        const min = time(id, v.min != null ? v.min : clearTime(v.time, cp) + s.setup), rows = build(v);
        const net = sum(rows) - min * base;
        if (!top || net > top.net) top = { v, min, rows, net };
      }
      const a = { id, name, group, energy: 80, gate: versions[0].cp, open: !!top };
      if (top) Object.assign(a, { version: top.v.name, min: top.min, rows: top.rows });
      return a;
    };
    const conq = (id, name, t) => add(Object.assign(best(id, name, 'Conquest', [
      { name: 'Conquest', cp: 180000, time: t }, { name: 'Hard', cp: 220000, time: t + 'Hard', hard: true },
    ], (v) => conquest(p, s, v.hard)), { often: 'As energy allows' }));
    const stages = [{ name: 'Stage 1', cp: 180000, time: 'trans1' }, { name: 'Stage 2', cp: 210000, time: 'trans2' }, { name: 'Stage 3', cp: 240000, time: 'trans3' }];

    const c = conq('cradle', 'Cradle of Nihility', 'cradle'), d = conq('dramata', 'Dying Dramata\'s Nest', 'dramata');
    const tx = add(Object.assign(best('trans', 'Submerged Life Temple, run 11 on', 'Transcendence', stages, (v) => trans(p, s, v.time, 0, 0, 0, 0)), { often: 'As energy allows' }));
    // Runs with no weekly limit set what energy is worth. Below 180K there is none, so energy is worth what it costs.
    const open = [c, d, tx].filter((a) => a.open);
    const perEnergy = open.length ? Math.max(0, ...open.map((a) => a.per80 / 80)) : s.energyBuy;
    // Oath Coins: 5,700 over the 3, 6 and 10 run tiers (split evenly), and 5,600 more for weekly goals the first runs meet
    for (const [id, name, syncs, en, oath, often] of [['trans6', 'Submerged Life Temple, runs 1 to 6', 8 / 6, 10 / 6, 9400 / 6, '6 a week'], ['trans10', 'Submerged Life Temple, runs 7 to 10', 1, 0, 1900 / 4, '4 a week']]) {
      add(Object.assign(best(id, name, 'Transcendence', stages, (v) => trans(p, s, v.time, syncs, en, oath, perEnergy)), { often }));
    }
    add(Object.assign(best('ludra', 'Abyssal Forge: Ludra', 'Sanctuary', [
      { name: 'Conquest', cp: 180000, min: MINUTES.ludra }, { name: 'Hard', cp: 200000, min: MINUTES.ludra, hard: true },
    ], (v) => ludra(p, s, v.hard)), { often: '1 a week' }));

    const free = (id, name, group, often, rows, gate) => add({ id, name, group, often, rows, energy: 0, gate: gate || 0, open: cp >= (gate || 0), min: time(id, MINUTES[id]) });
    free('ascension', 'Ascension Trial', 'Solo', '3 a week', ascension(p, s), 50000);
    free('nightmare', 'Nightmare', 'Solo', '2 a day', nightmare(p, s, perEnergy));
    free('cube', 'Hidden Cube', 'Field', '1 key each', cube(p, s, perEnergy));
    const ticket = Math.max(0, list.find((a) => a.id === 'ascension').surplus);
    free('shugo10', 'Shugo Festival, first 10 with a key', 'Event', s.eventOn ? '10 a week · coin shop ends Jan 6' : '10 a week', shugo(p, s, true, true, perEnergy, ticket));
    free('shugokey', 'Shugo Festival, later ones with a key', 'Event', '1 key each', shugo(p, s, true));
    free('shugo', 'Shugo Festival, later ones without', 'Event', 'Every hour', shugo(p, s, false));
    free('gartua', 'Gartua Train', 'Field bosses', 'Every respawn', train(p, s, 'gartua'));
    free('kashapa1', 'Kashapa and Dartan Train, first of the week', 'Field bosses', '1 a week', train(p, s, 'kashapa', true));
    free('kashapa', 'Kashapa and Dartan Train', 'Field bosses', 'Every respawn', train(p, s, 'kashapa'));
    free('demiros', 'Demiros Train', 'Field bosses', 'Every respawn', train(p, s, 'demiros'));
    free('kinacap', 'Kina cap', 'Hunting', 'To the cap', kinacap(p, s));
    const g = free('gather', 'Gather cap', 'Gathering', 'To the cap', baseRows);
    g.baseline = true;

    for (const a of list) a.verdict = !a.open ? 'locked' : a.baseline ? 'base' : a.perMin >= base * 1.1 ? 'do' : a.perMin >= base * 0.9 ? 'even' : 'skip';
    // Energy is limited: a run that pays clearly less for it than an unlimited Conquest run only makes sense with energy to spare.
    for (const a of list) if (a.verdict === 'do' && a.energy && a.per80 < 0.9 * perEnergy * 80) a.verdict = 'spare';
    list.sort((a, b) => b.open - a.open || b.perMin - a.perMin || a.gate - b.gate);
    // A ticket is worth what it opens, less your minutes at the gathering rate. A Shugo key adds loot, not minutes.
    const by = Object.fromEntries(list.map((a) => [a.id, a]));
    const tickets = [
      { id: 'ascension', name: 'Ascension Trial ticket', worth: by.ascension.open ? Math.max(0, by.ascension.surplus) : null },
      { id: 'e80', name: '80 Odyle Energy', worth: perEnergy * 80 },
      { id: 'e10', name: '10 Odyle Energy', worth: perEnergy * 10 },
      { id: 'cube', name: 'Hidden Cube key', worth: Math.max(0, by.cube.surplus) },
      { id: 'shugo', name: 'Shugo Festival key', worth: by.shugokey.value - by.shugo.value },
    ];
    return { base, perEnergy, derived: open.length > 0, list, tickets };
  }

  const api = { PRICES, SETTINGS, MINUTES, TIMES, TRAINS, clearTime, fragment, evaluate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.A2ACT = api;
})(this);
