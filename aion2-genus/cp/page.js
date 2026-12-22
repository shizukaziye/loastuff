/* The Combat Power view of Aion 2 Genus Boards (#cpView in ../index.html) and the Damage / Combat Power switch in the
   masthead. cp.js (A2GC) is the model and solver, kpd.js (A2K) gives the Combat Power weights for the Combat Power
   typed here. Nothing is worked out until the view is first shown. */
(function () {
  'use strict';
  const K = window.A2K, C = window.A2GC, G = window.A2G;
  const LOOKUP = '/api/aion2-lookup', KEY = 'aion2-genus-cp-v1', MODE_KEY = 'aion2-genus-mode';
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const fmt = (x) => nf.format(Math.round(x));
  const short = (x) => (x >= 1e6 ? (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + 'M' : fmt(x));
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : v); }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); }
    return n;
  }
  const clear = (n) => { n.replaceChildren(); return n; };
  const BUDGETS = [10000, 25000, 50000, 100000, 200000, 400000];
  const st = { name: '', server: '1102', cp: 300000, budget: 100000 };
  let job = 0, cache = null; // cache: { cp, w, pts, perfect }

  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in st) if (typeof d[k] === typeof st[k]) st[k] = d[k]; } catch (e) { /* fresh */ }
    const q = new URLSearchParams(location.search);
    if (q.get('name')) st.name = q.get('name').trim().slice(0, 24);
    if (/^\d{4}$/.test(q.get('server') || '')) st.server = q.get('server');
    if (Number(q.get('cp')) >= 50000) st.cp = Math.round(Number(q.get('cp')));
    if (Number(q.get('crystals')) > 0) st.budget = Math.round(Number(q.get('crystals')));
  }
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } }
  function fillServers(servers) {
    const sel = clear($('cp-server')), groups = {};
    for (const sid of Object.keys(servers).sort()) { const s = servers[sid]; (groups[s.region] = groups[s.region] || []).push([sid, s]); }
    for (const r of ['NAE', 'NAW', 'EU', 'LA', 'AS']) if (groups[r]) sel.append(h('optgroup', { label: r }, groups[r].map(([sid, s]) => h('option', { value: sid }, `${s.name} (${s.faction})`))));
    if (![...sel.options].some((o) => o.value === st.server)) sel.append(h('option', { value: st.server }, st.server === '1102' ? 'Nezekan' : 'Server ' + st.server));
    sel.value = st.server;
  }
  function note(text, bad) { const n = $('cp-note'); n.textContent = text || ''; n.className = 'dv-note' + (bad ? ' bad' : ''); }

  async function read(ev) {
    if (ev) ev.preventDefault();
    st.name = $('cp-name').value.trim(); st.server = $('cp-server').value;
    if (!st.name) { note('Type a character name, or just type a Combat Power below.', true); return; }
    $('cp-go').disabled = true; note('Reading the character…');
    try {
      const r = await fetch(`${LOOKUP}?server=${encodeURIComponent(st.server)}&name=${encodeURIComponent(st.name)}`);
      const d = await r.json();
      if (!r.ok || !d.ok || !d.character || !(d.character.cp > 0)) throw new Error(d && d.error ? d.error : 'not found');
      st.cp = d.character.cp; $('cp-cp').value = st.cp;
      note(`${d.character.name}, ${d.character.className}, ${fmt(d.character.cp)} Combat Power. NCSOFT's lookup does not show Genus boards, so the plan starts from blank boards.`);
      keep(); calc();
    } catch (e) { note('Could not read that character. Type a Combat Power below instead.', true); }
    $('cp-go').disabled = false;
  }

  function fact(k, v, s, on) { return h('div', { class: 'fact' + (on ? ' on' : '') }, h('span', { class: 'k' }, k), h('b', null, v), s ? h('span', { class: 's' }, s) : null); }
  const rollText = (ln, x) => (ln.unit === '%' ? (Math.ceil(x * 10) / 10).toFixed(1) + '%' : String(Math.ceil(x))) + '+';

  function draw(r) {
    const perf = cache.perfect.total;
    clear($('cp-facts')).append(
      fact('Combat Power added', '+' + fmt(r.cp), Math.round(r.cp / perf * 100) + '% of a perfect set (+' + fmt(perf) + ')', true),
      fact('Soul Crystals', fmt(r.cost), 'on average; luck moves it'),
      fact('Kinah', short(r.kina), '250 a crystal'),
      fact('Presses', fmt(r.presses), 'across the five boards'),
      fact('Last point costs', fmt(r.lam), 'crystals for +1 Combat Power'));
    const boards = clear($('cp-boards'));
    for (const b of C.BOARD_KEYS) {
      const pb = r.per[b];
      const card = h('div', { class: 'gc-card' + (pb.press ? '' : ' off') },
        h('h3', null, C.BOARDS[b].name, h('span', null, pb.press ? '+' + fmt(pb.cp) : 'skip')),
        h('p', { class: 'meta' }, pb.press ? `${fmt(pb.cost)} crystals, about ${pb.locks.toFixed(1)} slots locked at the end` : 'Not worth a press at this budget.'));
      if (pb.press) for (const cl of ['s4', 's7', 's15', 's369', 's28']) {
        const hits = pb.aim[cl].filter((a) => a.grade);
        card.append(h('div', { class: 'gc-slot' }, h('span', { class: 'sl' }, C.CLASS_SLOTS[cl]),
          hits.length ? h('div', { class: 'gc-chips' }, hits.map((a) => { const ln = C.LINES[a.id]; return h('span', { class: 'chip ' + (a.grade === 'unique' ? 'u' : 'h') + (ln.est ? ' est' : ''), title: `+${fmt(a.cp)} Combat Power at ${ln.h[1]}${ln.unit}` + (ln.est ? ' (range is an estimate)' : '') }, C.lineName(a.id, b), h('b', null, rollText(ln, Math.max(a.need, ln.u[0])))); }))
            : h('span', { class: 'gc-none' }, 'Nothing here is worth a lock yet. Keep what lands when you stop.')));
      }
      boards.append(card);
    }
  }
  function drawWorth() {
    const w = cache.w, box = clear($('cp-worth'));
    const groups = [['s4', 'Slot 4, any board'], ['s7', 'Slot 7, any board'], ['s15', 'Slots 1 and 5'], ['s369', 'Slots 3, 6 and 9'], ['s28', 'Slots 2 and 8']];
    let max = 0; for (const id in C.LINES) max = Math.max(max, w[id] * C.LINES[id].h[1]);
    for (const [cl, title] of groups) {
      const ids = [];
      for (const b of C.BOARD_KEYS) for (const id of C.poolOf(b, cl).lines) if (ids.indexOf(id) < 0) ids.push(id);
      ids.sort((a, b) => w[b] * C.LINES[b].h[1] - w[a] * C.LINES[a].h[1]);
      box.append(h('div', { class: 'gc-group' }, h('h3', null, title), h('div', { class: 'gc-tiles' }, ids.map((id) => {
        const ln = C.LINES[id], v = w[id] * ln.h[1];
        const where = (cl === 's4' || cl === 's7') ? C.BOARD_KEYS.filter((b) => C.poolOf(b, cl).lines.indexOf(id) >= 0).map((b) => C.BOARDS[b].name) : null;
        return h('div', { class: 'wt' + (ln.est ? ' est' : '') + (v > 0 ? '' : ' zero'), title: (where && where.length < 5 ? where.join(', ') + '. ' : '') + (ln.est ? 'Range is an estimate.' : '') },
          h('span', { class: 'n' }, id === 'genusDb' ? 'Board\'s own Damage Boost' : id === 'genusTol' ? 'Board\'s own Damage Tolerance' : ln.name),
          h('span', { class: 'v' }, v > 0 ? '+' + fmt(v) : '0'),
          h('span', { class: 'r' }, `at ${ln.h[1]}${ln.unit}` + (where && where.length < 5 ? ' · ' + where.join(', ') : '') + (ln.est ? ' · est.' : '')),
          h('i', { style: `width:${Math.round(v / max * 100)}%` }));
      }))));
    }
  }
  function drawBudgets(rows) {
    const tb = clear($('cp-budgets').tBodies[0]), perf = cache.perfect.total;
    for (const r of rows) tb.append(h('tr', { class: r.you ? 'you' : null }, h('td', null, fmt(r.budget) + (r.you ? ' (yours)' : '')), h('td', null, '+' + fmt(r.cp)), h('td', null, Math.round(r.cp / perf * 100) + '%'), h('td', null, short(r.cost * G.KINA_PER_CRYSTAL)), h('td', null, fmt(r.lam))));
  }

  /* the ladder of prices takes a few seconds, so it runs a rung at a time and is kept until Combat Power changes */
  function calc() {
    const id = ++job;
    st.cp = Math.min(600000, Math.max(50000, Math.round(Number($('cp-cp').value) || 0)));
    st.budget = Math.max(0, Math.round(Number($('cp-budget').value) || 0));
    keep();
    for (const b of $('cp-quick').children) b.classList.toggle('on', Number(b.dataset.b) === st.budget);
    $('cpView').classList.add('cp-busy'); $('cp-run').textContent = 'Working it out…';
    const finish = () => {
      if (id !== job) return;
      const mine = C.planFor(cache.w, st.budget, cache.pts);
      draw(mine);
      const list = BUDGETS.filter((b) => Math.abs(b - st.budget) > 0.05 * st.budget).concat([st.budget]).sort((a, b) => a - b);
      drawBudgets(list.map((b) => { const r = b === st.budget ? mine : C.planFor(cache.w, b, cache.pts); return { budget: b, cp: r.cp, cost: r.cost, lam: r.lam, you: b === st.budget }; }));
      $('cpView').classList.remove('cp-busy'); $('cp-run').textContent = '';
    };
    if (cache && cache.cp === st.cp) { setTimeout(finish, 20); return; }
    K.tune(st.cp);
    const w = C.weights(K.CPL), pts = [], lams = C.LADDER.slice();
    const step = () => {
      if (id !== job) return;
      if (!lams.length) { cache = { cp: st.cp, w, pts, perfect: C.perfect(w) }; drawWorth(); finish(); return; }
      const lam = lams.shift(), r = C.plan(w, lam); pts.push({ lam, cost: r.cost, cp: r.cp });
      $('cp-run').textContent = `Working it out… ${Math.round(pts.length / C.LADDER.length * 100)}%`;
      setTimeout(step, 0);
    };
    setTimeout(step, 20);
  }

  function init() {
    load();
    $('cp-name').value = st.name; $('cp-cp').value = st.cp; $('cp-budget').value = st.budget;
    fillServers({});
    fetch('/aion2-planner/prices.json').then((r) => r.json()).then((d) => { if (d && d.servers) fillServers(d.servers); }).catch(() => {});
    for (const b of BUDGETS) $('cp-quick').append(h('button', { class: 'btn sm', type: 'button', 'data-b': b }, short(b)));
    $('cp-quick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { $('cp-budget').value = b.dataset.b; calc(); } });
    let t = 0; const later = () => { clearTimeout(t); t = setTimeout(calc, 450); };
    $('cp-cp').addEventListener('input', later); $('cp-budget').addEventListener('input', later);
    $('cp-form').addEventListener('submit', read);
    // the switch: ?mode=cp or the last choice. The Combat Power view starts working the first time it is shown.
    let started = false;
    const show = (mode, save) => {
      const cp = mode === 'cp';
      $('cpView').hidden = !cp; $('dmgView').hidden = cp; document.body.classList.toggle('mode-cp', cp);
      for (const b of $('mode').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.dataset.mode === 'cp') === cp));
      if (save) {
        try { localStorage.setItem(MODE_KEY, cp ? 'cp' : 'damage'); } catch (e) { /* private mode */ }
        const q = new URLSearchParams(location.search); if (cp) q.set('mode', 'cp'); else q.delete('mode');
        history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + (cp ? '' : location.hash));
      }
      if (cp && !started) { started = true; if (st.name && new URLSearchParams(location.search).has('name')) read(); else calc(); }
    };
    $('mode').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) show(b.dataset.mode, true); });
    const q = new URLSearchParams(location.search); let saved = null;
    try { saved = localStorage.getItem(MODE_KEY); } catch (e) { /* private mode */ }
    show(q.get('mode') === 'cp' || (!q.has('mode') && !location.hash && saved === 'cp') ? 'cp' : 'damage', false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
