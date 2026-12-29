/* Aion 2 CP Compare: the page. The model is model.js (A2CMP) on top of the planner's kpd.js (A2K). */
(function () {
  'use strict';
  const K = window.A2K, M = window.A2CMP;
  const LOOKUP = '/api/aion2-lookup', KEY = 'aion2-compare-v1';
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

  let st = { a: '', b: '', sa: '1102', sb: '1102', sg: {} }; // sg: typed Stigma levels, { 'server:name': { skill id: level } }
  const sgKey = (server, name) => `${server}:${String(name).toLowerCase()}`;
  const sgOf = (x) => st.sg[sgKey(st['s' + x], st[x])] || null;
  const sgText = (m) => Object.keys(m || {}).map((id) => `${id}.${m[id]}`).join(',');
  const open = new Set();
  let last = null;

  function load() {
    try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* a fresh start */ }
    const q = new URLSearchParams(location.search);
    for (const k of ['a', 'b', 'sa', 'sb']) if (q.get(k)) st[k] = q.get(k).trim().slice(0, 24);
    if (!st.sg || typeof st.sg !== 'object') st.sg = {};
    if (q.has('a') && q.has('b')) for (const x of ['a', 'b']) { // a shared link carries its own typed levels, or none
      const m = {}; for (const part of (q.get('t' + x) || '').split(',')) { const p = /^(\d{1,12})\.(\d{1,2})$/.exec(part); if (p) m[p[1]] = Number(p[2]); }
      if (Object.keys(m).length) st.sg[sgKey(st['s' + x], st[x])] = m; else delete st.sg[sgKey(st['s' + x], st[x])];
    }
    return q.has('a') && q.has('b');
  }
  function keep() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ }
    const q = new URLSearchParams(); for (const k of ['a', 'sa', 'b', 'sb']) if (st[k]) q.set(k, st[k]);
    for (const x of ['a', 'b']) { const t = sgText(sgOf(x)); if (t) q.set('t' + x, t); }
    history.replaceState(null, '', location.pathname + '?' + q.toString());
  }
  function fillServers(servers) {
    for (const id of ['a-server', 'b-server']) {
      const sel = clear($(id)), groups = {}, want = st[id === 'a-server' ? 'sa' : 'sb'];
      for (const sid of Object.keys(servers).sort()) { const s = servers[sid]; (groups[s.region] = groups[s.region] || []).push([sid, s]); }
      for (const r of ['NAE', 'NAW', 'EU', 'LA', 'AS']) if (groups[r]) sel.append(h('optgroup', { label: r }, groups[r].map(([sid, s]) => h('option', { value: sid }, `${s.name} (${s.faction})`))));
      if (![...sel.options].some((o) => o.value === want)) sel.append(h('option', { value: want }, want === '1102' ? 'Nezekan' : 'Server ' + want));
      sel.value = want;
    }
  }
  function note(text, bad) { const n = $('note'); n.textContent = text || ''; n.className = 'cmp-note' + (bad ? ' bad' : ''); }

  async function read(server, name) {
    const r = await fetch(`${LOOKUP}?server=${encodeURIComponent(server)}&name=${encodeURIComponent(name)}`);
    let d = null; try { d = await r.json(); } catch (e) { d = null; }
    if (!d || !d.ok) throw new Error((d && d.error) || `The lookup did not answer for ${name}.`);
    return d;
  }
  async function run() {
    st.a = $('a-name').value.trim(); st.b = $('b-name').value.trim(); st.sa = $('a-server').value; st.sb = $('b-server').value;
    if (!st.a || !st.b) { note('Type two character names.', true); return; }
    keep(); $('go').disabled = true; note('Reading both characters…');
    try {
      const [a, b] = await Promise.all([read(st.sa, st.a), read(st.sb, st.b)]);
      last = { a, b }; count(); note(''); render(); renderStigma();
    } catch (e) { note(e.message, true); }
    $('go').disabled = false;
  }

  // the chart's numbers, with the reader's typed Stigma levels in place of NC's
  function count() { last.A = M.withStigma(K, last.a, sgOf('a')); last.B = M.withStigma(K, last.b, sgOf('b')); last.r = M.compare(K, last.A, last.B); }
  /* Stigma levels as NC lists them, one box each; a typed level recounts the chart. Drawn once per lookup (and on
     Reset), not on every keystroke, so the box being typed in keeps its focus. */
  function renderStigma() {
    const box = clear($('stig-cols'));
    for (const x of ['a', 'b']) {
      const d = last[x], list = M.stigmaList(d), key = sgKey(st['s' + x], st[x]), typed = st.sg[key] || {};
      const col = h('div', { class: 'stig-col ' + x }, h('p', { class: 'stig-nm', text: d.character.name }));
      for (const k of list) {
        const inp = h('input', { type: 'number', min: '0', max: String(K.STIGMA_CAP), step: '1', inputmode: 'numeric', id: `sg-${x}-${k.id}`, value: String(typed[k.id] != null ? typed[k.id] : k.level), class: typed[k.id] != null && typed[k.id] !== k.level ? 'typed' : null });
        inp.addEventListener('input', () => {
          const m = st.sg[key] = st.sg[key] || {}, v = inp.value.trim() === '' ? NaN : Math.max(0, Math.min(K.STIGMA_CAP, Math.round(Number(inp.value))));
          if (!isFinite(v) || v === k.level) delete m[k.id]; else m[k.id] = v;
          if (!Object.keys(m).length) delete st.sg[key];
          inp.className = m[k.id] != null ? 'typed' : '';
          reset.hidden = !st.sg[key];
          keep(); count(); render();
        });
        col.append(h('label', { for: inp.id, class: k.level > 0 ? null : 'zero' }, h('span', { text: k.name }), h('small', { text: 'NC: ' + k.level }), inp));
      }
      if (!list.length) col.append(h('p', { class: 'stig-none', text: 'NC lists no Stigma.' }));
      const reset = h('button', { type: 'button', class: 'btn sm', hidden: !st.sg[key], onclick: () => { delete st.sg[key]; keep(); count(); render(); renderStigma(); } }, 'Back to NC\'s levels');
      col.append(reset);
      box.append(col);
    }
  }

  function side(cls, c) {
    return h('div', { class: 'side ' + cls }, h('p', { class: 'nm', text: c.name }), h('p', { class: 'cls', text: [c.className, c.serverName].filter(Boolean).join(' · ') }), h('p', { class: 'cp', text: fmt(c.cp) }));
  }
  const who = (d) => (d > 0.5 ? 'a' : d < -0.5 ? 'b' : 'z');
  function bits(list, other) {
    const seen = new Set((other || []).map((x) => x.t));
    return h('td', { class: 'bits' }, list.length ? list.map((x) => h('span', { class: seen.has(x.t) ? null : 'only', title: fmt(x.cp) + ' Combat Power', text: x.t })) : h('span', { text: '—' }));
  }
  function detail(row, A, B) {
    const body = h('tbody');
    for (const p of row.parts) {
      const w = who(p.d);
      body.append(h('tr', { class: w === 'z' ? 'same' : null }, h('td', { class: 'nw', text: p.label }), bits(p.A, p.B), h('td', { class: 'r', text: fmt(p.a) }), bits(p.B, p.A), h('td', { class: 'r', text: fmt(p.b) }),
        h('td', { class: 'r d ' + w, text: w === 'z' ? '0' : '+' + fmt(Math.abs(p.d)) })));
    }
    return h('div', { class: 'det' }, h('table', null, h('thead', null, h('tr', null, h('th', { text: '' }), h('th', { class: 'a', text: A }), h('th', { class: 'r a', text: 'CP' }), h('th', { class: 'b', text: B }), h('th', { class: 'r b', text: 'CP' }), h('th', { class: 'r', text: 'Ahead' }))), body),
      row.note ? h('p', { class: 'dn', text: row.note + '.' }) : null);
  }
  function bar(label, sub, d, max, cls, onclick) {
    const w = who(d), pct = Math.min(50, Math.abs(d) / max * 50);
    const inner = [h('span', { class: 'lab' }, label, sub ? h('small', { text: sub }) : null),
      h('span', { class: 'track' }, w === 'z' ? null : h('i', { class: w, style: `width:${pct.toFixed(2)}%` })),
      h('span', { class: 'val ' + w, text: w === 'z' ? '0' : '+' + fmt(Math.abs(d)) })];
    return h('div', { class: 'row ' + (cls || '') }, onclick ? h('button', { type: 'button', onclick, 'aria-expanded': cls && cls.indexOf('open') >= 0 ? 'true' : 'false' }, inner) : h('button', { type: 'button', tabindex: '-1', style: 'cursor:default' }, inner));
  }
  function render() {
    if (!last) return;
    const { A: a, B: b, r } = last, A = a.character.name, B = b.character.name;
    const lead = who(r.gap);
    clear($('vs')).append(side('a', a.character),
      h('div', { class: 'gap ' + lead }, h('b', { text: lead === 'z' ? 'Level' : '+' + fmt(Math.abs(r.gap)) }), h('span', { text: lead === 'z' ? '' : (lead === 'a' ? A : B) + ' ahead' })),
      side('b', b.character));
    $('headA').textContent = '◂ ' + A + ' ahead'; $('headB').textContent = B + ' ahead ▸';
    const max = Math.max(1, Math.abs(r.rest), Math.abs(r.gap), ...r.cats.map((x) => Math.abs(x.d)));
    const chart = clear($('chart'));
    const flip = (k) => () => { if (open.has(k)) open.delete(k); else open.add(k); render(); };
    const sub = (row, cls) => {
      const k = 'r:' + row.key, on = open.has(k);
      const el = bar(row.name, row.est ? 'estimate' : '', row.d, max, cls + (on ? ' open' : ''), flip(k));
      if (on) el.append(detail(row, A, B));
      return el;
    };
    for (const cat of r.cats) {
      if (cat.rows.length === 1) { chart.append(sub(cat.rows[0], 'cat')); continue; }
      const k = 'c:' + cat.key, on = open.has(k);
      const el = bar(cat.name, '', cat.d, max, 'cat' + (on ? ' open' : ''), flip(k));
      if (on) el.append(h('div', { class: 'subs' }, cat.rows.map((row) => sub(row, 'sub'))));
      chart.append(el);
    }
    chart.append(bar('Not in the lookup', r.hid ? 'closet, wings owned, pets below level 3' : 'pets, closet, wings owned, Pantheon', r.rest, max, 'rest flat'));
    chart.append(bar('Combat Power', '', r.gap, max, 'total flat'));
    $('foot').textContent = `Bars are estimates on the planner's weights at ${fmt(r.cp)} Combat Power; the last two rows are exact. Click a category to split it, and a row inside it for the pieces.`;
    $('out').hidden = false;
    document.title = `${A} vs ${B} — Aion 2 CP Compare`;
  }

  function init() {
    const auto = load();
    $('a-name').value = st.a; $('b-name').value = st.b;
    fillServers({});
    fetch('../prices.json').then((r) => r.json()).then((d) => { if (d && d.servers) fillServers(d.servers); }).catch(() => {});
    $('form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
    $('swap').addEventListener('click', () => {
      const n = $('a-name').value, s = $('a-server').value;
      $('a-name').value = $('b-name').value; $('a-server').value = $('b-server').value; $('b-name').value = n; $('b-server').value = s;
      if (last) run();
    });
    if (auto && st.a && st.b) run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
