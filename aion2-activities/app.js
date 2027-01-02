/* Aion 2 Activity Values: the page. All the maths is in model.js. */
(function () {
  'use strict';
  const M = window.A2ACT, KEY = 'aion2-activities-v1';
  const $ = (id) => document.getElementById(id);
  const CPS = [150000, 180000, 200000, 220000, 240000, 260000, 280000, 300000];
  const PLANNER_MATS = { curse: 'curse', mind: 'mind', will: 'will', ego: 'ego', fmind: 'fmind', stone: 'ultimate' };
  const VERDICT = { do: ['▲', 'Worth it'], even: ['●', 'Same as gathering'], skip: ['▼', 'Gather instead'], base: ['◆', 'The baseline'], spare: ['●', 'Spare energy only'] };
  const GROUPS = [
    ['Gear and artwork', [['gold', 'Tradable gold piece'], ['goldAcc', 'Field boss gold accessory'], ['sync', 'Bound gold or Sync Stone'], ['scrap', 'Artwork Scrap'],
      ['artGartua', 'Artwork: Eternal Gartua'], ['artTop', 'Artwork: Kashapa, Dartan, Lagta'], ['artLow', 'Artwork: other bosses'], ['wings', 'Dungeon wings'], ['art', 'Dungeon artwork']]],
    ['Materials', [['curse', 'Maddened Wrathful Curse', 1], ['ego', 'Wrathful Ego', 1], ['mind', 'Wrathful Mind', 1], ['will', 'Wrathful Will', 1], ['boundMat', 'Bound Ego, Mind or Will, to you'], ['amp', 'Amplify Stone (Unique)', 1],
      ['essence', 'Balaur\'s Essence', 1], ['refining', 'Refining Stone', 1], ['expert', 'Expert\'s Refining Stone', 1], ['artisan', 'Artisan\'s Refining Stone', 1],
      ['ultimate', 'Artisan\'s Ultimate', 1], ['stoneLow', 'Lesser Manastone or Soulstone'], ['enh', 'Enhance Stone'], ['stigma', 'Stigma Shard'], ['codex', 'Soul Codex'], ['crystal', 'Soul Crystal'], ['silentium', 'Silentium'], ['spirit', 'Spiritstone'],
      ['ap', 'Abyss Point'], ['oath', 'Oath Coin: Season 2'], ['epic', 'Tradable Epic gear'], ['arcana', 'Unique Arcana card']]],
    ['Hidden Cube', [['cubeWing', 'Wing chance, %'], ['wingLove', 'Radiant Love Wings'], ['wingMotif', 'Ornate Golden Motif Wings'], ['cubeEmote', 'Emote chance, %'], ['emote', 'Emote'], ['cubeSkin', 'Skin chance, %'], ['skin', 'Skin']]],
    ['Logs and Odyle', [['log', 'Yggdrasil Log', 1], ['logFine', 'Fine Yggdrasil Log', 1], ['logPure', 'Pure Yggdrasil Log', 1], ['logRadiant', 'Radiant Yggdrasil Log', 1],
      ['odyle', 'Odyle', 1], ['odyleFine', 'Fine Odyle', 1], ['odylePure', 'Pure Odyle', 1], ['odyleRadiant', 'Radiant Odyle', 1]]],
    ['How you play', [['lootRolls', 'Loot rolls per 80 energy'], ['kinaRate', 'Weekly dungeon Kina rate, %'], ['setup', 'Minutes between dungeon runs'], ['gathers', 'Gathers to the cap'],
      ['golds', 'Golds in a Kina cap run'], ['forceSize', 'Players rolling on boss loot'], ['fee', 'Market fee, %'], ['energyBuy', 'Cost of 1 Odyle Energy']]],
  ];

  let st = { cp: 180000, server: '1102', own: {}, min: {}, df: false, bm: true }, market = null;
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (o && typeof o === 'object') st = { cp: +o.cp || 180000, server: String(o.server || '1102'), own: Object(o.own), min: Object(o.min), df: !!o.df, bm: o.bm !== false };
  } catch (e) { /* no saved state */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private window */ } };

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const kina = (v) => {
    const a = Math.abs(v), t = a >= 999500 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M' : a >= 1000 ? Math.round(a / 1000) + 'K' : String(Math.round(a));
    return (v < 0 ? '−' : '') + t;
  };
  const mins = (v) => (v < 1 ? Math.round(v * 60) + ' s' : v >= 120 ? +(v / 60).toFixed(1) + ' h' : +v.toFixed(1) + ' min');
  const qty = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(3)));

  /** the chosen server's live prices, by model key */
  function live() {
    const s = market && market.servers[st.server], out = {};
    if (!s) return out;
    if (s.amp) out.amp = s.amp;
    for (const k in PLANNER_MATS) if (s.mats && s.mats[k]) out[PLANNER_MATS[k]] = s.mats[k];
    if (s.stones && s.stones['mana:intermediate']) out.stoneMid = s.stones['mana:intermediate'];
    if (s.stones && s.stones['soul:intermediate']) out.soulMid = s.stones['soul:intermediate'];
    for (const k in s.act) if (k in M.PRICES) out[k] = s.act[k];
    return out;
  }

  function buildRail() {
    $('groups').innerHTML = GROUPS.map(([title, fields]) => `<details class="grp"><summary>${title}</summary><div class="grp-body">${fields.map(([k, label]) =>
      `<div class="fld"><label for="f-${k}">${esc(label)}</label><input type="number" id="f-${k}" data-k="${k}" min="0" step="any" inputmode="decimal"></div>`).join('')}</div></details>`).join('');
    $('groups').addEventListener('input', (e) => {
      const k = e.target.dataset.k, v = parseFloat(e.target.value);
      if (!k) return;
      if (isFinite(v) && v >= 0) st.own[k] = v; else delete st.own[k];
      save(); render();
    });
    $('groups').addEventListener('change', fillRail);
  }
  function fillRail() {
    const now = Object.assign({}, M.PRICES, M.SETTINGS, live(), st.own);
    document.querySelectorAll('#groups input').forEach((i) => { if (i !== document.activeElement) i.value = now[i.dataset.k]; });
  }

  function rowHtml(a, max, base) {
    const sub = [a.version, a.often].filter(Boolean).join(' · ');
    if (!a.open) return `<div class="act locked"><div class="act-locked">${esc(a.name)}<span class="act-sub">Opens at ${a.gate / 1000}K Combat Power</span></div></div>`;
    const v = VERDICT[a.verdict];
    return `<details class="act ${a.verdict}" data-id="${a.id}"><summary>
      <span class="act-name">${esc(a.name)}<span class="act-sub">${esc(sub)}</span>${a.also ? `<span class="act-also"><b>Not in the number:</b> ${esc(a.also)}</span>` : ''}</span>
      <span class="act-bar" aria-hidden="true"><span class="act-fill" style="width:${(100 * a.perMin / max).toFixed(2)}%"></span><span class="act-mark" style="left:${(100 * base / max).toFixed(2)}%"></span></span>
      <span class="act-val">${kina(a.perMin)}<small>a minute</small></span>
      <span class="act-verdict"><i aria-hidden="true">${v[0]}</i>${v[1]}</span></summary>
      <div class="act-body">
        <label class="act-time">Minutes it takes you <input type="number" data-min="${a.id}" min="0.1" step="any" value="${+a.min.toFixed(2)}" inputmode="decimal"></label>
        <div class="tbl-wrap"><table><thead><tr><th>Reward</th><th class="r">Average</th><th class="r">Each</th><th class="r">Worth</th></tr></thead>
        <tbody>${a.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="r dim">${qty(r.qty)}</td><td class="r dim">${kina(r.each)}</td><td class="r">${kina(r.value)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">Total in ${mins(a.min)}</td><td class="r">${kina(a.value)}</td></tr>
        ${a.baseline ? '' : `<tr><td colspan="3">${a.surplus >= 0 ? 'More' : 'Less'} than gathering for that long</td><td class="r">${kina(Math.abs(a.surplus))}</td></tr>`}</tfoot></table></div>
      </div></details>`;
  }

  function render() {
    const all = Object.assign({}, live(), st.own), prices = {}, settings = { damageForce: st.df, countBound: st.bm, eventOn: Date.now() < Date.UTC(2027, 0, 7) };
    for (const k in all) (k in M.PRICES ? prices : settings)[k] = all[k];
    settings.forceSize = Math.max(1, settings.forceSize || M.SETTINGS.forceSize);
    const r = M.evaluate(st.cp, prices, settings, st.min);
    const openIds = new Set([...document.querySelectorAll('.act[open]')].map((d) => d.dataset.id));

    document.querySelectorAll('.cp-chip').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.cp === st.cp)));
    if (document.activeElement !== $('cp')) $('cp').value = st.cp;

    const e80 = r.list.filter((a) => a.open && a.energy).sort((a, b) => b.per80 - a.per80);
    const top = e80.filter((a) => a.often === 'As energy allows')[0];
    $('heroV').innerHTML = `<b>${kina(r.perEnergy * 80)} Kina</b>`;
    $('heroS').textContent = top ? `Spent in ${top.name} (${top.version}), after paying your time at ${kina(r.base)} a minute.`
      : 'What it costs to buy. Conquest and Transcendence open at 180K.';
    $('rankNote').innerHTML = `Gathering to the cap pays <strong>${kina(r.base)} a minute</strong>, so that is the price of your time. The dashed line marks it.`;

    const shown = r.list.filter((a) => a.open), max = Math.max(...shown.map((a) => a.perMin), r.base);
    $('list').innerHTML = r.list.map((a) => rowHtml(a, max, r.base)).join('');
    document.querySelectorAll('details.act').forEach((d) => { if (openIds.has(d.dataset.id)) d.open = true; });

    $('tickets').innerHTML = r.tickets.map((t) => `<tr><td>${esc(t.name)}</td><td class="r strong">${t.worth === null ? 'Opens at 50K' : kina(t.worth)}</td></tr>`).join('');
    $('energy').innerHTML = e80.length ? e80.map((a) => `<tr${a === top ? ' class="best"' : ''}><td>${esc(a.name)}<span class="act-sub">${esc(a.version + ' · ' + a.often)}</span></td><td class="r">${kina(a.value)}</td><td class="r dim">${kina(a.min * r.base)}</td><td class="r strong">${kina(a.per80)}</td></tr>`).join('')
      : '<tr><td colspan="4">Nothing here spends energy below 180K Combat Power.</td></tr>';
    const cost = 80 * (settings.energyBuy || M.SETTINGS.energyBuy);
    $('energyNote').textContent = top ? `Buying or crafting 80 energy costs about ${kina(cost)}, so ${top.per80 > cost ? 'buy every one you can use' : 'it is not worth buying'}. The highlighted run has no weekly limit, so it sets the value.` : '';

    const s = market && market.servers[st.server];
    $('priceNote').textContent = s ? `Live from ${s.name}, read ${market.read.slice(0, 10)}. Items it does not list use Nezekan's Jan 2 price. Type over any price below.`
      : 'Nezekan NA East prices from Jan 2, 2027. Type over any price below.';
  }

  $('chips').innerHTML = CPS.map((c) => `<button type="button" class="cp-chip" data-cp="${c}">${c / 1000}K${c === 300000 ? '+' : ''}</button>`).join('');
  $('chips').addEventListener('click', (e) => { const b = e.target.closest('.cp-chip'); if (b) { st.cp = +b.dataset.cp; save(); render(); } });
  $('cp').addEventListener('input', (e) => { const v = parseInt(e.target.value, 10); if (v >= 0) { st.cp = v; save(); render(); } });
  $('damageForce').checked = st.df;
  $('damageForce').addEventListener('change', (e) => { st.df = e.target.checked; save(); render(); });
  $('countBound').checked = st.bm;
  $('countBound').addEventListener('change', (e) => { st.bm = e.target.checked; save(); render(); });
  // on change, not input: a redraw would take the box away mid-number
  $('list').addEventListener('change', (e) => {
    const id = e.target.dataset.min, v = parseFloat(e.target.value);
    if (!id) return;
    if (v > 0) st.min[id] = v; else delete st.min[id];
    save(); render();
  });
  $('openAll').addEventListener('click', (e) => {
    const all = [...document.querySelectorAll('details.act')], open = all.some((d) => !d.open);
    all.forEach((d) => { d.open = open; });
    e.target.textContent = open ? 'Hide rewards' : 'Show every reward';
  });
  $('reset').addEventListener('click', () => { st.own = {}; st.min = {}; st.df = false; st.bm = true; $('damageForce').checked = false; $('countBound').checked = true; save(); fillRail(); render(); });
  $('server').addEventListener('change', (e) => { st.server = e.target.value; save(); fillRail(); render(); });
  $('server').innerHTML = '<option>Nezekan</option>';
  buildRail(); fillRail(); render();

  fetch('/aion2-planner/prices.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || !d.servers) return;
    market = d;
    const by = {};
    for (const [id, s] of Object.entries(d.servers)) (by[s.region] = by[s.region] || []).push([id, s]);
    $('server').innerHTML = Object.keys(by).sort().map((g) => `<optgroup label="${esc(g)}">${by[g].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, s]) =>
      `<option value="${esc(id)}">${esc(s.name)} (${esc(s.faction)})</option>`).join('')}</optgroup>`).join('');
    if (!d.servers[st.server]) st.server = d.servers['1102'] ? '1102' : Object.keys(d.servers)[0];
    $('server').value = st.server;
    fillRail(); render();
  }).catch(() => { /* the built-in prices stand */ });
})();
