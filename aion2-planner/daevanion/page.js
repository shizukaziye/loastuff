/* Aion 2 Daevanion Optimizer: the page. The board model is the planner's kpd.js (A2K); the search is optimizer.js
   (A2DV). One pool is shown at a time: Marchutan, the four stat boards (one crystal pool), or Ariel. */
(function () {
  'use strict';
  const K = window.A2K, O = window.A2DV;
  const LOOKUP = '/api/aion2-lookup', KEY = 'aion2-daevanion-v1';
  const ICONS = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/'; // NCSOFT's own asset host; the lookup names the file
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const fmt = (x) => nf.format(Math.round(x));
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); }
    return n;
  }
  const clear = (n) => { n.replaceChildren(); return n; };

  /* the pools, in the order of the tabs. `more` are crystal counts worth a button besides what exists today and
     the whole board (Marchutan: 90 once Dying Dramata's Nest opens). */
  const POOLS = [
    { key: 'marchutan', name: 'Marchutan', more: [90] },
    { key: 'stat', name: 'Stat boards', more: [] },
    { key: 'ariel', name: 'Ariel', more: [] }
  ];
  const ROUNDS = O.ROUNDS; // the planner runs the same search, so the rounds and the seed are optimizer.js's
  // short names for a cell; anything else is cut to four letters
  const SHORT = { 'attack bonus': 'ATK', 'defense bonus': 'DEF', 'critical hit': 'CRIT', 'critical hit resist': 'cRES', 'accuracy bonus': 'ACC', 'block': 'BLK', 'hp': 'HP', 'mp': 'MP',
    'hp increase': 'HP%', 'weapon damage boost': 'WDB', 'weapon damage tolerance': 'wTOL', 'endurance': 'END', 'restoration': 'RST', 'endurance penetration': 'ePEN', 'restoration penetration': 'rPEN',
    'pve attack': 'pATK', 'boss attack': 'bATK', 'pve defense': 'pDEF', 'boss defense': 'bDEF', 'pve accuracy': 'pACC', 'pve evasion': 'pEVA', 'pve damage boost': 'pDB', 'pve damage tolerance': 'pTOL',
    'boss damage boost': 'bDB', 'boss damage tolerance': 'bTOL', 'damage boost': 'DB', 'damage tolerance': 'TOL', 'critical damage boost': 'cDB', 'critical damage tolerance': 'cTOL',
    'multi-hit chance': 'MULTI', 'multi-hit resist': 'mRES', 'combat speed': 'SPD', 'double chance': 'DBL', 'perfect chance': 'PERF', 'cooldown reduction': 'CDR', 'penetration': 'PEN', 'evasion bonus': 'EVA' };
  const effName = (d) => String(d || '').replace(/\s*\+\s*[\d.,]+\s*%?$/, '').trim();
  const short = (d) => { const k = effName(d).toLowerCase(); return SHORT[k] || effName(d).slice(0, 4); };
  const initials = (s) => String(s).split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('').slice(0, 4);

  let st = { name: '', server: '1102', pool: 'marchutan', keep: false, order: false, crystals: {}, pins: {}, locks: {}, vals: {}, skw: {}, sw: {}, caps: {}, view: 'plan', one: '', custom: false, maxpts: true, smooth: false }; // sw: weight of a stat node in percent, like skw // vals: Combat Power typed over a stat node; skw: weight of a skill in percent
  let data = null;      // the lookup's answer
  let view = null;      // { pool, M, labels, S, res, ord, timer }

  function load() {
    try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* a fresh start */ }
    for (const k of ['crystals', 'pins', 'locks', 'vals', 'skw', 'sw', 'caps']) if (!st[k] || typeof st[k] !== 'object') st[k] = {};
    for (const k in st.vals) if (st.vals[k] === 0) { st.sw[k] = 0; delete st.vals[k]; } // "Useless" used to be a typed 0
    const q = new URLSearchParams(location.search);
    if (q.get('name')) st.name = q.get('name').trim().slice(0, 24);
    if (/^\d{4}$/.test(q.get('server') || '')) st.server = q.get('server');
    if (POOLS.some((p) => p.key === q.get('board'))) st.pool = q.get('board');
    if (q.get('crystals') >= 0 && q.get('crystals') !== null && q.get('crystals') !== '') st.urlCrystals = Math.round(Number(q.get('crystals')));
    return q.has('name');
  }
  function keepState() {
    const s = Object.assign({}, st); delete s.urlCrystals;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ }
    const q = new URLSearchParams(); if (st.name) { q.set('server', st.server); q.set('name', st.name); q.set('board', st.pool); }
    history.replaceState(null, '', location.pathname + (st.name ? '?' + q.toString() : ''));
  }
  function fillServers(servers) {
    const sel = clear($('server')), groups = {}, want = st.server;
    for (const sid of Object.keys(servers).sort()) { const s = servers[sid]; (groups[s.region] = groups[s.region] || []).push([sid, s]); }
    for (const r of ['NAE', 'NAW', 'EU', 'LA', 'AS']) if (groups[r]) sel.append(h('optgroup', { label: r }, groups[r].map(([sid, s]) => h('option', { value: sid }, `${s.name} (${s.faction})`))));
    if (![...sel.options].some((o) => o.value === want)) sel.append(h('option', { value: want }, want === '1102' ? 'Nezekan' : 'Server ' + want));
    sel.value = want;
  }
  function note(text, bad) { const n = $('note'); n.textContent = text || ''; n.className = 'dv-note' + (bad ? ' bad' : ''); }

  async function run() {
    st.name = $('name').value.trim(); st.server = $('server').value;
    if (!st.name) { note('Type a character name.', true); return; }
    keepState(); $('go').disabled = true; note('Reading the boards…');
    try {
      const r = await fetch(`${LOOKUP}?server=${encodeURIComponent(st.server)}&name=${encodeURIComponent(st.name)}`);
      let d = null; try { d = await r.json(); } catch (e) { d = null; }
      if (!d || !d.ok) throw new Error((d && d.error) || `The lookup did not answer for ${st.name}.`);
      data = d; note(''); show();
    } catch (e) { note(e.message, true); }
    $('go').disabled = false;
  }

  /* ---------- one pool ---------- */
  const charKey = () => `${st.server}/${data.character.name.toLowerCase()}`;
  const pinKey = (pool) => charKey() + '/' + pool;
  const nodeKey = (n) => n.board + ':' + n.id;
  function pins(pool) { return st.pins[pinKey(pool)] || {}; }
  function setPin(pool, n, v) {
    const k = pinKey(pool), p = st.pins[k] = st.pins[k] || {};
    if (v) p[nodeKey(n)] = v; else delete p[nodeKey(n)];
    if (!Object.keys(p).length) delete st.pins[k];
  }
  /* a skill locked to a number of this pool's nodes (`st.locks`, per character and pool: { skill: count }) */
  function locks(pool) { return st.locks[pinKey(pool)] || {}; }
  function setLock(pool, skill, n) {
    const k = pinKey(pool), p = st.locks[k] = st.locks[k] || {};
    if (n == null) delete p[skill]; else p[skill] = n;
    if (!Object.keys(p).length) delete st.locks[k];
  }
  function poolOf(key) { return POOLS.find((p) => p.key === key); }
  function has(key) { return K.boardIds(data.boards, key).some((id) => (data.boards.find((b) => b.id === id) || {}).nodes); }

  const typed = (label) => { const x = st.vals[label]; return x !== null && x !== '' && x >= 0 ? Number(x) : null; };
  const pct = (map, k) => { const x = map[k]; return x !== null && x !== '' && x >= 0 ? Number(x) : 100; };
  const weight = (skill) => pct(st.skw, skill) / 100;
  /* the four priorities: a weight in percent on what the planner says a node is worth */
  const PRIO = [[0, 'Zero'], [50, 'Low'], [100, 'Mid'], [150, 'High']];
  const prioName = (w) => { const p = PRIO.find((x) => x[0] === Math.round(w)); return p ? p[1] : Math.round(w) + '%'; };
  function iconOf(skill) { const f = data && data.icons && data.icons[skill]; return f && /^[\w.-]+\.png$/.test(f) ? ICONS + f : null; }
  function icon(skill, cls) { // the skill's picture; if it does not load, the letters under it stay
    const src = iconOf(skill); if (!src) return null;
    return h('img', { class: cls || 'ic', src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() });
  }

  /* A skill level's Combat Power, with the jumps spread out when "smooth" is on: an Active's extra at levels 12, 16
     and 20 is shared by the four levels that lead to it, so a node is not worth five times more for landing on 12
     than on 11 or 13. The total to each of those levels is the same either way. */
  function stepOf(kind, n) {
    if (!st.smooth) return K.skillStep(kind, n);
    for (let bp = n; bp <= n + 3; bp++) { const x = K.skillStep(kind, bp) - K.skillStep(kind, bp + 1); if (x > 0) return K.skillStep(kind, n) - (bp === n ? x : 0) + x / 4; }
    return K.skillStep(kind, n);
  }
  const KX = Object.assign(Object.create(K), { skillStep: stepOf }); // what the search is handed: the planner's model, with this level curve
  const CAPPED = /accuracy|^(pv[ep] )?critical hit$/i; // the stats a cap can be put on
  /* the caps the page starts from: a boss with 1,250 Critical Hit Resist, where 1,750 Critical Hit is the 50% most a
     hit can crit at (Shizu, 2026-12-22); Accuracy 1,250 is the same boss number, read as the point past which more
     Accuracy does nothing */
  const CAP0 = { 'critical hit': 1750, 'accuracy bonus': 1250, 'pve accuracy': 1250 };
  function build(key) {
    K.tune(data.character.cp);
    const M = K.boardModel(data.boards, data.skills, K.boardIds(data.boards, key));
    // every kind of stat node once, with the planner's Combat Power for it and the one typed over it
    const labels = new Map(), skills = new Map();
    let own = false;
    for (const n of M.nodes) {
      n.stat0 = n.fix = n.stat;
      if (n.start) continue;
      if (n.skill) {
        let S = skills.get(n.skill); if (!S) skills.set(n.skill, S = { name: n.skill, kind: M.kindOf[n.skill], cost: n.cost, count: 0, open: 0 });
        S.count++; if (n.was) S.open++;
        continue;
      }
      const t = typed(n.label);
      let L = labels.get(n.label); if (!L) labels.set(n.label, L = { label: n.label, cost: n.cost, base: n.stat, guess: n.guess, count: 0, open: 0 });
      L.count++; if (n.was) L.open++;
      if (t !== null) n.stat = t;
      n.fix = n.stat; // the planner's Combat Power for the node, or the number typed over it: what "real" counts
      const w = pct(st.sw, n.label); if (w !== 100) { n.stat *= w / 100; own = true; }
      L.w = w;
    }
    // a skill's weight scales every level this pool adds to it. `value` is what the search climbs (the adjusted
    // score); `real` is the Combat Power of the same board with every priority at Mid and no cap.
    M.skillW = {}; for (const k in M.lv0) { M.skillW[k] = weight(k); if (M.skillW[k] !== 1) own = true; }
    /* Skill points: a skill's level less this pool's nodes, less what gear and Arcana lines add, is what skill points
       (and anything the lookup does not list) gave it. With "maxed skill points" on, a skill short of level 10 from
       points is priced as if it had them, so the plan does not change when the points are spent. `lv00` keeps the
       levels as they are today, for the real Combat Power. */
    if (O.skillPoints(M, O.extraLevels(data.gear, data.arcana), st.maxpts)) own = true; // shared with the planner (optimizer.js)
    if (st.smooth && Object.keys(M.lv0).length) own = true;
    const sum = (s, mine) => {
      let t = 0;
      for (const n of M.nodes) if (s.open[n.i] && !n.skill) t += mine ? n.stat : n.fix;
      for (const k in s.cnt) {
        if (!mine) { t += K.skillCp(M.kindOf[k], M.lv00[k] + s.cnt[k]) - K.skillCp(M.kindOf[k], M.lv00[k]); continue; }
        for (let j = 1; j <= s.cnt[k]; j++) t += M.skillW[k] * stepOf(M.kindOf[k], M.lv0[k] + j);
      }
      return t;
    };
    /* Caps: a stat that stops counting past a number (Accuracy, Critical Hit). You type what the character sheet
       shows and the number you want; the board's nodes of that stat then count only up to it, and are worth nothing
       past it. A capped stat goes to the search as a group priced by how many of its nodes are open. A node with two
       capped stats sits in the first one's group; its other stat counts in full, or not at all when already past its cap. */
    const caps = new Map();
    for (const n of M.nodes) {
      if (n.start || n.skill) continue;
      for (const d of n.label.split(', ')) {
        const m = /^(.*?)\s*\+\s*([\d.,]+)$/.exec(d); if (!m || !CAPPED.test(m[1])) continue;
        let C = caps.get(m[1]); if (!C) caps.set(m[1], C = { name: m[1], amt: Number(m[2].replace(/,/g, '')), same: true, nodes: [], count: 0, open: 0 });
        const amt = Number(m[2].replace(/,/g, '')); if (amt !== C.amt) C.same = false;
        const whole = K.effectCp(d).cp;
        C.nodes.push({ n, part: n.stat0 > 0 ? n.stat * whole / n.stat0 : 0 }); C.count++; if (n.was) C.open++;
      }
    }
    M.groups = [];
    for (const C of caps.values()) {
      const c = st.caps[charKey() + '/' + C.name] || {}, capV = c.cap != null && c.cap !== '' ? c.cap : CAP0[C.name.toLowerCase()];
      const have = Number(c.have), cap = Number(capV);
      C.have = c.have; C.cap = capV; C.own = c.cap != null && c.cap !== ''; C.on = c.have !== '' && c.have != null && capV != null && have >= 0 && cap >= 0 && C.same;
      if (!C.on) continue;
      own = true;
      const g = { name: 'cap:' + C.name, idx: [], steps: [0], cap: C }; let ppt = 0, mine = 0;
      for (const x of C.nodes) {
        if (x.n.grp != null) { if (have >= cap) x.n.stat -= x.part; continue; }
        x.n.grp = M.groups.length; x.n.stat -= x.part; g.idx.push(x.n.i); ppt = ppt || x.part / C.amt; if (x.n.was) mine++;
      }
      const base = have - mine * C.amt; // the stat with none of this group's nodes open
      for (let j = 1; j <= g.idx.length; j++) g.steps.push(ppt * (Math.min(base + j * C.amt, cap) - Math.min(base + (j - 1) * C.amt, cap)));
      g.cum = [0]; for (let j = 1; j < g.steps.length; j++) g.cum.push(g.cum[j - 1] + g.steps[j]);
      M.groups.push(g);
    }
    const capped = (s) => { let t = 0; for (const g of M.groups) { let c = 0; for (const i of g.idx) if (s.open[i]) c++; t += g.cum[c]; } return t; };
    M.value = (s) => sum(s, true) + capped(s); M.real = (s) => sum(s, false); M.own = own;
    return { M, labels, skills, caps };
  }
  function budget(key, M) {
    const now = M.now().spent;
    if (st.urlCrystals >= 0) { st.crystals[charKey() + '/' + key] = st.urlCrystals; delete st.urlCrystals; }
    const own = st.crystals[charKey() + '/' + key];
    return own >= 0 && own !== null ? own : Math.max(K.CRYSTALS[key] || 0, now);
  }

  function show() {
    if (!data) return;
    const c = data.character;
    clear($('who')).append(h('b', { text: c.name }), ` ${[c.className, c.serverName].filter(Boolean).join(' · ')} · `, h('span', { class: 'num', text: fmt(c.cp) }), ' Combat Power');
    document.title = `${c.name} — Aion 2 Daevanion Optimizer — Loseii`;
    if (!has(st.pool)) st.pool = (POOLS.find((p) => has(p.key)) || POOLS[0]).key;
    const tabs = clear($('tabs'));
    for (const p of POOLS) tabs.append(h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': p.key === st.pool ? 'true' : 'false', disabled: !has(p.key),
      title: has(p.key) ? null : 'Not on this character', onclick: () => { st.pool = p.key; keepState(); show(); } }, p.name));
    $('out').hidden = false;
    start();
  }

  /* build the pool, start the search, and draw as it improves */
  function start() {
    if (view && view.timer) clearTimeout(view.timer);
    const key = st.pool;
    if (!has(key)) { view = null; clear($('maps')); clear($('facts')); $('run').textContent = `${poolOf(key).name} is not on this character yet.`; return; }
    const { M, labels, skills, caps } = build(key), B = budget(key, M), pin = pins(key), must = [], ban = [];
    for (const n of M.nodes) { const p = pin[nodeKey(n)]; if (p === 'must') must.push(n.i); else if (p === 'ban') ban.push(n.i); }
    const count = {}, lk = locks(key);
    for (const k in lk) if (skills.has(k) && lk[k] >= 0) count[k] = Math.min(lk[k], skills.get(k).count);
    const S = O.search(KX, M, B, { keep: st.keep, must, ban, count, seed: O.SEED });
    view = { pool: key, M, labels, skills, caps, S, B, res: S.result(), ord: null, timer: null, pin, done: false, stale: false, next: null };
    $('crystals').value = B; $('reset').checked = !st.keep; $('order').checked = !!st.order;
    $('unpin').hidden = !Object.keys(pin).length;
    const v = view, total = ROUNDS[key] || 2400;
    const tick = () => {
      if (view !== v) return;
      const t0 = Date.now(); let better = false;
      while (Date.now() - t0 < 30 && v.S.result().rounds < total) { const before = v.S.result().rounds; better = v.S.step(60) || better; if (v.S.result().rounds === before) { v.done = true; break; } }
      if (v.S.result().rounds >= total || v.done) { const p = v.S.polish(30); better = p.better || better; v.done = p.done; }
      const r = v.S.result();
      if (better || v.done) { v.res = r; v.ord = null; draw(); } else status();
      if (!v.done) v.timer = setTimeout(tick, 0);
    };
    draw(); drawWeights();
    v.timer = setTimeout(tick, 0);
  }
  function status() {
    const v = view; if (!v) return;
    $('run').textContent = v.stale ? 'Settings changed since this plan. Press Calculate when you are ready.' : v.done ? '' : `Searching… ${Math.min(99, Math.round(v.S.result().rounds / (ROUNDS[v.pool] || 2400) * 100))}%`;
    $('run').className = 'dv-run' + (v.stale ? ' stale' : '');
    $('calc').className = 'btn go' + (v.stale ? ' hot' : ''); $('calc').disabled = !v.stale && !v.done;
    $('maps').classList.toggle('stale', !!v.stale);
  }
  /* A setting changed (a priority, a cap, the crystals, a pin): nothing is searched until Calculate is pressed. The
     plan on the screen stays, marked as old, and the tables show the new settings. */
  function changed() {
    keepState();
    const v = view; if (!v || !data) return;
    if (v.timer) { clearTimeout(v.timer); v.timer = null; }
    v.stale = true; v.done = true; v.pin = pins(v.pool); v.next = build(v.pool);
    $('unpin').hidden = !Object.keys(v.pin).length;
    draw(); drawWeights();
  }

  function cellLabel(n) {
    if (n.start) return '';
    if (n.skill) return initials(n.skill);
    return n.label.split(', ').map(short).join('+');
  }
  function describe(n, v) {
    if (n.start) return 'Start';
    const now = v.M.now(), open = v.res.open[n.i];
    const w = n.skill ? v.M.skillW[n.skill] : 1;
    const cpv = n.skill ? K.skillStep(v.M.kindOf[n.skill], v.M.lv00[n.skill] + (now.cnt[n.skill] || 0) + 1) : n.fix, pw = n.skill ? w * 100 : pct(st.sw, n.label); let capNote = '';
    if (n.grp != null) { const g = v.M.groups[n.grp]; let c = 0; for (const i of g.idx) if (now.open[i]) c++; const step = g.steps[n.was ? c : c + 1] || 0; capNote = step < 0.05 ? ` · ${g.cap.name} is past your cap` : ` · ${g.cap.name} capped`; }
    const what = n.was && open ? 'open, keep' : n.was ? 'close it' : open ? 'open it' : 'leave closed';
    const pin = v.pin[nodeKey(n)], lk = n.skill ? locks(v.pool)[n.skill] : null;
    return `${n.label} · ${n.cost} crystal${n.cost > 1 ? 's' : ''} · ${n.skill && n.was ? 'skill level' : '+' + fmt(cpv) + ' Combat Power'}${n.guess ? ' (a guess)' : ''}${capNote}${pw !== 100 ? ` · ${prioName(pw)} priority` : ''} · ${what}${pin === 'must' ? ' · pinned: always open' : pin === 'ban' ? ' · pinned: never open' : ''}${lk != null ? ` · ${n.skill} locked at ${lk} node${lk === 1 ? '' : 's'}` : ''}`;
  }
  const HINT = 'Point at a node to read it. Click one to pin it: always open, then never open, then back.';
  const GRADE = { Common: 'g1', Rare: 'g2', Legend: 'g3', Unique: 'g4' };
  const VIEWS = [['plan', 'Plan', 'What is open, what to open and what to close'], ['open', 'To open', 'Only the nodes to open, without the red ones to close'], ['diff', 'Changes only', 'Only what changes; the rest is faded'],
    ['after', 'New board', 'The board once the plan is done'], ['now', 'Board now', 'The board as it is today']];

  function draw() {
    const v = view; if (!v) return;
    const M = v.M, r = v.res, now = M.now();
    if (st.order && !v.ord) { v.ord = {}; O.order(KX, M, r).forEach((i, k) => { v.ord[i] = k + 1; }); }
    // the numbers
    const facts = clear($('facts'));
    const fact = (k, val, s, on) => facts.append(h('div', { class: 'fact' + (on ? ' on' : '') }, h('span', { class: 'k', text: k }), h('b', { text: val }), h('span', { class: 's', text: s })));
    const signed = (x) => (x >= 0.5 ? '+' : x <= -0.5 ? '−' : '') + (Math.abs(x) >= 0.5 ? fmt(Math.abs(x)) : 'no gain');
    const real0 = M.real(now), real = M.real(M.state(r.open)) - real0; // Combat Power by the planner's numbers, whatever the weights
    fact('Open now', '+' + fmt(real0), `${fmt(now.spent)} of ${fmt(M.total)} crystals`);
    fact(`Best at ${fmt(r.budget)} crystals`, signed(real), `${fmt(r.spent)} spent · ${fmt(data.character.cp)} → ${fmt(data.character.cp + real)}`, real >= 0.5);
    if (M.own) fact('Adjusted score', signed(r.gain), 'what the search went by: your priorities, caps and skill settings');
    fact('Change', `open ${r.take.length}`, r.drop.length ? `close ${r.drop.length} · reset ${fmt(r.drop.length * 500)} Kinah` : 'nothing to close');
    const all = M.real(M.state(M.nodes.map(() => true)));
    fact('Every node', '+' + fmt(all - real0), `${fmt(M.total - now.spent)} more crystals`);
    status();
    // crystal buttons
    const pool = poolOf(v.pool), quick = clear($('quick'));
    const counts = [...new Set([now.spent, K.CRYSTALS[v.pool] || 0, ...pool.more, M.total].filter((x) => x > 0))].sort((a, b) => a - b);
    const Bshow = v.stale ? budget(v.pool, M) : v.B; $('crystals').value = Bshow;
    for (const n of counts) quick.append(h('button', { type: 'button', class: 'btn sm' + (n === Bshow ? ' on' : ''), title: n === now.spent ? 'What is spent now' : n === M.total ? 'The whole board' : n === K.CRYSTALS[v.pool] ? 'What the game hands out today' : null,
      onclick: () => setCrystals(n) }, fmt(n)));
    // the boards
    // which boards, and how: the plan, or one side of it
    const names = M.ids.map((id) => (M.nodes.find((n) => n.board === id) || {}).boardName).filter(Boolean);
    if (names.indexOf(st.one) < 0) st.one = '';
    const sub = clear($('sub')); sub.hidden = names.length < 2;
    if (names.length > 1) for (const nm of [''].concat(names)) sub.append(h('button', { type: 'button', class: 'tab', 'aria-pressed': st.one === nm ? 'true' : 'false', onclick: () => { st.one = nm; keepState(); draw(); } }, nm || 'All ' + names.length));
    if (!VIEWS.some((x) => x[0] === st.view)) st.view = 'plan';
    const views = clear($('views'));
    views.append(h('span', { class: 'k', text: 'Show' }), ...VIEWS.map((x) => h('button', { type: 'button', class: 'tab', title: x[2], 'aria-pressed': st.view === x[0] ? 'true' : 'false', onclick: () => { st.view = x[0]; keepState(); draw(); } }, x[1])));
    const mode = st.view, ids = M.ids.filter((id) => !st.one || (M.nodes.find((n) => n.board === id) || {}).boardName === st.one);
    const maps = clear($('maps')); maps.className = 'maps n' + ids.length + ' v-' + mode + (v.stale ? ' stale' : '');
    for (const id of ids) {
      const ns = M.nodes.filter((n) => n.board === id); if (!ns.length) continue;
      const r0 = Math.min(...ns.map((n) => n.r)), c0 = Math.min(...ns.map((n) => n.c)), cols = Math.max(...ns.map((n) => n.c)) - c0 + 1;
      const grid = h('div', { class: 'map', style: `--cols:${cols}` });
      let was = 0, to = 0, tot = 0, take = 0, drop = 0;
      for (const n of ns) {
        const open = r.open[n.i], pin = v.pin[nodeKey(n)];
        if (!n.start) { tot += n.cost; if (n.was) was += n.cost; if (open) to += n.cost; if (open && !n.was) take++; if (!open && n.was) drop++; }
        let on = n.was && open, drp = n.was && !open, tk = !n.was && open;
        if (mode === 'after') { on = open; drp = tk = false; } else if (mode === 'now') { on = n.was; drp = tk = false; } else if (mode === 'open') { on = n.was; drp = false; }
        const cls = 'cell ' + (n.start ? 'start' : (GRADE[n.grade] || 'g1') + (on ? ' on' : '') + (drp ? ' drop' : '') + (tk ? ' take' : '') + (n.skill ? ' sk' : '') + (n.skill && weight(n.skill) === 0 ? ' nil' : '') + (pin ? ' pin-' + pin : ''));
        const text = st.order && v.ord && v.ord[n.i] ? String(v.ord[n.i]) : cellLabel(n);
        const tip = describe(n, v);
        const cell = h(n.start ? 'span' : 'button', { class: cls + (text.length > 5 ? ' long' : ''), type: n.start ? null : 'button', style: `grid-row:${n.r - r0 + 1};grid-column:${n.c - c0 + 1}`, title: tip, 'aria-label': tip,
          onmouseenter: () => { $('hover').textContent = tip; }, onfocus: () => { $('hover').textContent = tip; },
          onclick: n.start ? null : () => { const p = v.pin[nodeKey(n)]; setPin(v.pool, n, !p ? 'must' : p === 'must' ? 'ban' : null); changed(); $('hover').textContent = describe(n, view); } },
          n.skill && iconOf(n.skill) ? [h('span', { class: 'tx', text: cellLabel(n) }), icon(n.skill), st.order && v.ord && v.ord[n.i] ? h('span', { class: 'no', text: v.ord[n.i] }) : null] : text);
        grid.append(cell);
      }
      maps.append(h('figure', { class: 'mapbox' }, h('figcaption', null, h('b', { text: ns[0].boardName }), h('span', { text: ` ${was} → ${to} of ${tot} crystals · open ${take}${drop ? ', close ' + drop : ''}` })), grid));
    }
    if (!$('hover').textContent) $('hover').textContent = HINT;
    track();
    const lg = clear($('legend'));
    if (mode === 'after' || mode === 'now') lg.append(h('i', { class: 'cell g1 on' }), 'open', h('i', { class: 'cell g1' }), 'closed', h('span', { class: 'dim', text: mode === 'now' ? ' · the board as it is today' : ' · the board once the plan is done' }));
    else if (mode === 'open') lg.append(h('i', { class: 'cell g1 on' }), 'open now', h('i', { class: 'cell g1 take' }), 'open it', h('i', { class: 'cell g1' }), 'closed', h('span', { class: 'dim', text: ' · the nodes to close are not marked here' }));
    else if (mode === 'diff') lg.append(h('i', { class: 'cell g1 take' }), 'open it', h('i', { class: 'cell g1 on drop' }), 'close it', h('span', { class: 'dim', text: ' · everything that stays as it is is faded' }));
    else lg.append(h('i', { class: 'cell g1 on' }), 'open, keep', h('i', { class: 'cell g1 take' }), 'open it', h('i', { class: 'cell g1 on drop' }), 'close it', h('i', { class: 'cell g1' }), 'leave closed',
      h('i', { class: 'cell g1 pin-must take' }), 'pinned open', h('i', { class: 'cell g1 pin-ban' }), 'pinned closed',
      h('span', { class: 'dim', text: ' · edge: grey stat, green Passive, blue Active, orange core · round = skill level, greyed while closed' }));
    // what the plan adds, stat by stat
    const tb = clear($('sum').tBodies[0]);
    const tally = (nodes) => {
      const by = new Map();
      for (const n of nodes) {
        if (n.skill) { const k = n.skill + ' level'; const e = by.get(k) || { v: 0, n: 0, pct: '' }; e.v += 1; e.n++; by.set(k, e); continue; }
        for (const d of n.label.split(', ')) { const m = /^(.*?)\s*\+\s*([\d.,]+)\s*(%?)$/.exec(d); if (!m) continue; const e = by.get(m[1]) || { v: 0, n: 0, pct: m[3] }; e.v += Number(m[2].replace(/,/g, '')); e.n++; by.set(m[1], e); }
      }
      return [...by.entries()].sort((a, b) => b[1].n - a[1].n);
    };
    const chips = (nodes, sign) => h('span', { class: 'chips' }, tally(nodes).map(([k, e]) => h('span', { class: 'chip', text: `${k} ${sign}${Math.round(e.v * 100) / 100}${e.pct}` })));
    if (r.take.length) tb.append(h('tr', null, h('th', { text: 'Open' }), h('td', null, chips(r.take, '+'))));
    if (r.drop.length) tb.append(h('tr', null, h('th', { text: 'Close' }), h('td', null, chips(r.drop, '−'))));
    if (r.missed.length) tb.append(h('tr', null, h('th', { text: 'Out of reach' }), h('td', null, `${r.missed.length} pinned node${r.missed.length > 1 ? 's' : ''} cannot be joined to the start with these crystals`)));
    $('foot').textContent = 'The route chases Combat Power, at your priorities and caps. It is the best one a search found: checked against an exact solver it matched the proven best on Marchutan at 45 crystals, but it is not a proof. '
      + (v.pool === 'marchutan' ? 'On Marchutan, HP increase is a guess, and Endurance, Restoration and their Penetrations count as 0 Combat Power.' : v.pool === 'stat' ? 'The four boards share one pool of crystals.' : '');
  }

  /* The weights, to change: a percent on each skill (0 = useless) and the Combat Power of each kind of stat node.
     Drawn once a search starts, not as it improves, so a box being typed in is never redrawn under the cursor. */
  /* the tracker: how many levels the plan gives each skill (the skills table's "From boards" and "Plan adds") */
  function track() {
    const v = view; if (!v) return;
    const cnt = v.M.state(v.res.open).cnt, now = v.M.now().cnt; let up = 0, down = 0;
    for (const td of document.querySelectorAll('#skills [data-add]')) {
      const k = td.getAttribute('data-add'), a = now[k] || 0, b = cnt[k] || 0, S = v.skills.get(k); if (!S) continue;
      const bd = document.querySelector(`#skills [data-bd="${CSS.escape(k)}"]`); if (bd) bd.textContent = a === b ? `${a} / ${S.count}` : `${a} → ${b} / ${S.count}`;
      td.textContent = v.stale ? '…' : b > a ? '+' + (b - a) : b < a ? '−' + (a - b) : '·'; td.className = 'r num' + (v.stale ? ' dim' : b > a ? ' up' : b < a ? ' down' : ' dim');
      if (b > a) up += b - a; else down += a - b;
    }
    // a lock the plan could not keep: open nodes that no reset holds, or nodes the crystals do not reach
    const off = v.stale ? [] : (v.res.locks || []).filter((L) => L.got !== L.want).map((L) => `${L.skill} is locked at ${L.want} but the plan holds ${L.got}: ${L.got > L.want ? 'Allow reset is off, so its open nodes stay' : 'the crystals do not reach more'}.`);
    $('trackNote').textContent = !v.skills.size ? '' : v.stale ? 'Press Calculate to see the levels the new plan gives.' : `This plan adds ${up} skill level${up === 1 ? '' : 's'}${down ? ` and gives up ${down}` : ''}.${off.length ? ' ' + off.join(' ') : ''}`;
    $('trackNote').classList.toggle('warn', off.length > 0);
  }
  function drawWeights() {
    const v = view; if (!v) return;
    const W = v.next || v, custom = !!st.custom; // the tables follow the settings, even while the plan is an older one
    $('custom').checked = custom; $('maxpts').checked = !!st.maxpts; $('smooth').checked = !!st.smooth;
    /* Zero, Low, Mid, High; with custom weights on, a percent box beside them */
    const prio = (map, key, label) => {
      const w = pct(map, key), set = (x) => { if (x === 100) delete map[key]; else map[key] = x; changed(); };
      return h('span', { class: 'prio' }, PRIO.map(([x, nm]) => h('button', { type: 'button', class: 'pb p' + x, 'aria-pressed': w === x ? 'true' : 'false', title: `${nm} priority: ${x}% of its Combat Power`, 'aria-label': `${nm} priority for ${label}`, onclick: () => set(x) }, nm)),
        custom ? h('input', { type: 'number', min: 0, max: 999, step: 5, value: Math.round(w), 'aria-label': 'Weight of ' + label + ' in percent', class: PRIO.some((q) => q[0] === w) ? null : 'typed',
          onchange: (e) => { const x = e.target.value.trim(); set(x === '' || !(Number(x) >= 0) ? 100 : Math.min(999, Number(x))); } }) : PRIO.some((q) => q[0] === w) ? null : h('span', { class: 'dim', text: ' ' + Math.round(w) + '%' }));
    };
    // skills
    const sk = [...W.skills.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'active' ? -1 : 1));
    $('skBox').hidden = !sk.length;
    clear($('skills').tHead).append(h('tr', null, h('th', { text: 'Skill' }), h('th', { text: 'Kind' }), h('th', { class: 'r', text: 'Level' }), h('th', { class: 'r', text: 'From boards' }), h('th', { class: 'r', text: 'Plan adds' }), h('th', { class: 'r', text: 'Next level' }), h('th', { text: custom ? 'Priority and weight %' : 'Priority' }),
      h('th', { title: 'Hold a skill at an exact number of this board\'s nodes. Any leaves it to the search.', text: 'Lock nodes' })));
    /* Any, 0, 1, ... up to the skill's nodes in this pool: the plan then opens exactly that many of them */
    const lk = locks(v.pool), lockBtns = (S) => {
      const cur = lk[S.name] != null ? Math.min(lk[S.name], S.count) : null, set = (n) => { setLock(v.pool, S.name, n); changed(); };
      return h('span', { class: 'prio lk' }, h('button', { type: 'button', class: 'pb', 'aria-pressed': cur == null ? 'true' : 'false', title: 'Let the search decide how many nodes to open', 'aria-label': `No lock on ${S.name}`, onclick: () => set(null) }, 'Any'),
        Array.from({ length: S.count + 1 }, (_, n) => h('button', { type: 'button', class: 'pb n', 'aria-pressed': cur === n ? 'true' : 'false', title: `Open exactly ${n} of the ${S.count} ${S.name} node${S.count === 1 ? '' : 's'} here`, 'aria-label': `Lock ${S.name} at ${n} node${n === 1 ? '' : 's'}`, onclick: () => set(n) }, n)));
    };
    const sb = clear($('skills').tBodies[0]), now = W.M.now();
    for (const S of sk) {
      const w = weight(S.name), lv = W.M.lv00[S.name] + (now.cnt[S.name] || 0), next = S.open < S.count ? K.skillStep(S.kind, lv + 1) : 0, short = st.maxpts ? W.M.short[S.name] : 0;
      sb.append(h('tr', { class: w === 0 ? 'nil' : null }, h('td', null, h('span', { class: 'skn' }, h('span', { class: 'skic' }, h('span', { text: initials(S.name) }), icon(S.name)), S.name)),
        h('td', { text: S.kind === 'passive' ? 'Passive' : 'Active' }), h('td', { class: 'r num', 'data-lv': S.name }, lv, short ? h('span', { class: 'dim', title: `Priced as if ${short} more skill point level${short > 1 ? 's' : ''} were spent`, text: ` +${short} pts` }) : null),
        h('td', { class: 'r num', 'data-bd': S.name, text: `${S.open} / ${S.count}` }), h('td', { class: 'r num', 'data-add': S.name, text: '' }),
        h('td', { class: 'r num', text: next ? '+' + fmt(next) : 'all open' }), h('td', null, prio(st.skw, S.name, S.name)), h('td', null, lockBtns(S))));
    }
    track();
    // caps
    const cs = [...W.caps.values()];
    $('capBox').hidden = !cs.length;
    clear($('caps').tHead).append(h('tr', null, h('th', { text: 'Cap' }), h('th', { class: 'r', text: 'A node' }), h('th', { class: 'r', text: 'On the board' }), h('th', { class: 'r', text: 'You have' }), h('th', { class: 'r', text: 'Cap' }), h('th', { text: '' })));
    const cb = clear($('caps').tBodies[0]);
    for (const C of cs) {
      const key = charKey() + '/' + C.name;
      const box = (f, label) => h('input', { type: 'number', min: 0, step: 1, value: C[f] == null ? '' : C[f], placeholder: f === 'have' ? 'sheet' : 'none', 'aria-label': label + ' of ' + C.name, class: (f === 'have' ? C.on : C.own) ? 'typed' : null,
        onchange: (e) => { const c = st.caps[key] = st.caps[key] || {}; const x = e.target.value.trim(); if (x === '' || !(Number(x) >= 0)) delete c[f]; else c[f] = Number(x); if (!Object.keys(c).length) delete st.caps[key]; changed(); } });
      let say = 'no cap';
      if (!C.same) say = 'node sizes differ here: no cap on this pool';
      else if (C.on) { const d = Number(C.have) - Number(C.cap), spare = Math.min(C.open, Math.floor(d / C.amt)); say = d >= 0 ? `past the cap by ${fmt(d)}: ${spare} open node${spare === 1 ? '' : 's'} to spare, more is worth nothing` : `${fmt(-d)} short: the next ${Math.ceil(-d / C.amt)} node${Math.ceil(-d / C.amt) === 1 ? '' : 's'} count`; }
      else if (C.cap != null) say = 'type what your character sheet shows to turn the cap on';
      cb.append(h('tr', null, h('td', { text: C.name }), h('td', { class: 'r num', text: '+' + C.amt }), h('td', { class: 'r', text: `${C.open} / ${C.count}` }), h('td', { class: 'r' }, box('have', 'What you have')), h('td', { class: 'r' }, box('cap', 'Cap')), h('td', { class: 'dim', text: say })));
    }
    // stat nodes
    clear($('vals').tHead).append(h('tr', null, h('th', { text: 'Stat node' }), h('th', { class: 'r', text: 'Crystals' }), h('th', { class: 'r', text: 'On the board' }), h('th', { class: 'r', text: 'Combat Power' }), h('th', { class: 'r', text: 'A crystal' }), h('th', { text: custom ? 'Priority and weight %' : 'Priority' })));
    const vb = clear($('vals').tBodies[0]);
    const rows = [...W.labels.values()].map((L) => Object.assign(L, { cp: typed(L.label) !== null ? typed(L.label) : L.base }));
    rows.sort((a, b) => b.base / b.cost - a.base / a.cost || a.label.localeCompare(b.label));
    for (const L of rows) {
      const own = L.cp !== L.base, w = pct(st.sw, L.label);
      const inp = custom ? h('input', { type: 'number', min: 0, step: 1, value: Math.round(L.cp * 10) / 10, 'aria-label': 'Combat Power of ' + L.label, class: own ? 'typed' : null,
        onchange: (e) => { const x = e.target.value.trim(); if (x === '' || Math.abs(Number(x) - L.base) < 0.06) delete st.vals[L.label]; else st.vals[L.label] = Math.max(0, Number(x)); changed(); } }) : h('span', { class: 'num' + (own ? ' own' : ''), text: (Math.round(L.cp * 10) / 10).toLocaleString('en-US') });
      vb.append(h('tr', { class: w === 0 ? 'nil' : null }, h('td', null, L.label, L.guess && !own ? h('span', { class: 'guess', text: ' guess' }) : null), h('td', { class: 'r', text: L.cost }), h('td', { class: 'r', text: `${L.open} / ${L.count}` }), h('td', { class: 'r' }, inp), h('td', { class: 'r num', text: (L.cp / L.cost).toFixed(1) }),
        h('td', null, L.cp > 0 || own ? prio(st.sw, L.label, L.label) : null)));
    }
    const mine = Object.keys(st.skw).length + Object.keys(st.sw).length + Object.keys(st.vals).length + Object.keys(st.caps).length + Object.keys(lk).length;
    $('unweigh').hidden = !mine;
    $('valsNote').textContent = 'Priorities weigh what the planner says a node is worth: Zero 0%, Low 50%, Mid 100%, High 150%. Custom weights adds a percent box, and lets you type over a stat node’s Combat Power. '
      + (sk.length ? 'Lock nodes holds a skill at an exact number of this board’s nodes (0 to all of them), whatever they are worth; it is kept for this character and board. A skill node is worth the level it adds: 100 to 300 a level, more at levels 12, 16 and 20 of an Active. Maxed skill points prices a skill as if its skill points were spent to level 10 (the lookup shows gear and Arcana levels, the rest is taken as points). Smooth level jumps shares the extra at 12, 16 and 20 across the four levels before each. ' : '')
      + (cs.length ? 'A cap: type the stat as your character sheet shows it (the lookup does not give it). Its nodes then count only up to the cap. The caps start from a boss with 1,250 Critical Hit Resist: 1,750 Critical Hit is a 50% crit rate, the most there is. ' : '')
      + 'Combat Power on this page is always the real number, with everything at Mid; the adjusted score is what your priorities and caps make of it. Settings are kept in this browser for every character.';
  }

  function setCrystals(n) { st.crystals[charKey() + '/' + st.pool] = Math.max(0, Math.round(Number(n) || 0)); changed(); }

  function init() {
    load();
    $('name').value = st.name;
    fillServers({});
    fetch('../prices.json').then((r) => r.json()).then((d) => { if (d && d.servers) fillServers(d.servers); }).catch(() => {});
    $('form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
    $('crystals').addEventListener('change', (e) => { if (data) setCrystals(e.target.value); });
    $('reset').addEventListener('change', (e) => { st.keep = !e.target.checked; changed(); });
    $('order').addEventListener('change', (e) => { st.order = e.target.checked; keepState(); if (view) { view.ord = null; draw(); } });
    $('unpin').addEventListener('click', () => { if (!data) return; delete st.pins[pinKey(st.pool)]; changed(); });
    $('unweigh').addEventListener('click', () => { st.vals = {}; st.skw = {}; st.sw = {}; st.caps = {}; if (data) delete st.locks[pinKey(st.pool)]; changed(); });
    $('maxpts').addEventListener('change', (e) => { st.maxpts = e.target.checked; changed(); });
    $('smooth').addEventListener('change', (e) => { st.smooth = e.target.checked; changed(); });
    $('custom').addEventListener('change', (e) => { st.custom = e.target.checked; keepState(); drawWeights(); });
    $('calc').addEventListener('click', () => { if (data) start(); });
    $('maps').addEventListener('mouseleave', () => { $('hover').textContent = HINT; });
    if (st.name) run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
