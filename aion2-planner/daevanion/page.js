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
  const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); return n; };

  /* the pools, in the order of the tabs. `more` are crystal counts worth a button besides what exists today and
     the whole board (Marchutan: 90 once Dying Dramata's Nest opens). */
  const POOLS = [
    { key: 'marchutan', name: 'Marchutan', more: [90] },
    { key: 'stat', name: 'Stat boards', more: [] },
    { key: 'ariel', name: 'Ariel', more: [] }
  ];
  const ROUNDS = { marchutan: 2400, ariel: 3000, stat: 2400 }; // a round is about 1 ms on one board, 4 ms on the four stat boards
  // short names for a cell; anything else is cut to four letters
  const SHORT = { 'attack bonus': 'ATK', 'defense bonus': 'DEF', 'critical hit': 'CRIT', 'critical hit resist': 'cRES', 'accuracy bonus': 'ACC', 'block': 'BLK', 'hp': 'HP', 'mp': 'MP',
    'hp increase': 'HP%', 'weapon damage boost': 'WDB', 'weapon damage tolerance': 'wTOL', 'endurance': 'END', 'restoration': 'RST', 'endurance penetration': 'ePEN', 'restoration penetration': 'rPEN',
    'pve attack': 'pATK', 'boss attack': 'bATK', 'pve defense': 'pDEF', 'boss defense': 'bDEF', 'pve accuracy': 'pACC', 'pve evasion': 'pEVA', 'pve damage boost': 'pDB', 'pve damage tolerance': 'pTOL',
    'boss damage boost': 'bDB', 'boss damage tolerance': 'bTOL', 'damage boost': 'DB', 'damage tolerance': 'TOL', 'critical damage boost': 'cDB', 'critical damage tolerance': 'cTOL',
    'multi-hit chance': 'MULTI', 'multi-hit resist': 'mRES', 'combat speed': 'SPD', 'double chance': 'DBL', 'perfect chance': 'PERF', 'cooldown reduction': 'CDR', 'penetration': 'PEN', 'evasion bonus': 'EVA' };
  const effName = (d) => String(d || '').replace(/\s*\+\s*[\d.,]+\s*%?$/, '').trim();
  const short = (d) => { const k = effName(d).toLowerCase(); return SHORT[k] || effName(d).slice(0, 4); };
  const initials = (s) => String(s).split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('').slice(0, 4);

  let st = { name: '', server: '1102', pool: 'marchutan', keep: false, order: false, crystals: {}, pins: {}, vals: {}, skw: {} }; // vals: Combat Power typed over a stat node; skw: weight of a skill in percent
  let data = null;      // the lookup's answer
  let view = null;      // { pool, M, labels, S, res, ord, timer }

  function load() {
    try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* a fresh start */ }
    for (const k of ['crystals', 'pins', 'vals', 'skw']) if (!st[k] || typeof st[k] !== 'object') st[k] = {};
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
  function poolOf(key) { return POOLS.find((p) => p.key === key); }
  function has(key) { return K.boardIds(data.boards, key).some((id) => (data.boards.find((b) => b.id === id) || {}).nodes); }

  const typed = (label) => { const x = st.vals[label]; return x !== null && x !== '' && x >= 0 ? Number(x) : null; };
  const weight = (skill) => { const x = st.skw[skill]; return x !== null && x !== '' && x >= 0 ? Number(x) / 100 : 1; };
  function iconOf(skill) { const f = data && data.icons && data.icons[skill]; return f && /^[\w.-]+\.png$/.test(f) ? ICONS + f : null; }
  function icon(skill, cls) { // the skill's picture; if it does not load, the letters under it stay
    const src = iconOf(skill); if (!src) return null;
    return h('img', { class: cls || 'ic', src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() });
  }

  function build(key) {
    K.tune(data.character.cp);
    const M = K.boardModel(data.boards, data.skills, K.boardIds(data.boards, key));
    // every kind of stat node once, with the planner's Combat Power for it and the one typed over it
    const labels = new Map(), skills = new Map();
    let own = false;
    for (const n of M.nodes) {
      n.stat0 = n.stat;
      if (n.start) continue;
      if (n.skill) {
        let S = skills.get(n.skill); if (!S) skills.set(n.skill, S = { name: n.skill, kind: M.kindOf[n.skill], cost: n.cost, count: 0, open: 0 });
        S.count++; if (n.was) S.open++;
        continue;
      }
      const t = typed(n.label);
      let L = labels.get(n.label); if (!L) labels.set(n.label, L = { label: n.label, cost: n.cost, base: n.stat, guess: n.guess, count: 0, open: 0 });
      L.count++; if (n.was) L.open++;
      if (t !== null) { n.stat = t; own = true; }
    }
    // a skill's weight scales every level this pool adds to it. `value` is what the search climbs; `real` is the
    // planner's own Combat Power for the same board, whatever was typed.
    M.skillW = {}; for (const k in M.lv0) { M.skillW[k] = weight(k); if (M.skillW[k] !== 1) own = true; }
    const sum = (s, mine) => {
      let t = 0;
      for (const n of M.nodes) if (s.open[n.i] && !n.skill) t += mine ? n.stat : n.stat0;
      for (const k in s.cnt) t += (mine ? M.skillW[k] : 1) * (K.skillCp(M.kindOf[k], M.lv0[k] + s.cnt[k]) - K.skillCp(M.kindOf[k], M.lv0[k]));
      return t;
    };
    M.value = (s) => sum(s, true); M.real = (s) => sum(s, false); M.own = own;
    return { M, labels, skills };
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
    const { M, labels, skills } = build(key), B = budget(key, M), pin = pins(key), must = [], ban = [];
    for (const n of M.nodes) { const p = pin[nodeKey(n)]; if (p === 'must') must.push(n.i); else if (p === 'ban') ban.push(n.i); }
    const S = O.search(K, M, B, { keep: st.keep, must, ban, seed: 7 });
    view = { pool: key, M, labels, skills, S, B, res: S.result(), ord: null, timer: null, pin, done: false };
    $('crystals').value = B; $('reset').checked = !st.keep; $('order').checked = !!st.order;
    $('unpin').hidden = !Object.keys(pin).length;
    const v = view, total = ROUNDS[key] || 2400;
    const tick = () => {
      if (view !== v) return;
      const t0 = Date.now(); let better = false;
      while (Date.now() - t0 < 30 && v.S.result().rounds < total) { const before = v.S.result().rounds; better = v.S.step(60) || better; if (v.S.result().rounds === before) { v.done = true; break; } }
      const r = v.S.result(); if (r.rounds >= total) v.done = true;
      if (better || v.done) { v.res = r; v.ord = null; draw(); } else status();
      if (!v.done) v.timer = setTimeout(tick, 0);
    };
    draw(); drawWeights();
    v.timer = setTimeout(tick, 0);
  }
  function status() {
    const v = view; if (!v) return;
    $('run').textContent = v.done ? '' : `Searching… ${Math.min(99, Math.round(v.S.result().rounds / (ROUNDS[v.pool] || 2400) * 100))}%`;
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
    const cpv = n.skill ? w * K.nodeGain(v.M, now, n, true) : n.stat;
    const what = n.was && open ? 'open, keep' : n.was ? 'close it' : open ? 'open it' : 'leave closed';
    const pin = v.pin[nodeKey(n)];
    return `${n.label} · ${n.cost} crystal${n.cost > 1 ? 's' : ''} · ${n.skill && n.was ? 'skill level' : '+' + fmt(cpv) + ' Combat Power'}${n.guess ? ' (a guess)' : ''}${w === 0 ? ' · marked useless' : w !== 1 ? ` · weight ${Math.round(w * 100)}%` : ''} · ${what}${pin === 'must' ? ' · pinned: always open' : pin === 'ban' ? ' · pinned: never open' : ''}`;
  }
  const HINT = 'Point at a node to read it. Click one to pin it: always open, then never open, then back.';
  const GRADE = { Common: 'g1', Rare: 'g2', Legend: 'g3', Unique: 'g4' };

  function draw() {
    const v = view; if (!v) return;
    const M = v.M, r = v.res, now = M.now();
    if (st.order && !v.ord) { v.ord = {}; O.order(K, M, r).forEach((i, k) => { v.ord[i] = k + 1; }); }
    // the numbers
    const facts = clear($('facts'));
    const fact = (k, val, s, on) => facts.append(h('div', { class: 'fact' + (on ? ' on' : '') }, h('span', { class: 'k', text: k }), h('b', { text: val }), h('span', { class: 's', text: s })));
    const signed = (x) => (x >= 0.5 ? '+' : x <= -0.5 ? '−' : '') + (Math.abs(x) >= 0.5 ? fmt(Math.abs(x)) : 'no gain');
    const real0 = M.real(now), real = M.real(M.state(r.open)) - real0; // Combat Power by the planner's numbers, whatever the weights
    fact('Open now', '+' + fmt(real0), `${fmt(now.spent)} of ${fmt(M.total)} crystals`);
    if (M.own) fact(`Best at ${fmt(r.budget)} crystals · your weights`, signed(r.gain), `${fmt(r.spent)} spent · the planner’s numbers: ${signed(real)}`, r.gain >= 0.5);
    else fact(`Best at ${fmt(r.budget)} crystals`, signed(r.gain), `${fmt(r.spent)} spent · ${fmt(data.character.cp)} → ${fmt(data.character.cp + r.gain)}`, r.gain >= 0.5);
    fact('Change', `open ${r.take.length}`, r.drop.length ? `close ${r.drop.length} · reset ${fmt(r.drop.length * 500)} Kinah` : 'nothing to close');
    const all = M.real(M.state(M.nodes.map(() => true)));
    fact('Every node', '+' + fmt(all - real0), `${fmt(M.total - now.spent)} more crystals`);
    status();
    // crystal buttons
    const pool = poolOf(v.pool), quick = clear($('quick'));
    const counts = [...new Set([now.spent, K.CRYSTALS[v.pool] || 0, ...pool.more, M.total].filter((x) => x > 0))].sort((a, b) => a - b);
    for (const n of counts) quick.append(h('button', { type: 'button', class: 'btn sm' + (n === v.B ? ' on' : ''), title: n === now.spent ? 'What is spent now' : n === M.total ? 'The whole board' : n === K.CRYSTALS[v.pool] ? 'What the game hands out today' : null,
      onclick: () => setCrystals(n) }, fmt(n)));
    // the boards
    const maps = clear($('maps')); maps.className = 'maps n' + M.ids.length;
    for (const id of M.ids) {
      const ns = M.nodes.filter((n) => n.board === id); if (!ns.length) continue;
      const r0 = Math.min(...ns.map((n) => n.r)), c0 = Math.min(...ns.map((n) => n.c)), cols = Math.max(...ns.map((n) => n.c)) - c0 + 1;
      const grid = h('div', { class: 'map', style: `--cols:${cols}` });
      let was = 0, to = 0, tot = 0, take = 0, drop = 0;
      for (const n of ns) {
        const open = r.open[n.i], pin = v.pin[nodeKey(n)];
        if (!n.start) { tot += n.cost; if (n.was) was += n.cost; if (open) to += n.cost; if (open && !n.was) take++; if (!open && n.was) drop++; }
        const cls = 'cell ' + (n.start ? 'start' : (GRADE[n.grade] || 'g1') + (n.was && open ? ' on' : '') + (n.was && !open ? ' drop' : '') + (!n.was && open ? ' take' : '') + (n.skill ? ' sk' : '') + (n.skill && M.skillW[n.skill] === 0 ? ' nil' : '') + (pin ? ' pin-' + pin : ''));
        const text = st.order && v.ord && v.ord[n.i] ? String(v.ord[n.i]) : cellLabel(n);
        const tip = describe(n, v);
        const cell = h(n.start ? 'span' : 'button', { class: cls + (text.length > 5 ? ' long' : ''), type: n.start ? null : 'button', style: `grid-row:${n.r - r0 + 1};grid-column:${n.c - c0 + 1}`, title: tip, 'aria-label': tip,
          onmouseenter: () => { $('hover').textContent = tip; }, onfocus: () => { $('hover').textContent = tip; },
          onclick: n.start ? null : () => { const p = v.pin[nodeKey(n)]; setPin(v.pool, n, !p ? 'must' : p === 'must' ? 'ban' : null); keepState(); start(); $('hover').textContent = describe(n, view); } },
          n.skill && iconOf(n.skill) ? [h('span', { class: 'tx', text: cellLabel(n) }), icon(n.skill), st.order && v.ord && v.ord[n.i] ? h('span', { class: 'no', text: v.ord[n.i] }) : null] : text);
        grid.append(cell);
      }
      maps.append(h('figure', { class: 'mapbox' }, h('figcaption', null, h('b', { text: ns[0].boardName }), h('span', { text: ` ${was} → ${to} of ${tot} crystals · open ${take}${drop ? ', close ' + drop : ''}` })), grid));
    }
    if (!$('hover').textContent) $('hover').textContent = HINT;
    clear($('legend')).append(h('i', { class: 'cell g1 on' }), 'open, keep', h('i', { class: 'cell g1 take' }), 'open it', h('i', { class: 'cell g1 on drop' }), 'close it', h('i', { class: 'cell g1' }), 'leave closed',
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
    $('foot').textContent = 'The route chases Combat Power only, at your weights. It is the best one a search found: checked against an exact solver it matched the proven best on Marchutan at 45 crystals, but it is not a proof. '
      + (v.pool === 'marchutan' ? 'On Marchutan, HP increase is a guess, and Endurance, Restoration and their Penetrations count as 0 Combat Power.' : v.pool === 'stat' ? 'The four boards share one pool of crystals.' : '');
  }

  /* The weights, to change: a percent on each skill (0 = useless) and the Combat Power of each kind of stat node.
     Drawn once a search starts, not as it improves, so a box being typed in is never redrawn under the cursor. */
  function drawWeights() {
    const v = view; if (!v) return;
    const again = () => { keepState(); start(); };
    const off = (on, label, set) => h('label', { class: 'off' }, h('input', { type: 'checkbox', checked: on, 'aria-label': label + ' is useless', onchange: (e) => { set(e.target.checked); again(); } }));
    // skills
    const sk = [...v.skills.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'active' ? -1 : 1));
    $('skBox').hidden = !sk.length;
    clear($('skills').tHead).append(h('tr', null, h('th', { text: 'Skill' }), h('th', { text: 'Kind' }), h('th', { class: 'r', text: 'Level' }), h('th', { class: 'r', text: 'On the board' }), h('th', { class: 'r', text: 'Next level' }), h('th', { class: 'r', text: 'Weight %' }), h('th', { class: 'c', text: 'Useless' })));
    const sb = clear($('skills').tBodies[0]), now = v.M.now();
    for (const S of sk) {
      const w = v.M.skillW[S.name], lv = v.M.lv0[S.name] + (now.cnt[S.name] || 0), next = S.open < S.count ? K.skillStep(S.kind, lv + 1) : 0;
      const inp = h('input', { type: 'number', min: 0, max: 999, step: 5, value: Math.round(w * 100), 'aria-label': 'Weight of ' + S.name + ' in percent', class: w !== 1 ? 'typed' : null,
        onchange: (e) => { const x = e.target.value.trim(); if (x === '' || Number(x) === 100 || !(Number(x) >= 0)) delete st.skw[S.name]; else st.skw[S.name] = Math.min(999, Number(x)); again(); } });
      sb.append(h('tr', { class: w === 0 ? 'nil' : null }, h('td', null, h('span', { class: 'skn' }, h('span', { class: 'skic' }, h('span', { text: initials(S.name) }), icon(S.name)), S.name)),
        h('td', { text: S.kind === 'passive' ? 'Passive' : 'Active' }), h('td', { class: 'r num', text: lv }), h('td', { class: 'r', text: `${S.open} / ${S.count}` }),
        h('td', { class: 'r num', text: next ? '+' + fmt(next * w) : 'all open' }), h('td', { class: 'r' }, inp),
        h('td', { class: 'c' }, off(w === 0, S.name, (on) => { if (on) st.skw[S.name] = 0; else delete st.skw[S.name]; }))));
    }
    // stat nodes
    clear($('vals').tHead).append(h('tr', null, h('th', { text: 'Stat node' }), h('th', { class: 'r', text: 'Crystals' }), h('th', { class: 'r', text: 'On the board' }), h('th', { class: 'r', text: 'Combat Power' }), h('th', { class: 'r', text: 'A crystal' }), h('th', { class: 'c', text: 'Useless' })));
    const vb = clear($('vals').tBodies[0]);
    const rows = [...v.labels.values()].map((L) => Object.assign(L, { cp: typed(L.label) !== null ? typed(L.label) : L.base }));
    rows.sort((a, b) => b.base / b.cost - a.base / a.cost || a.label.localeCompare(b.label));
    for (const L of rows) {
      const own = L.cp !== L.base;
      const inp = h('input', { type: 'number', min: 0, step: 1, value: Math.round(L.cp * 10) / 10, 'aria-label': 'Combat Power of ' + L.label, class: own ? 'typed' : null,
        onchange: (e) => { const x = e.target.value.trim(); if (x === '' || Math.abs(Number(x) - L.base) < 0.06) delete st.vals[L.label]; else st.vals[L.label] = Math.max(0, Number(x)); again(); } });
      vb.append(h('tr', { class: own && L.cp === 0 ? 'nil' : null }, h('td', null, L.label, L.guess && !own ? h('span', { class: 'guess', text: ' guess' }) : null), h('td', { class: 'r', text: L.cost }), h('td', { class: 'r', text: `${L.open} / ${L.count}` }), h('td', { class: 'r' }, inp), h('td', { class: 'r num', text: (L.cp / L.cost).toFixed(1) }),
        h('td', { class: 'c' }, L.base > 0 ? off(own && L.cp === 0, L.label, (on) => { if (on) st.vals[L.label] = 0; else delete st.vals[L.label]; }) : null)));
    }
    const mine = Object.keys(st.skw).length + Object.keys(st.vals).length;
    $('unweigh').hidden = !mine;
    $('valsNote').textContent = (sk.length ? 'A skill node is worth the level it adds: 100 to 300 a level, more at levels 12, 16 and 20 of an Active. Its weight scales that: 0 for a skill you never press, 200 for one you want twice as much. ' : '')
      + 'Type over a stat node’s Combat Power to price it your way; clear the box to go back. The planner’s values follow this character’s Combat Power. Weights are kept in this browser for every character.';
  }

  function setCrystals(n) { st.crystals[charKey() + '/' + st.pool] = Math.max(0, Math.round(Number(n) || 0)); keepState(); start(); }

  function init() {
    load();
    $('name').value = st.name;
    fillServers({});
    fetch('../prices.json').then((r) => r.json()).then((d) => { if (d && d.servers) fillServers(d.servers); }).catch(() => {});
    $('form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
    $('crystals').addEventListener('change', (e) => { if (data) setCrystals(e.target.value); });
    $('reset').addEventListener('change', (e) => { st.keep = !e.target.checked; keepState(); if (data) start(); });
    $('order').addEventListener('change', (e) => { st.order = e.target.checked; keepState(); if (view) { view.ord = null; draw(); } });
    $('unpin').addEventListener('click', () => { if (!data) return; delete st.pins[pinKey(st.pool)]; keepState(); start(); });
    $('unweigh').addEventListener('click', () => { st.vals = {}; st.skw = {}; keepState(); if (data) start(); });
    $('maps').addEventListener('mouseleave', () => { $('hover').textContent = HINT; });
    if (st.name) run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
