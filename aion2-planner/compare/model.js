/* Aion 2 CP Compare: where two characters' Combat Power differs, source by source. Pure functions, no DOM; also
   runs under node (../test.js). Takes two answers of /api/aion2-lookup and the planner's model (A2K, ../kpd.js).

   Every stat is priced with the planner's Combat Power weights (A2K.tune), set once at the average of the two
   characters' Combat Power, so the same piece is worth the same on both sides and only real differences show.
   The weights are what one more point adds, so a source's own figure is rough; the difference between two
   characters of similar strength is what the page is for. What the lookup cannot see (pets, closet, owned wings,
   Pantheon, legion) lands in `rest`: the real gap minus everything counted. */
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
    'hp increase': ['con', 10], 'damage tolerance': 'tol', 'weapon damage tolerance': 'tol', 'pve damage tolerance': 'tol', 'boss damage tolerance': 'bossTol',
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
    const k = STAT[clean(name)];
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
  function sources(K, d) {
    const out = {}, slotOf = {};
    K.SLOTS.forEach((s, i) => { slotOf[s.pos[0]] = { key: s.key, name: s.name, i }; });
    const put = (src, part, label, order, cp, bits) => {
      const S = out[src] = out[src] || { cp: 0, parts: {} };
      const P = S.parts[part] = S.parts[part] || { label, order, cp: 0, bits: [] };
      P.cp += cp; S.cp += cp; if (bits) P.bits.push(...bits);
    };
    const skillsFrom = { gear: 0, arcana: 0, boards: 0 };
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
      for (const k of g.skills || []) skillsFrom.gear += k.level || 1;
    }
    // skill levels: every Active and Passive at its level today (gear lines, Arcana and board nodes are inside it)
    const stig = (d.skills || []).filter((k) => k.kind === 'stigma' && k.level > 0).sort((a, b) => b.level - a.level).slice(0, K.STIGMA_SLOTS);
    for (const k of stig) { const cp = K.skillCp('stigma', Math.min(K.STIGMA_CAP, k.level)); put('stigma', k.name, k.name, -k.level, cp, [{ t: `Level ${k.level}`, cp }]); }
    for (const k of d.skills || []) {
      if (k.kind === 'stigma' || !(k.level > 0)) continue;
      const cp = K.skillCp(k.kind, k.level);
      put(k.kind === 'passive' ? 'passive' : 'active', k.name, k.name, 0, cp, [{ t: `Level ${k.level}`, cp }]);
    }
    for (const b of d.boards || []) {
      let cp = 0, sk = 0;
      for (const n of b.nodes || []) { if (!n.o) continue; if (n.t === 'SkillLevel') sk++; else if (n.t === 'Stat') for (const e of n.e) cp += effect(K, e); }
      skillsFrom.boards += sk;
      put('boards', 'b' + b.name, b.name, b.id, cp, [{ t: `${b.open} of ${b.total} nodes`, cp }]);
    }
    const sets = {};
    for (const c of d.arcana || []) {
      const pts = c.stat ? num(c.stat.value) + num(c.stat.extra) : 0, cp = c.stat ? statCp(K, c.stat.id, pts) : 0;
      put('arcana', 'p' + c.pos, 'Card ' + (c.pos - 40), c.pos, cp, [{ t: `${c.name}: ${c.stat ? c.stat.name.replace(/\s*\[.*$/, '') + ' ' + pts : 'no stat'}`, cp }]);
      for (const k of c.skills || []) skillsFrom.arcana += k.level || 0;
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
    return { out, skillsFrom };
  }

  const ROWS = [
    ['ilvl', 'Item level', 'Base stats of each worn piece'], ['enh', 'Enhance', ''], ['amp', 'Amplify', ''], ['sync', 'Sync lines', 'Soul Binding lines'],
    ['fuse', 'Soul Fuse lines', 'The extra line on a fused piece'], ['stones', 'Manastones', 'Manastones and Soulstones'],
    ['extra', 'Runes, Amulet, Belt', ''], ['active', 'Active skill levels', 'Levels from gear lines, Arcana and boards are counted here'],
    ['passive', 'Passive skill levels', 'Levels from gear lines, Arcana and boards are counted here'], ['stigma', 'Stigma', 'The five highest'],
    ['boards', 'Daevanion stat nodes', 'Skill nodes are counted under skill levels'], ['arcana', 'Arcana', 'Pantheon points and the set; skill lines are counted under skill levels'],
    ['titles', 'Titles worn', ''], ['owned', 'Titles owned', 'A count times an average: an estimate']
  ];

  /* a, b: two lookup answers. Returns { cp, gap, rows: [{ key, name, note, a, b, d, est, parts: [{ label, a, b, d, A: bits, B: bits }] }],
     seen: { a, b, d }, rest (the gap nothing above explains), skills: { a, b } } with d = a - b, rows sorted by |d|. */
  function compare(K, a, b) {
    const cpA = a.character.cp || 0, cpB = b.character.cp || 0;
    K.tune((cpA + cpB) / 2 || 0);
    const A = sources(K, a), B = sources(K, b), rows = [];
    let sa = 0, sb = 0;
    for (const [key, name, note] of ROWS) {
      const x = A.out[key] || { cp: 0, parts: {} }, y = B.out[key] || { cp: 0, parts: {} };
      const keys = Object.keys(Object.assign({}, x.parts, y.parts));
      const parts = keys.map((k) => { const p = x.parts[k], q = y.parts[k]; return { label: (p || q).label, order: (p || q).order, a: p ? p.cp : 0, b: q ? q.cp : 0, d: (p ? p.cp : 0) - (q ? q.cp : 0), A: p ? p.bits : [], B: q ? q.bits : [] }; });
      const bySize = key === 'active' || key === 'passive';
      parts.sort((p, q) => (bySize ? Math.abs(q.d) - Math.abs(p.d) : p.order - q.order) || (p.label < q.label ? -1 : 1));
      rows.push({ key, name, note, a: x.cp, b: y.cp, d: x.cp - y.cp, est: key === 'owned', parts });
      sa += x.cp; sb += y.cp;
    }
    rows.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
    const gap = cpA - cpB;
    return { cp: (cpA + cpB) / 2, gap, rows, seen: { a: sa, b: sb, d: sa - sb }, rest: gap - (sa - sb), skills: { a: A.skillsFrom, b: B.skillsFrom } };
  }

  const api = { STAT, ROWS, TITLE_AVG, weight, statCp, stoneCp, effect, sources, compare };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2CMP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
