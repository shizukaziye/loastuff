/* Aion 2 CP Compare: where two characters' Combat Power differs, source by source. Pure functions, no DOM; also
   runs under node (../test.js). Takes two answers of /api/aion2-lookup and the planner's model (A2K, ../kpd.js).

   Every stat is priced with the planner's Combat Power weights (A2K.tune), set once at the average of the two
   characters' Combat Power, so the same piece is worth the same on both sides and only real differences show.
   The weights are what one more point adds, so a source's own figure is rough; the difference between two
   characters of similar strength is what the page is for. Pets and the Pantheon are not listed by the lookup, but
   its stat totals give them away (A2K.hiddenStats). What is left unseen (closet, owned wings, pets below level 3,
   legion) lands in `rest`: the real gap minus everything counted. */
(function (root) {
  'use strict';

  /* stat name (as NC writes it on gear, stones, boards and titles) -> a key of A2K.CPL, or [key, factor] */
  const STAT = {
    'attack': 'atk', 'attack bonus': 'atk', 'pve attack': 'pveAtk', 'boss attack': 'bossAtk', 'critical hit': 'critHit',
    'accuracy': 'acc', 'accuracy bonus': 'acc', 'pve accuracy': 'acc', 'critical attack': 'flatCrit', 'front attack': 'flatPos', 'back attack': 'flatPos',
    'damage boost': 'db', 'pve damage boost': 'pveDb', 'boss damage boost': 'bossDb', 'weapon damage boost': 'wdb', 'critical damage boost': 'critDmg',
    'front attack damage boost': 'posDb', 'back attack damage boost': 'posDb', 'multi-hit chance': 'multiHit', 'combat speed': 'combatSpeed',
    'double chance': 'dbl', 'perfect chance': 'perfect', 'attack increase': 'atkInc', 'cooldown reduction': 'cdr', 'move speed': 'moveSpeed', 'penetration': 'pen',
    'might': 'might', 'precision': 'precision', 'time': 'time', 'wisdom': 'wisdom', 'destruction': 'destruction', 'death': 'death', 'illusion': 'illusion',
    'justice': 'justice', 'life': 'life', 'destiny': 'destiny', 'freedom': 'freedom', 'space': 'space',
    'defense': 'def', 'defense bonus': 'def', 'pve defense': 'pveDef', 'boss defense': 'bossDef', 'defense increase': 'defInc', 'hp': 'hp', 'mp': 'mp',
    'hp increase': ['con', 10], 'damage tolerance': 'tol', 'weapon damage tolerance': 'wTol', 'pve damage tolerance': 'tol', 'boss damage tolerance': 'bossTol',
    'critical damage tolerance': 'critTol', 'critical hit resist': 'critResist', 'evasion': 'evasion', 'evasion bonus': 'evasion', 'pve evasion': 'evasion',
    'block': 'block', 'natural hp regen': 'hpRegen', 'natural mp regen': 'mpRegen', 'restoration': 'resto', 'endurance': 'endure', 'endurance penetration': 'endurePen',
    // Sync lines the list above missed: small, but a dropped piece is full of them
    'front defense': 'frontDef', 'back defense': 'backDef', 'critical damage defense': 'critDef', 'constitution': 'con', 'dexterity': 'dex',
    'double resist': 'dblResist', 'perfect resist': 'perfectResist'
  };
  const BOOST_STONE = /damage boost$/; // a stone writes 1% as "+100"
  const SETS = { 'primal vigor': [[2, 60], [4, 150]] }; // PvE Attack at 2 and 4 cards; other sets are not read
  const TITLE_AVG = 26; // Combat Power an owned title adds on average (the planner's read of one list)
  const EXTRA = { 17: 'Belt', 22: 'Amulet', 23: 'Rune 1', 24: 'Rune 2' };
  const num = (x) => parseFloat(String(x == null ? '' : x).replace(/,/g, '')) || 0;
  const clean = (name) => String(name || '').replace(/\s*\[.*$/, '').trim().toLowerCase();

  function weight(K, name) {
    // a name this list lacks falls back to the planner's own lists (Sync lines, then boards, titles and the Belt)
    const n = clean(name), k = STAT[n] || K.LINE_KEYS[n] || K.BOARD_W[n];
    if (!k) return 0;
    return Array.isArray(k) ? (K.CPL[k[0]] || 0) * k[1] : K.CPL[k] || 0;
  }
  const statCp = (K, name, value) => weight(K, name) * num(value);
  function stoneCp(K, s) {
    const v = num(s.value);
    return weight(K, s.name) * (BOOST_STONE.test(clean(s.name)) && !/%/.test(String(s.value)) ? v / 100 : v);
  }
  function effect(K, desc) {
    const m = /^(.*?)\s*\+\s*([\d.,]+)\s*%?$/.exec(String(desc || ''));
    return m ? statCp(K, m[1], m[2]) : 0;
  }
  const short = (v) => String(v).replace(/^\+/, '');

  /* one character, source by source: { key: { cp, parts: { partKey: { label, cp, bits: [{ t, cp }] } } } } */
  function sources(K, d, withHidden) {
    const out = {}, slotOf = {};
    K.SLOTS.forEach((s, i) => { slotOf[s.pos[0]] = { key: s.key, name: s.name, i }; });
    const put = (src, part, label, order, cp, bits) => {
      const S = out[src] = out[src] || { cp: 0, parts: {} };
      const P = S.parts[part] = S.parts[part] || { label, order, cp: 0, bits: [] };
      P.cp += cp; S.cp += cp; if (bits) P.bits.push(...bits);
    };
    for (const g of d.gear || []) {
      const sl = slotOf[g.pos], x = EXTRA[g.pos];
      if (!g.main) continue;
      if (x) {
        let cp = 0; for (const m of g.main) cp += statCp(K, m.name, m.value) + statCp(K, m.name, m.extra);
        put('extra', 'p' + g.pos, x, g.pos, cp, [{ t: `${g.name} +${g.enh}`, cp }]);
        continue;
      }
      if (!sl) continue;
      let base = 0, enh = 0, amp = 0;
      for (const m of g.main) { if (m.amp) amp += statCp(K, m.name, m.extra); else { base += statCp(K, m.name, m.value); enh += statCp(K, m.name, m.extra); } }
      put('ilvl', sl.key, sl.name, sl.i, base, [{ t: `Item level ${g.ilvl}`, cp: base, name: g.name }]);
      put('enh', sl.key, sl.name, sl.i, enh, [{ t: `+${g.enh}`, cp: enh }]);
      put('amp', sl.key, sl.name, sl.i, amp, [{ t: g.amp ? `Amplify ${g.amp}` : 'None', cp: amp }]);
      const sync = [], fuse = [];
      for (const l of g.lines || []) (l.added ? fuse : sync).push({ t: `${l.name.replace(/\s*\[.*$/, '')} ${l.value}`, cp: statCp(K, l.name, l.value) });
      put('sync', sl.key, sl.name, sl.i, sync.reduce((a, b) => a + b.cp, 0), sync);
      put('fuse', sl.key, sl.name, sl.i, fuse.reduce((a, b) => a + b.cp, 0), fuse);
      const st = (g.stones || []).map((s) => ({ t: `${s.name} ${short(s.value)}`, cp: stoneCp(K, s) }));
      put('stones', sl.key, sl.name, sl.i, st.reduce((a, b) => a + b.cp, 0), st);
    }
    // Stigma: the five highest
    const stig = (d.skills || []).filter((k) => k.kind === 'stigma' && k.level > 0).sort((a, b) => b.level - a.level).slice(0, K.STIGMA_SLOTS);
    for (const k of stig) { const cp = K.skillCp('stigma', Math.min(K.STIGMA_CAP, k.level)); put('stigma', k.name, k.name, -k.level, cp, [{ t: `Level ${k.level}` + (k.nc == null ? '' : ` (typed, NC lists ${k.nc})`), cp }]); }
    // Active and Passive levels, split by where they come from. A skill's level as NC lists it already holds the
    // levels its Soul Binding lines, Arcana lines and Daevanion nodes add; the rest is trained. Each level counts
    // at the skill's average (its Combat Power / its level), so the four shares add up to the skill.
    const from = { sb: {}, ar: {}, dv: {} }, add = (m, name, n) => { m[name] = (m[name] || 0) + n; };
    for (const g of d.gear || []) if (slotOf[g.pos]) for (const k of g.skills || []) add(from.sb, k.name, k.level || 1);
    for (const c of d.arcana || []) for (const k of c.skills || []) add(from.ar, k.name, k.level || 0);
    for (const b of d.boards || []) for (const n of b.nodes || []) if (n.o && n.t === 'SkillLevel') add(from.dv, String(n.e[0] || '').replace(/\s*\+\s*\d+$/, ''), 1);
    for (const k of d.skills || []) {
      if (k.kind === 'stigma' || !(k.level > 0)) continue;
      const kind = k.kind === 'passive' ? 'passive' : 'active', cp = K.skillCp(kind, k.level), Kind = kind === 'passive' ? 'Passive' : 'Active';
      const n = { sb: from.sb[k.name] || 0, ar: from.ar[k.name] || 0, dv: from.dv[k.name] || 0 }, got = n.sb + n.ar + n.dv, f = got > k.level ? k.level / got : 1;
      for (const src of ['sb', 'ar', 'dv']) if (n[src]) put(src + Kind, k.name, k.name, 0, cp * n[src] * f / k.level, [{ t: `+${n[src]} of level ${k.level}`, cp: cp * n[src] * f / k.level }]);
      const own = Math.max(0, k.level - got);
      if (own) put(kind, k.name, k.name, 0, cp * own / k.level, [{ t: `${own} of level ${k.level}`, cp: cp * own / k.level }]);
    }
    for (const b of d.boards || []) {
      let cp = 0;
      for (const n of b.nodes || []) if (n.o && n.t === 'Stat') for (const e of n.e) cp += effect(K, e);
      put('boards', 'b' + b.name, b.name, b.id, cp, [{ t: `${b.open} of ${b.total} nodes`, cp }]);
    }
    const sets = {};
    for (const c of d.arcana || []) {
      const pts = c.stat ? num(c.stat.value) + num(c.stat.extra) : 0, cp = c.stat ? statCp(K, c.stat.id, pts) : 0;
      put('arcana', 'p' + c.pos, 'Card ' + (c.pos - 40), c.pos, cp, [{ t: `${c.name}: ${c.stat ? c.stat.name.replace(/\s*\[.*$/, '') + ' ' + pts : 'no stat'}`, cp }]);
      if (c.set) sets[c.set.name] = c.set.count;
    }
    for (const name in sets) {
      const steps = SETS[name.toLowerCase()]; let atk = 0;
      for (const [n, v] of steps || []) if (sets[name] >= n) atk = v;
      const cp = atk * (K.CPL.pveAtk || 0);
      put('arcana', 'set' + name, 'Set', 99, cp, [{ t: `${name} x${sets[name]}${steps ? '' : ' (not priced)'}`, cp }]);
    }
    const T = d.titles || {};
    for (const t of T.worn || []) { const cp = (t.equip || []).reduce((a, e) => a + effect(K, e), 0); put('titles', t.kind || t.name, t.kind || 'Title', 0, cp, [{ t: t.name, cp }]); }
    if (T.owned) put('owned', 'n', 'Titles owned', 0, T.owned * TITLE_AVG, [{ t: `${T.owned} of ${T.total}`, cp: T.owned * TITLE_AVG }]);
    // pets and the Pantheon: the part of the stat totals that nothing above explains
    const hid = withHidden ? K.hiddenStats(d) : null;
    if (hid) {
      K.PETS.forEach((p, i) => { const n = K.petCount(p, hid), cp = n * K.petCp(p); put('pets', p.fam, `${p.fam} (${p.stat})`, i, cp, [{ t: `${n} of ${p.total} at level 3`, cp }]); });
      K.PANTHEON.forEach(([k, name], i) => { const pts = hid[k] || 0, cp = pts * (K.CPL[k] || 0); put('pantheon', k, name, i, cp, [{ t: `${name} ${pts}`, cp }]); });
    }
    return { out };
  }

  /* the chart: mega categories, each a list of rows [key, name, note] */
  const LV = 'Each level counts at the skill\'s average, so a skill\'s four shares (trained, Soul Binding, Arcana, Daevanion) add up to it';
  const CATS = [
    ['gear', 'Gear', [['ilvl', 'Item level', 'Base stats of each worn piece'], ['enh', 'Enhance', ''], ['amp', 'Amplify', ''], ['stones', 'Manastones', 'Manastones and Soulstones']]],
    ['bind', 'Soul Binding', [['sync', 'Stat lines', 'Sync lines'], ['fuse', 'Soul Fuse lines', 'The extra line on a fused piece'], ['sbActive', 'Active skill lines', LV], ['sbPassive', 'Passive skill lines', LV]]],
    ['skills', 'Skills', [['active', 'Active levels trained', LV], ['passive', 'Passive levels trained', LV], ['stigma', 'Stigma', 'The five highest']]],
    ['daevanion', 'Daevanion', [['boards', 'Stat nodes', 'By board'], ['dvActive', 'Active skill nodes', LV], ['dvPassive', 'Passive skill nodes', LV]]],
    ['arcana', 'Arcana', [['arcana', 'Pantheon points and set', ''], ['arActive', 'Active skill lines', LV], ['arPassive', 'Passive skill lines', LV]]],
    ['extra', 'Runes, Amulet, Belt', [['extra', 'Runes, Amulet, Belt', '']]],
    ['titles', 'Titles', [['titles', 'Worn', ''], ['owned', 'Owned', 'A count times an average: an estimate']]],
    ['pets', 'Pets', [['pets', 'Pets at level 3', 'Counted from the Might, Dexterity, Constitution and Precision that nothing else explains: a level-3 pet gives one point and a little Critical Hit, Accuracy, Evasion or HP. Pets below level 3 are not counted']]],
    ['pantheon', 'Pantheon', [['pantheon', 'Pantheon pieces', 'Colossus, statues and artworks: the Pantheon points left once gear, boards, Arcana and titles are taken out of the character\'s totals']]]
  ];
  const BY_SIZE = { active: 1, passive: 1, sbActive: 1, sbPassive: 1, dvActive: 1, dvPassive: 1, arActive: 1, arPassive: 1 };

  /* Stigma levels typed by the reader. NC's lookup can list a leveled Stigma at level 0 while its Combat Power counts
     the real level (barkbark on Siel, 2026-12-29: about 33,000 Combat Power landed in `rest`).
     stigmaList: the Stigma a character could have slotted (leveled or equipped), as the lookup lists them.
     withStigma(d, typed): a copy of the lookup answer with those levels replaced; typed is { skill id: level }.
     A replaced skill keeps NC's level in `nc`. */
  const stigmaList = (d) => ((d && d.skills) || []).filter((k) => k.kind === 'stigma' && (k.level > 0 || k.equip));
  function withStigma(K, d, typed) {
    if (!typed || !d || !d.skills) return d;
    let hit = false;
    const skills = d.skills.map((k) => {
      if (k.kind !== 'stigma' || typed[k.id] == null) return k;
      const lv = Math.max(0, Math.min(K.STIGMA_CAP, Math.round(Number(typed[k.id]))));
      if (!isFinite(lv) || lv === (k.level || 0)) return k;
      hit = true; return Object.assign({}, k, { level: lv, nc: k.level || 0 });
    });
    return hit ? Object.assign({}, d, { skills }) : d;
  }

  /* a, b: two lookup answers. Returns { cp, gap, cats: [{ key, name, a, b, d, rows }], rows (every row, flat),
     seen: { a, b, d }, rest (the gap nothing above explains), hid (pets and Pantheon were read) } with d = a - b; cats and their rows sorted by |d|.
     A row: { key, cat, name, note, a, b, d, est, parts: [{ label, a, b, d, A: bits, B: bits }] }. */
  function compare(K, a, b) {
    const cpA = a.character.cp || 0, cpB = b.character.cp || 0;
    K.tune((cpA + cpB) / 2 || 0);
    const hid = !!(K.hiddenStats(a) && K.hiddenStats(b)); // both or neither, so one side is never counted alone
    const A = sources(K, a, hid), B = sources(K, b, hid), rows = [], cats = [];
    let sa = 0, sb = 0;
    for (const [ck, cname, list] of CATS) {
      const C = { key: ck, name: cname, a: 0, b: 0, d: 0, rows: [] };
      for (const [key, name, note] of list) {
        const x = A.out[key] || { cp: 0, parts: {} }, y = B.out[key] || { cp: 0, parts: {} };
        const keys = Object.keys(Object.assign({}, x.parts, y.parts));
        const parts = keys.map((k) => { const p = x.parts[k], q = y.parts[k]; return { label: (p || q).label, order: (p || q).order, a: p ? p.cp : 0, b: q ? q.cp : 0, d: (p ? p.cp : 0) - (q ? q.cp : 0), A: p ? p.bits : [], B: q ? q.bits : [] }; });
        parts.sort((p, q) => (BY_SIZE[key] ? Math.abs(q.d) - Math.abs(p.d) : p.order - q.order) || (p.label < q.label ? -1 : 1));
        const row = { key, cat: ck, name, note, a: x.cp, b: y.cp, d: x.cp - y.cp, est: key === 'owned', parts };
        rows.push(row); C.rows.push(row); C.a += x.cp; C.b += y.cp;
      }
      C.d = C.a - C.b; sa += C.a; sb += C.b;
      C.rows.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
      cats.push(C);
    }
    cats.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
    const gap = cpA - cpB;
    return { cp: (cpA + cpB) / 2, gap, cats, rows, hid, seen: { a: sa, b: sb, d: sa - sb }, rest: gap - (sa - sb) };
  }

  const api = { STAT, CATS, TITLE_AVG, weight, statCp, stoneCp, effect, sources, compare, stigmaList, withStigma };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2CMP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
