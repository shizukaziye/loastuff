/* Aion 2 KPD Chart: everything on screen. The maths lives in kpd.js (A2K) and Damage Math's model.js (A2). */
(function () {
  'use strict';
  const A = window.A2, Z = window.A2P, K = window.A2K;
  const KEY = 'aion2-kpd-v1', MATH_KEY = 'aion2-damage-math-v3', DEFAULT = 'paroxysmal';
  const SVGNS = 'http://www.w3.org/2000/svg';
  /* The gear lookup: a Pages Function on this site (functions/api/aion2-lookup.js at the repo root). */
  const LOOKUP = '/api/aion2-lookup';
  const $ = (id) => document.getElementById(id);
  const num = (x) => Number(x) || 0;

  /* ---------- tiny DOM helpers (text only, never innerHTML) ---------- */
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); }
    return n;
  }
  function sv(tag, attrs, text) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); return n; };

  /* ---------- formatting ---------- */
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const fmtN = (x) => nf0.format(Math.round(x));
  const trim = (v, d = 2) => String(Number(Number(v).toFixed(d)));
  function fmtK(n) {
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return trim(n / 1e9, 2) + 'B';
    if (a >= 1e7) return trim(n / 1e6, 1) + 'M';
    if (a >= 1e6) return trim(n / 1e6, 2) + 'M';
    if (a >= 1e4) return trim(n / 1e3, 0) + 'K';
    return fmtN(n);
  }
  const fmtG = (frac) => '+' + (frac * 100).toFixed(frac < 0.00995 ? 3 : 2) + '%';
  const fmtPct = (p) => trim(p * 100, 0) + '%';
  const levelText = (enh, amp) => (amp > 0 ? 'Amplify ' + amp : '+' + enh);
  const joinOr = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : a.join(''));

  /* the two scales: Kinah per 1% damage, or per 100 Combat Power */
  const METRIC = {
    dmg: { per: 'per 1%', unit: '1% damage', head: 'Kinah per 1%', short: 'Per 1%', gainHead: 'Damage', lo: 2e5, hi: 3e8, start: 5e6, gain: (r) => fmtG(r.gain), sum: (r) => fmtG(r.sumGain), total: (u) => fmtG(u / 100) },
    cp: { per: 'per 100 CP', unit: '100 Combat Power', head: 'Kinah per 100 CP', short: 'Per 100 CP', gainHead: 'Combat Power', lo: 2e4, hi: 3e7, start: 1e6, gain: (r) => '+' + fmtN(r.cp), sum: (r) => '+' + fmtN(r.sumCp), total: (u) => '+' + fmtN(u * 100) }
  };

  /* ---------- sheets ---------- */
  const SKILL_CRIT = { paroxysmal: 300, shizukaziye: 300 }; // Marking Shot, not in the built-in Ranger sheets
  function mathSheet() {
    try { const d = JSON.parse(localStorage.getItem(MATH_KEY) || 'null'); return d && d.inputs && typeof d.inputs === 'object' ? Object.assign({}, Z.MODEL_DEFAULTS, d.inputs) : null; } catch (e) { return null; }
  }
  function sheetValues(key) {
    if (key === 'mine') { const m = mathSheet(); if (m) return m; }
    return (Z.PRESETS[key] || Z.PRESETS[DEFAULT]).values;
  }
  const critBuffOf = (key) => (key in SKILL_CRIT ? SKILL_CRIT[key] : num(sheetValues(key).critBuff));

  /* ---------- prices (prices.json, baked by fetch_prices.py) ---------- */
  let market = { read: null, servers: {} };
  const serverInfo = (id) => market.servers[String(id)] || null;
  const marketAmp = () => { const s = serverInfo(st.server); return s ? s.amp : 113000; };

  /* ---------- state ---------- */
  function defaults() {
    const gear = {};
    for (const s of K.SLOTS) gear[s.key] = { ilvl: 86, enh: 10, amp: 0, cap: 5, name: '', off: '', lines: null };
    return { v: 1, sheet: DEFAULT, metric: 'dmg', lam: { dmg: METRIC.dmg.start, cp: METRIC.cp.start }, server: '1102', name: '',
      prices: { amp: null, enh: 30, sync: 1000000 }, critBuff: critBuffOf(DEFAULT), skill: 0, held: 0, tier: 94, tab: 'weapon', pool: 'weapon', gear, who: '' };
  }
  /* a piece's Soul Binding lines as the lookup read them: [{ name, value, pct }], or null when set by hand */
  function cleanLines(a) {
    if (!Array.isArray(a)) return null;
    return a.slice(0, 8).filter((x) => x && typeof x.name === 'string').map((x) => ({ name: x.name.slice(0, 40), value: Number(x.value) || 0, pct: !!x.pct }));
  }
  function merge(d) {
    const b = defaults();
    if (!d || typeof d !== 'object' || d.v !== 1) return b;
    if (d.sheet === 'mine' ? !!mathSheet() : (Z.PRESETS[d.sheet] && d.sheet !== 'kr' && d.sheet !== 'global')) b.sheet = d.sheet;
    b.critBuff = critBuffOf(b.sheet);
    if (d.metric === 'cp') b.metric = 'cp';
    if (d.lam) for (const m of ['dmg', 'cp']) if (d.lam[m] > 0) b.lam[m] = Number(d.lam[m]);
    if (/^\d{4}$/.test(d.server)) b.server = d.server;
    if (typeof d.name === 'string') b.name = d.name.slice(0, 24);
    if (typeof d.who === 'string') b.who = d.who.slice(0, 80);
    if (d.prices) {
      if (d.prices.amp != null && d.prices.amp >= 0) b.prices.amp = Number(d.prices.amp);
      for (const k of ['enh', 'sync']) if (d.prices[k] >= 0) b.prices[k] = Number(d.prices[k]);
    }
    for (const k of ['critBuff', 'skill', 'held']) if (d[k] >= 0) b[k] = Number(d[k]);
    if (K.TIER[d.tier]) b.tier = Number(d.tier);
    if (K.SLOT[d.tab]) b.tab = d.tab;
    if (K.POOLS[d.pool]) b.pool = d.pool;
    if (d.gear) for (const s of K.SLOTS) {
      const g = d.gear[s.key]; if (!g) continue;
      const pc = K.piece(s.key, g);
      b.gear[s.key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: typeof g.name === 'string' ? g.name.slice(0, 60) : '', off: typeof g.off === 'string' ? g.off.slice(0, 120) : '', lines: cleanLines(g.lines) };
    }
    return b;
  }
  let st;
  try { st = merge(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { st = defaults(); }
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage can be unavailable */ } }, 400); }

  /* ---------- the sums ---------- */
  function ctx() {
    const v = Object.assign({}, sheetValues(st.sheet), { critBuff: st.critBuff });
    const s = A.toState(v), p = A.toParams(v);
    const prices = { enh: st.prices.enh, amp: st.prices.amp == null ? marketAmp() : st.prices.amp };
    const tracks = [];
    for (const sl of K.SLOTS) {
      const g = st.gear[sl.key];
      if (g.off) continue;
      tracks.push(K.track(A, s, p, K.piece(sl.key, g), prices));
    }
    const M = METRIC[st.metric], lam = st.lam[st.metric];
    return { s, p, prices, tracks, M, lam, plan: K.plan(tracks, lam, st.metric) };
  }
  const stretchName = (x) => (x.from === x.to ? x.to.label : x.from.label + ' to ' + x.to.label);

  /* ---------- rail ---------- */
  const lamToPos = (lam, M) => Math.round(1000 * Math.log(Math.min(M.hi, Math.max(M.lo, lam)) / M.lo) / Math.log(M.hi / M.lo));
  function posToLam(pos, M) {
    const x = M.lo * Math.pow(M.hi / M.lo, pos / 1000);
    const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1));
    return Math.round(x / m) * m;
  }
  function fillRail() {
    const sel = clear($('sheet'));
    for (const k of Object.keys(Z.PRESETS)) if (k !== 'kr' && k !== 'global') sel.append(h('option', { value: k }, Z.PRESETS[k].label));
    if (mathSheet()) sel.append(h('option', { value: 'mine' }, 'My Damage Math sheet'));
    sel.value = st.sheet;
    $('sheetNote').textContent = st.sheet === 'mine' ? 'The sheet you saved in Damage Math, as it stands now.' : 'A built-in sheet from Damage Math. Edit it there, then pick "My Damage Math sheet" here.';
    fillServers();
    $('f-name').value = st.name;
    $('f-metric').value = st.metric;
    $('f-enh').value = st.prices.enh; $('f-sync').value = st.prices.sync;
    $('f-critBuff').value = st.critBuff; $('f-skill').value = st.skill; $('f-held').value = st.held; $('f-tier').value = st.tier;
    syncRail();
  }
  function fillServers() {
    const sel = clear($('f-server')), groups = {};
    const ids = Object.keys(market.servers).sort();
    if (!ids.length) sel.append(h('option', { value: st.server }, 'Server ' + st.server));
    for (const id of ids) { const s = market.servers[id]; (groups[s.region] = groups[s.region] || []).push([id, s]); }
    for (const r of ['NAE', 'NAW', 'EU', 'LA', 'AS']) if (groups[r]) sel.append(h('optgroup', { label: r }, groups[r].map(([id, s]) => h('option', { value: id }, `${s.name} (${s.faction})`))));
    sel.value = st.server;
    if (sel.value !== st.server && sel.options.length) { st.server = sel.options[0].value; sel.value = st.server; }
  }
  /* the fields that follow something else: the price field and slider, and the Amplify Stone price */
  function syncRail() {
    const M = METRIC[st.metric];
    $('lamLabel').textContent = 'Kinah you would pay for ' + M.unit;
    if (document.activeElement !== $('f-lam')) $('f-lam').value = Math.round(st.lam[st.metric]);
    $('f-lamRange').value = lamToPos(st.lam[st.metric], M);
    const s = serverInfo(st.server), auto = st.prices.amp == null;
    if (document.activeElement !== $('f-amp')) $('f-amp').value = auto ? marketAmp() : st.prices.amp;
    const when = market.read ? new Date(market.read).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
    $('ampHint').textContent = s
      ? `Kinah. Lowest listing on ${s.name} (${s.faction}, ${s.region}), read ${when}: ${fmtN(s.amp)}.` + (auto ? '' : ' Clear the field to follow it.')
      : 'Kinah. No market price is on file for this server, so type your own.';
  }

  /* ---------- 1. the plan ---------- */
  function sel(id, values, value, label, onchange) {
    return h('label', null, label, h('select', { id, onchange: (e) => onchange(Number(e.target.value)) },
      values.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
  }
  function setGear(key, patch) {
    const g = Object.assign({}, st.gear[key], patch);
    if (patch.ilvl != null) g.cap = K.ampCap(patch.ilvl);
    if (patch.amp > 0) g.enh = 15;
    if (g.enh < 15) g.amp = 0;
    const pc = K.piece(key, g);
    st.gear[key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: patch.ilvl != null ? '' : g.name, off: '', lines: patch.ilvl != null ? null : g.lines }; // a new item level is another piece
    save(); render();
  }
  /* The Sync plan on a card. Sync is always judged by damage, at your price for 1% damage, whatever the steps are ranked by. */
  const URGENCY = { high: ['High', 3], medium: ['Medium', 2], low: ['Low', 1], none: ['None', 0] };
  const lineText = (ln) => `${ln.name} ${trim(ln.value)}${ln.pct ? '%' : ''}`;
  function syncBox(tr) {
    const pc = tr.piece, g = st.gear[pc.slot], pool = tr.slot.pool, lam = st.lam.dmg;
    const a = K.syncAdvice(A, C.s, C.p, pool, { tier: pc.ilvl, skill: st.skill / 100, cost: st.prices.sync, lam, lines: g.lines, held: st.held / 100 });
    const [word, pips] = URGENCY[a.urgency], r = a.pick;
    const txt = h('p', { class: 'sync-t' });
    if (a.known && !a.give) txt.append('Only +1 skill lines here, and the page does not price those.');
    else {
      if (a.give) txt.append('Reroll ', h('b', { text: lineText(a.give) }), a.give.gain > 0 ? `, your weakest line (${fmtG(a.give.gain)} at its best). ` : ', which adds no damage here. ');
      else txt.append(st.held > 0 ? `Reroll a line worth ${trim(st.held)}% or less. ` : 'Reroll a line that adds no damage. ');
      if (r) txt.append('Stop at ', h('b', { text: acceptText(r) }), a.best ? '.' : '. That costs more than your price.');
      else txt.append('No line on this slot\u2019s list beats it.');
      const guess = r ? r.accept.filter((x) => x.est && x.gain > 0).map((x) => x.label) : [];
      if (guess.length) txt.append(` The range of ${joinOr(guess)} is an estimate.`);
    }
    const dl = h('dl');
    if (r) {
      dl.append(h('dt', { text: 'Syncs' }), h('dd', { text: `${trim(r.syncs, 1)} (${fmtK(r.kinah)})` }));
      dl.append(h('dt', { text: 'Adds' }), h('dd', { text: fmtG(r.eGain) }));
      dl.append(h('dt', { text: 'Kinah per 1%' }), h('dd', { text: fmtK(r.rate) }));
    }
    return h('div', { class: 'sync u-' + a.urgency },
      h('p', { class: 'sync-h' }, h('span', { text: 'Sync' }),
        h('span', { class: 'urg', title: 'How much a Sync matters here: high when it costs half your price or less for 1% damage, medium when it pays at your price, low when it costs up to four times your price, none past that or when no line beats what you hold.' },
          h('i', { class: 'pips', 'aria-hidden': 'true', text: '\u25CF'.repeat(pips) + '\u25CB'.repeat(3 - pips) }), ' ' + word)),
      txt, r ? dl : null,
      r ? h('button', { class: 'btn sm open', type: 'button', onclick: () => {
        st.pool = pool; if (K.TIER[pc.ilvl]) st.tier = pc.ilvl; st.held = Math.round(a.held * 10000) / 100;
        save(); fillRail(); render(); $('sync').scrollIntoView({ behavior: 'smooth' });
      } }, 'Sync table') : null);
  }
  function card(pick, c) {
    const tr = pick.track, pc = tr.piece, key = pc.slot, M = c.M, g = st.gear[key];
    const done = !tr.rows.length, last = pick.last, flat = tr.slot.fam === 'armour' && st.metric === 'dmg';
    const now = h('div', { class: 'now' },
      sel('g-' + key + '-ilvl', K.ILVLS.map((v) => [v, String(v)]), pc.ilvl, 'Item level', (v) => setGear(key, { ilvl: v })),
      sel('g-' + key + '-enh', Array.from({ length: 16 }, (_, i) => [i, '+' + i]), pc.enh, 'Enhance', (v) => setGear(key, { enh: v, amp: 0 })),
      sel('g-' + key + '-amp', Array.from({ length: pc.cap + 1 }, (_, i) => [i, i ? String(i) : 'none']), pc.amp, 'Amplify', (v) => setGear(key, { amp: v })));
    const to = flat ? h('p', { class: 'to hold', text: 'Enhance and Amplify add no damage' })
      : done ? h('p', { class: 'to hold', text: 'Done: nothing left to raise' })
      : last ? h('p', { class: 'to' }, 'Go to ', h('b', { text: last.label }))
        : h('p', { class: 'to hold', text: 'Stay at ' + levelText(pc.enh, pc.amp) });
    const dl = h('dl');
    const row = (k, v) => dl.append(h('dt', { text: k }), h('dd', { text: v }));
    if (last) { row('Costs', fmtK(last.sumCost)); row('Adds', M.sum(last)); row('Dearest part', fmtK(pick.stop.rate) + ' ' + M.per); }
    if (pick.next) row('Next: ' + stretchName(pick.next), fmtK(pick.next.rate) + ' ' + M.per);
    else if (!done && last) row('After that', 'nothing left');
    return h('article', { class: 'card' + (last ? ' go' : '') },
      h('div', { class: 'card-top' }, h('h3', { text: tr.slot.name }), g.name ? h('span', { class: 'nm', title: g.name, text: g.name }) : null),
      now, to, flat ? null : dl,
      !flat && tr.rows.some((r) => r.est) ? h('p', { class: 'est', text: 'Attack per level is an estimate at this item level.' }) : null,
      done || flat ? null : h('button', { class: 'btn sm open', type: 'button', onclick: () => { st.tab = key; save(); render(); $('piece').scrollIntoView({ behavior: 'smooth' }); } }, 'Level by level'),
      syncBox(tr));
  }
  function offCard(sl) {
    const g = st.gear[sl.key];
    return h('article', { class: 'card' },
      h('div', { class: 'card-top' }, h('h3', { text: sl.name }), g.name ? h('span', { class: 'nm', title: g.name, text: g.name }) : null),
      h('p', { class: 'est', text: g.off }),
      h('button', { class: 'btn sm open', type: 'button', onclick: () => setGear(sl.key, { ilvl: 86, enh: 0, amp: 0 }) }, 'Chart a piece here anyway'));
  }
  function renderPlan(c) {
    const M = c.M, P = c.plan;
    const picks = {}; for (const pk of P.picks) picks[pk.track.piece.slot] = pk;
    const dmgCards = clear($('cards')), armCards = clear($('armourCards'));
    let steps = 0, pieces = 0, enhSt = 0, ampSt = 0, kinah = 0, worst = 0, dear = null;
    for (const sl of K.SLOTS) {
      const pk = picks[sl.key], arm = sl.fam === 'armour';
      (arm ? armCards : dmgCards).append(pk ? card(pk, c) : offCard(sl));
      if (!pk || !pk.last) continue;
      pieces++;
      for (const r of pk.track.rows) {
        if (r.level > pk.last.level) break;
        steps++; kinah += r.kinahOnly; worst += r.worstCost;
        if (r.stone === 'amp') ampSt += r.stonesExp; else enhSt += r.stonesExp;
      }
      if (!dear || pk.stop.rate > dear.stop.rate) dear = pk;
    }
    $('armourNote').textContent = st.metric === 'dmg'
      ? 'Armour’s Enhance and Amplify add Defense, HP and Damage Tolerance, not damage, so only its Sync is rated here. Set "Rank steps by" to Combat Power to chart its levels. The belt has no Sync lines. The Revelation Amulet and Clash Runes do add damage, but their costs are not read yet.'
      : 'Armour charted by Combat Power, with stats per level read at item level 86 and scaled for the others. The belt, amulet and runes are not charted.';
    const unitsGain = st.metric === 'cp' ? P.cp / 100 : P.gain * 100;
    const tiles = clear($('tiles'));
    const tile = (k, v, s) => tiles.append(h('div', { class: 'tile' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: v }), h('p', { class: 's', text: s })));
    tile(M.gainHead, M.total(unitsGain), st.metric === 'cp' ? 'and ' + fmtG(P.gain) + ' damage' : 'on this sheet, against its boss');
    tile('Cost', fmtK(P.cost), unitsGain > 0 ? fmtK(P.cost / unitsGain) + ' ' + M.per + ' on average' : 'nothing to buy');
    tile('Kinah fees', fmtK(kinah), `${steps} step${steps === 1 ? '' : 's'} on ${pieces} piece${pieces === 1 ? '' : 's'}`);
    tile('Enhance Stones', fmtN(enhSt), `counted at ${trim(c.prices.enh)} Kinah each`);
    tile('Amplify Stones', fmtN(ampSt), `at ${fmtN(c.prices.amp)} Kinah each`);
    tile('With bad luck', fmtK(worst), 'if every try waits for pity');

    $('heroK').textContent = `At ${fmtK(c.lam)} Kinah ${M.per === 'per 1%' ? 'per 1% damage' : M.per}`;
    const hv = clear($('heroV')), cheapest = P.ladder[0];
    if (pieces) hv.append(h('b', { text: M.total(unitsGain) }), st.metric === 'cp' ? ' Combat Power for ' : ' damage for ', h('b', { text: fmtK(P.cost) }), ' Kinah');
    else hv.append(cheapest ? 'Nothing is that cheap' : 'Nothing left to raise');
    const next = P.ladder.find((x) => x.rate > c.lam);
    $('heroS').textContent = pieces
      ? `${steps} step${steps === 1 ? '' : 's'} on ${pieces} piece${pieces === 1 ? '' : 's'}. The dearest is ${dear.track.slot.name} ${stretchName(dear.stop)} at ${fmtK(dear.stop.rate)} ${M.per}.` + (next ? ` Next up: ${next.slot.name} ${stretchName(next)} at ${fmtK(next.rate)}.` : '')
      : cheapest ? `Your cheapest open step is ${cheapest.slot.name} ${stretchName(cheapest)} at ${fmtK(cheapest.rate)} ${M.per}.` : 'Every charted piece is at its cap.';
    $('planNote').textContent = 'Costs are averages over many tries and count stones at the prices on the left. A step on one piece is priced as if the others stay where they are. '
      + `Sync is rated at ${fmtK(st.prices.sync)} Kinah a Sync against your price of ${fmtK(st.lam.dmg)} for 1% damage: high when it costs half that or less, medium when it pays, low up to four times that, none past it or when no line beats what you hold. Syncs and their Kinah are averages. `
      + (K.SLOTS.some((sl) => st.gear[sl.key].lines) ? 'The line to reroll is the weakest stat line the lookup read; +1 skill lines are left alone.' : 'Look your character up to have the page pick the line to reroll on each piece.');
  }

  /* ---------- 2. every step ---------- */
  function renderLadder(c) {
    const M = c.M, L = c.plan.ladder;
    clear($('ladderTbl').tHead).append(h('tr', null, h('th', { text: 'Step' }), h('th', { text: M.head }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: 'Cost' }), h('th', { class: 'r', text: 'Running cost' }), h('th', { class: 'r', text: 'Running ' + M.gainHead.toLowerCase() })));
    const body = clear($('ladderTbl').tBodies[0]);
    const max = L.reduce((m, x) => Math.max(m, x.rate), 0), lo = L.length ? L[0].rate : 1;
    const width = (r) => (max > lo ? 8 + 92 * Math.log(r / lo) / Math.log(max / lo) : 50);
    let cost = 0, gain = 0, cut = false;
    const cutRow = () => { cut = true; body.append(h('tr', { class: 'cut' }, h('td', { colspan: 6, text: `Your price: ${fmtK(c.lam)} ${M.per}` }))); };
    for (const x of L) {
      if (!cut && x.rate > c.lam) cutRow();
      cost += x.cost; gain += x.gain;
      body.append(h('tr', { class: x.rate <= c.lam ? 'in' : null },
        h('td', { class: 'nw' }, h('b', { text: x.slot.name }), ' ' + stretchName(x)),
        h('td', { class: 'bar' }, h('i', { style: `width:${width(x.rate).toFixed(0)}px`, 'aria-hidden': 'true' }), h('span', { class: 'num', text: fmtK(x.rate) })),
        h('td', { class: 'r', text: M.total(x.gain) }),
        h('td', { class: 'r', text: fmtK(x.cost) }),
        h('td', { class: 'r', text: fmtK(cost) }),
        h('td', { class: 'r', text: M.total(gain) })));
    }
    if (!cut && L.length) cutRow();
    if (!L.length) body.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'No open steps: every charted piece is at its cap.' })));
    $('ladderNote').textContent = 'A row that spans levels, such as "+13 to Amplify 2", is a stretch to take whole or not at all. Bars are on a log scale.';
  }

  /* ---------- 3. level by level ---------- */
  function renderPiece(c) {
    const M = c.M, charted = c.tracks.filter((t) => t.slot.fam !== 'armour' || st.metric === 'cp');
    let tr = charted.find((t) => t.piece.slot === st.tab) || charted.find((t) => t.rows.length) || charted[0];
    const tabs = clear($('pieceTabs'));
    for (const t of charted) tabs.append(h('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': t === tr ? 'true' : 'false', onclick: () => { st.tab = t.piece.slot; save(); render(); } }, t.slot.name));
    const head = clear($('pieceTbl').tHead), body = clear($('pieceTbl').tBodies[0]);
    if (!tr) { clear($('curve')).style.display = 'none'; $('pieceNote').textContent = 'No piece to chart.'; return; }
    const pick = c.plan.picks.find((p) => p.track === tr), ends = new Set(pick.stretches.map((x) => x.to.level));
    const target = pick.last ? pick.last.level : -1;
    head.append(
      h('tr', null, h('th'), h('th', { class: 'grp-h', colspan: 5, text: 'This step' }), h('th', { class: 'grp-h sep', colspan: 4, text: 'From today' })),
      h('tr', null, h('th', { text: 'Level' }), h('th', { class: 'r', text: 'Chance' }), h('th', { class: 'r', text: 'One try' }), h('th', { class: 'r', text: 'Cost' }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: M.short }),
        h('th', { class: 'r sep', text: 'Cost' }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: M.short }), h('th', { class: 'r', text: 'Bad luck' })));
    const unit = (r) => (st.metric === 'cp' ? r.cp / 100 : r.gain * 100), sumUnit = (r) => (st.metric === 'cp' ? r.sumCp / 100 : r.sumGain * 100);
    for (const r of tr.rows) {
      const cls = [r.level <= target ? 'in' : '', ends.has(r.level) ? 'stop' : '', r.level === target ? 'target' : ''].filter(Boolean).join(' ');
      body.append(h('tr', { class: cls || null },
        h('td', { class: 'nw' }, r.label, r.level === target ? h('span', { class: 'sub', text: 'stop here at your price' }) : ends.has(r.level) ? h('span', { class: 'sub', text: 'a place to stop' }) : null),
        h('td', { class: 'r' }, fmtPct(r.chance), r.maxTries > 1 ? h('span', { class: 'sub', text: `${trim(r.tries, 2)} tries, max ${r.maxTries}` }) : null),
        h('td', { class: 'r' }, fmtK(r.kinah), h('span', { class: 'sub', text: `+ ${fmtN(r.stones)} stones` })),
        h('td', { class: 'r', text: fmtK(r.cost) }),
        h('td', { class: 'r', text: M.gain(r) }),
        h('td', { class: 'r', text: unit(r) > 0 ? fmtK(r.cost / unit(r)) : '—' }),
        h('td', { class: 'r sep', text: fmtK(r.sumCost) }),
        h('td', { class: 'r', text: M.sum(r) }),
        h('td', { class: 'r', text: sumUnit(r) > 0 ? fmtK(r.sumCost / sumUnit(r)) : '—' }),
        h('td', { class: 'r', text: fmtK(r.sumWorst) })));
    }
    if (!tr.rows.length) body.append(h('tr', null, h('td', { colspan: 10, class: 'dim', text: 'This piece is at its cap.' })));
    drawCurve(tr, ends, sumUnit, M);
    const g = st.gear[tr.piece.slot], est = tr.rows.some((r) => r.est);
    $('pieceNote').textContent = `${tr.slot.name}${g.name ? ' (' + g.name + ')' : ''}, item level ${tr.piece.ilvl}, from ${levelText(tr.piece.enh, tr.piece.amp)}. Stones are Enhance Stones up to +15 and Amplify Stones after. Bold rows are places to stop: every level between two of them is dearer for what it adds than the level that follows it.`
      + (tr.piece.cap < 5 ? ` Amplify stops at ${tr.piece.cap} on this piece.` : '') + (est ? ' Attack per level is an estimate at this item level.' : '');
  }
  function drawCurve(tr, ends, sumUnit, M) {
    const svg = clear($('curve'));
    svg.style.display = tr.rows.length ? '' : 'none';
    if (!tr.rows.length) return;
    const W = 720, H = 260, L = 54, R = 20, T = 16, B = 34;
    const xmax = tr.rows[tr.rows.length - 1].sumCost, ymax = sumUnit(tr.rows[tr.rows.length - 1]) || 1;
    const X = (v) => L + (W - L - R) * v / xmax, Y = (v) => H - B - (H - T - B) * v / ymax;
    for (let i = 0; i <= 4; i++) {
      const y = ymax * i / 4, x = xmax * i / 4;
      svg.append(sv('line', { class: 'grid', x1: L, x2: W - R, y1: Y(y), y2: Y(y) }));
      svg.append(sv('text', { class: 'ax-t', x: L - 8, y: Y(y) + 4, 'text-anchor': 'end' }, st.metric === 'cp' ? fmtN(y * 100) : trim(y, y < 2 ? 2 : 1) + '%'));
      svg.append(sv('text', { class: 'ax-t', x: X(x), y: H - B + 16, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle' }, fmtK(x)));
    }
    svg.append(sv('line', { class: 'axis', x1: L, x2: W - R, y1: H - B, y2: H - B }));
    svg.append(sv('text', { class: 'ax-title', x: W - R, y: H - 4, 'text-anchor': 'end' }, 'Kinah spent from today'));
    const pts = [[0, 0]].concat(tr.rows.map((r) => [r.sumCost, sumUnit(r)]));
    svg.append(sv('polyline', { class: 'hull', points: [[0, 0]].concat(tr.rows.filter((r) => ends.has(r.level)).map((r) => [r.sumCost, sumUnit(r)])).map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ') }));
    svg.append(sv('polyline', { class: 'line', points: pts.map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ') }));
    let lastX = -99;
    for (const r of tr.rows) {
      const x = X(r.sumCost), y = Y(sumUnit(r)), stop = ends.has(r.level);
      svg.append(sv('circle', { class: 'dot' + (stop ? ' stop' : ''), cx: x, cy: y, r: stop ? 5 : 3.5 }));
      if (x - lastX > 34 || stop && x - lastX > 22) { svg.append(sv('text', { class: 'mark' + (stop ? ' stop' : ''), x: Math.min(x, W - R - 2), y: y - 9, 'text-anchor': x > W - 90 ? 'end' : 'middle' }, r.amp ? 'Amp ' + r.n : r.label)); lastX = x; }
    }
  }

  /* ---------- 4. sync ---------- */
  function acceptText(rule) {
    const names = rule.accept.filter((x) => x.gain > 0).map((x) => x.label);
    return names.length > 4 ? `any of ${names.length} lines: ${names.slice(0, 3).join(', ')} …` : joinOr(names);
  }
  function renderSync(c) {
    const lam = st.lam.dmg, cost = st.prices.sync, held = st.held / 100, opts = { tier: st.tier, skill: st.skill / 100 };
    const body = clear($('syncTbl').tBodies[0]);
    let shown = null;
    for (const pool of Object.keys(K.POOLS)) {
      const outs = K.syncOutcomes(A, c.s, c.p, pool, opts), rules = K.syncRules(outs, cost, held);
      const best = K.bestSync(rules, lam), r = best || K.cheapestSync(rules);
      if (pool === st.pool) shown = { outs, rules, pick: r, best };
      body.append(h('tr', { class: pool === st.pool ? 'on' : null, tabindex: 0, onclick: () => { st.pool = pool; save(); render(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.pool = pool; save(); render(); } } },
        h('td', { text: K.POOL_NAMES[pool] }),
        h('td', { text: r ? acceptText(r) : 'no line beats the one you hold' }),
        h('td', { class: 'r', text: r ? trim(r.syncs, 1) : '—' }),
        h('td', { class: 'r', text: r ? fmtK(r.kinah) : '—' }),
        h('td', { class: 'r', text: r ? fmtG(r.eGain) : '—' }),
        h('td', { class: 'r', text: r ? fmtK(r.rate) : '—' }),
        h('td', { class: best ? 'yes' : 'dim', text: best ? 'Worth it' : 'Too dear' })));
    }
    $('syncH').textContent = `${K.POOL_NAMES[st.pool]}: where to set the bar`;
    const lb = clear($('syncLines').tBodies[0]);
    for (const o of shown.outs) lb.append(h('tr', null,
      h('td', null, o.label, o.est ? h('span', { class: 'dim', text: ' (range is an estimate)' }) : null),
      h('td', { class: 'r', text: o.hi != null ? `${trim(o.lo)}${o.unit} to ${trim(o.hi)}${o.unit}` : '—' }),
      h('td', { class: 'r', text: trim(o.prob * 100, 1) + '%' }),
      h('td', { class: 'r' + (o.gain > 0 ? '' : ' dim'), text: o.gain > 0 ? fmtG(o.gain) : 'none' })));
    const rb = clear($('syncRules').tBodies[0]);
    for (const r of shown.rules) {
      const worst = r.accept.reduce((m, x) => (x.gain < m.gain ? x : m), r.accept[0]);
      rb.append(h('tr', { class: shown.pick && r.threshold === shown.pick.threshold ? 'best' : null },
        h('td', { text: r.accept.length > 1 ? worst.label + ' or better' : worst.label + ' only' }),
        h('td', { class: 'r', text: trim(r.pAcc * 100, 1) + '%' }),
        h('td', { class: 'r', text: trim(r.syncs, 1) }),
        h('td', { class: 'r', text: fmtK(r.kinah) }),
        h('td', { class: 'r', text: fmtG(r.eGain) }),
        h('td', { class: 'r', text: fmtK(r.rate) })));
    }
    if (!shown.rules.length) rb.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'No line in this list beats the one you hold.' })));
    $('syncNote').textContent = `Priced at ${fmtK(cost)} Kinah a Sync and judged at ${fmtK(lam)} Kinah per 1% damage. The highlighted row ${shown.best ? 'leaves the most behind at that price' : 'is the cheapest per 1%; none pays at that price'}. `
      + (st.pool === 'bracelet' ? 'Bracelets roll eight deity stats and no skill lines; the two that add no damage here are folded into one row.' : 'The game may leave out stats the piece already has, which would lift each chance a little.');
  }

  /* ---------- lookup ---------- */
  let looking = false;
  async function lookup() {
    const name = $('f-name').value.trim();
    if (!name || looking) return;
    looking = true; $('lookupBtn').disabled = true;
    const note = $('lookupNote'); note.textContent = 'Reading ' + name + ' …';
    try {
      const res = await fetch(`${LOOKUP}?server=${encodeURIComponent(st.server)}&name=${encodeURIComponent(name)}`).catch(() => { throw new Error('Could not reach the lookup.'); });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d || !d.ok) throw new Error(d && d.error ? d.error : 'The lookup did not answer.');
      const byPos = {}; for (const g of d.gear) byPos[g.pos] = g;
      const skipped = [];
      for (const sl of K.SLOTS) {
        const g = byPos[sl.pos[0]];
        if (!g) { st.gear[sl.key] = Object.assign({}, st.gear[sl.key], { name: '', lines: null, off: 'Nothing is worn in this slot.' }); continue; }
        const ok = g.grade === 'Unique' && g.capEnh === 15 && K.ILVLS.indexOf(g.ilvl) >= 0;
        if (!ok) { st.gear[sl.key] = { ilvl: 86, enh: 0, amp: 0, cap: 5, name: g.name, lines: null, off: `${g.gradeName || g.grade}, item level ${g.ilvl}: not charted. The costs here are read for Unique gear at item level 62 and up.` }; skipped.push(g.name); continue; }
        const pc = K.piece(sl.key, { ilvl: g.ilvl, enh: g.enh, amp: g.amp, cap: g.capAmp });
        st.gear[sl.key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: g.name, off: '',
          lines: cleanLines((g.lines || []).map((l) => ({ name: l.name, value: parseFloat(l.value), pct: /%/.test(String(l.value)) }))) };
      }
      st.name = name;
      st.tab = '';
      st.who = `${d.character.name}, ${d.character.className}, ${fmtN(d.character.cp)} Combat Power on ${d.character.serverName}.`;
      note.textContent = 'Read ' + st.who + (skipped.length ? ` Not charted: ${skipped.join(', ')}.` : '') + ' Damage per stat still comes from the sheet above.';
      save(); render();
    } catch (e) {
      note.textContent = (e && e.message ? e.message : 'The lookup failed.') + ' You can set each piece by hand below.';
    }
    looking = false; $('lookupBtn').disabled = false;
  }

  /* ---------- wiring ---------- */
  let C = null; // the sums behind the last render
  function render() {
    syncRail();
    const c = C = ctx();
    renderPlan(c); renderLadder(c); renderPiece(c); renderSync(c);
  }
  function bindNum(id, set) {
    $(id).addEventListener('input', (e) => { set(e.target.value === '' ? null : Math.max(0, num(e.target.value))); save(); render(); });
  }
  function wire() {
    $('sheet').addEventListener('change', (e) => { st.sheet = e.target.value; st.critBuff = critBuffOf(st.sheet); save(); fillRail(); render(); });
    $('f-server').addEventListener('change', (e) => { st.server = e.target.value; save(); render(); });
    $('f-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') lookup(); });
    $('f-name').addEventListener('input', (e) => { st.name = e.target.value.slice(0, 24); save(); });
    $('lookupBtn').addEventListener('click', lookup);
    $('f-metric').addEventListener('change', (e) => { st.metric = e.target.value === 'cp' ? 'cp' : 'dmg'; save(); render(); });
    bindNum('f-lam', (v) => { if (v > 0) st.lam[st.metric] = v; });
    $('f-lamRange').addEventListener('input', (e) => { st.lam[st.metric] = posToLam(num(e.target.value), METRIC[st.metric]); save(); render(); });
    bindNum('f-amp', (v) => { st.prices.amp = v; });
    $('f-amp').addEventListener('blur', syncRail);
    bindNum('f-enh', (v) => { st.prices.enh = v || 0; });
    bindNum('f-sync', (v) => { st.prices.sync = v || 0; });
    bindNum('f-critBuff', (v) => { st.critBuff = v || 0; });
    bindNum('f-skill', (v) => { st.skill = v || 0; });
    bindNum('f-held', (v) => { st.held = v || 0; });
    $('f-tier').addEventListener('change', (e) => { st.tier = Number(e.target.value); save(); render(); });
  }

  fillRail(); wire(); render();
  if (st.who) $('lookupNote').textContent = 'Last read: ' + st.who + ' Damage per stat still comes from the sheet above.';
  fetch('prices.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || !d.servers) return;
    market = d; fillServers(); render();
  }).catch(() => { /* the page works on the built-in price */ });
})();
