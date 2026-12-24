/* Aion 2 KPD Chart: everything on screen. The maths lives in kpd.js (A2K) and Damage Math's model.js (A2). */
(function () {
  'use strict';
  const A = window.A2, Z = window.A2P, K = window.A2K, COLL = window.A2C || { WINGS: [], TITLES: [] };
  const KEY = 'aion2-kpd-v1', MATH_KEY = 'aion2-damage-math-v3', DEFAULT = 'paroxysmal';
  const SVGNS = 'http://www.w3.org/2000/svg';
  /* The gear lookup: a Pages Function on this site (functions/api/aion2-lookup.js at the repo root). */
  const LOOKUP = '/api/aion2-lookup';
  const $ = (id) => document.getElementById(id);
  const num = (x) => Number(String(x == null ? '' : x).replace(/[,\s]/g, '')) || 0;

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
  const fmtU = (metric, frac) => (metric === 'cp' ? (frac < 0 ? '\u2212' : '+') + fmtN(Math.abs(frac) * K.CP_UNIT) : (frac < 0 ? '\u2212' + fmtG(-frac).slice(1) : fmtG(frac)));
  const isCrafted = (g) => (g.crafted == null ? /dragon lord/i.test(g.name || '') : !!g.crafted);
  const joinOr = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : a.join(''));

  /* the two scales: Kinah per 1% damage, or per Combat Power. Inside, a Combat Power unit is 100 (rates and `lam` are
     Kinah per 100); `div` turns them into what is shown and typed: Kinah for one Combat Power. */
  const METRIC = {
    dmg: { div: 1, per: 'per 1%', unit: '1% damage', head: 'Kinah per 1%', short: 'Per 1%', gainHead: 'Damage', lo: 2e5, hi: 3e8, start: 5e6, gain: (r) => fmtG(r.gain), sum: (r) => fmtG(r.sumGain), total: (u) => fmtG(u / 100) },
    cp: { div: 100, per: 'per CP', unit: 'one Combat Power', head: 'Kinah per CP', short: 'Per CP', gainHead: 'Combat Power', lo: 2e4, hi: 3e7, start: 1e6, gain: (r) => '+' + fmtN(r.cp), sum: (r) => '+' + fmtN(r.sumCp), total: (u) => '+' + fmtN(u * 100) }
  };
  const fmtR = (x) => fmtK(x / METRIC[st.metric].div); // a rate or price, as shown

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
  /* an item level 36 gold piece for a slot: the server's lowest listing, else Nezekan's on the day it was read */
  const marketGold = (pool) => { const k = K.goldKey(pool, st.wtype), s = serverInfo(st.server), v = s && s.gold && s.gold[k]; return v > 0 ? v : K.GOLD_PRICE[k]; };
  const goldPrice = (pool) => (st.prices.gold != null ? st.prices.gold : marketGold(pool));
  const moveCost = (ilvl) => K.transferCost(ilvl, st.prices);
  /* Amplify Stone (Heroic): the server's lowest listing, never more than two Unique stones (they transmute 2 to 1) */
  const marketAmpH = () => { const s = serverInfo(st.server), two = 2 * (st.prices.amp == null ? marketAmp() : st.prices.amp); return s && s.ampH > 0 ? Math.min(s.ampH, two) : two; };
  /* crafting materials: what you typed, else the server's lowest listing, else the built-in Nezekan figure */
  const serverMats = () => { const s = serverInfo(st.server); return (s && s.mats) || {}; };
  const matsNow = () => Object.assign({}, serverMats(), st.mats);
  const lvLabel = (ilvl, L) => (L > K.enhMax(ilvl) ? 'Amplify ' + (L - K.enhMax(ilvl)) : '+' + L);

  /* ---------- state ---------- */
  function defaults() {
    const gear = {};
    for (const s of K.SLOTS) gear[s.key] = { ilvl: 86, enh: 10, amp: 0, cap: 5, name: '', off: '', lines: null, crafted: null };
    return { v: 1, mv: 2, pv: 2, sheet: DEFAULT, metric: 'cp', cp: 0, target: 0, wtype: 'bow', keep: false, skillCp: 0, mats: {}, open: '', saves: [], cur: '', cls: '', lam: { dmg: METRIC.dmg.start, cp: METRIC.cp.start }, server: '1102', name: '',
      prices: { amp: null, ampH: null, enh: 30, sync: 500000, codex: 0, transfer: K.TRANSFER_WORTH, transferH: K.TRANSFER_HEROIC_WORTH, gold: null }, heroQty: {}, critBuff: critBuffOf(DEFAULT), skill: 0, held: 0, tier: 94, tab: 'weapon', pool: 'weapon', syncSel: '', gear, extra: [], coll: cleanColl(null), stonePrice: {}, who: '',
      skills: null, boards: null, grow: { stigma: false, board: false, ariel: false, marchutan: false }, pts: K.STIGMA_POINTS, crystals: K.CRYSTALS.stat, arielCrystals: K.CRYSTALS.ariel, marchutanCrystals: K.CRYSTALS.marchutan };

  }
  /* a piece's Soul Binding lines as the lookup read them: [{ name, value, pct }], or null when set by hand */
  function cleanLines(a) {
    if (!Array.isArray(a)) return null;
    return a.slice(0, 8).filter((x) => x && typeof x.name === 'string').map((x) => Object.assign({ name: x.name.slice(0, 40), value: Number(x.value) || 0, pct: !!x.pct }, x.fuse ? { fuse: true } : null));
  }
  const cleanSkills = (a) => (Array.isArray(a) ? a.slice(0, 8).filter((x) => x && typeof x.name === 'string').map((x) => ({ name: x.name.slice(0, 60) })) : null);
  const cleanStones = (a) => (Array.isArray(a) ? a.slice(0, 6).filter((x) => x && typeof x.id === 'string').map((x) => ({ id: x.id.slice(0, 40), name: String(x.name || '').slice(0, 40), value: parseFloat(x.value) || 0 })) : null);
  const stoneKey = (type, kind) => type + ':' + kind;
  /* Arcana, titles and wings: what the lookup read (arcana, titles, wing) and what the player ticked
     (wings: names owned; lack: ids of titles not earned). Kept with each saved character. */
  function cleanColl(d) {
    d = d && typeof d === 'object' ? d : {};
    const str = (x, n) => String(x == null ? '' : x).slice(0, n), list = (a, n, f) => (Array.isArray(a) ? a.slice(0, n).map(f) : []);
    const out = { arcana: [], titles: null, wing: str(d.wing, 60), wings: {}, lack: {}, hid: null };
    if (d.hid && typeof d.hid === 'object') { out.hid = {}; for (const n in K.MAIN_STATS) { const k = K.MAIN_STATS[n]; out.hid[k] = Math.max(0, Math.min(999, Number(d.hid[k]) || 0)); } }
    out.arcana = list(d.arcana, 5, (x) => ({ pos: Number(x.pos) || 0, name: str(x.name, 60), grade: str(x.grade, 20), level: Math.max(0, Math.round(Number(x.level) || 0)), cap: Math.max(0, Math.round(Number(x.cap) || 0)),
      stat: x.stat ? { id: str(x.stat.id, 30), name: str(x.stat.name, 40), value: parseFloat(x.stat.value) || 0, extra: parseFloat(x.stat.extra) || 0 } : null, lineCap: Math.round(Number(x.lineCap) || 0),
      skills: list(x.skills, 6, (k) => ({ name: str(k.name, 60), level: Math.round(Number(k.level) || 0) })), set: x.set ? { name: str(x.set.name, 40), count: Math.round(Number(x.set.count) || 0) } : null }));
    if (d.titles && Array.isArray(d.titles.worn)) out.titles = { owned: Math.round(Number(d.titles.owned) || 0), total: Math.round(Number(d.titles.total) || 0),
      worn: list(d.titles.worn, 3, (t) => ({ id: Number(t.id) || 0, name: str(t.name, 80), kind: str(t.kind, 20), owned: Math.round(Number(t.owned) || 0), total: Math.round(Number(t.total) || 0), equip: list(t.equip, 6, (e) => str(e, 60)), own: list(t.own, 4, (e) => str(e, 60)) })) };
    if (d.wings && typeof d.wings === 'object') for (const w of COLL.WINGS) if (d.wings[w[0]]) out.wings[w[0]] = 1;
    if (d.lack && typeof d.lack === 'object') for (const t of COLL.TITLES) if (d.lack[t[0]]) out.lack[t[0]] = 1;
    return out;
  }
  /* the Belt, Amulet and Runes as the lookup read them */
  function cleanExtra(a) {
    if (!Array.isArray(a)) return [];
    const st2 = (m) => (Array.isArray(m) ? m.slice(0, 8).filter((x) => x && typeof x.id === 'string').map((x) => ({ id: x.id.slice(0, 40), extra: parseFloat(x.extra) || 0 })) : []);
    return a.slice(0, 4).filter((x) => x && K.XPOS[x.pos]).map((x) => ({ pos: Number(x.pos), id: Number(x.id) || 0, name: String(x.name || '').slice(0, 60),
      level: Math.max(0, Math.min(10, Math.round(Number(x.level) || 0))), cap: Math.max(0, Math.min(10, Math.round(Number(x.cap) || 10))), main: st2(x.main), top: st2(x.top) }));
  }
  function merge(d) {
    const b = defaults();
    if (!d || typeof d !== 'object' || d.v !== 1) return b;
    if (d.sheet === 'mine' ? !!mathSheet() : (Z.PRESETS[d.sheet] && d.sheet !== 'kr' && d.sheet !== 'global')) b.sheet = d.sheet;
    b.critBuff = critBuffOf(b.sheet);
    if (d.mv === 2 && d.metric === 'dmg') b.metric = 'dmg'; // before mv 2 damage was the default, never a choice
    if (d.cp > 0) b.cp = Math.round(d.cp);
    if (d.target > 0) b.target = Math.round(d.target);
    if (K.WEAPONS[d.wtype]) b.wtype = d.wtype;
    b.keep = !!d.keep;
    if (typeof d.cls === 'string') b.cls = d.cls.slice(0, 24);
    if (Array.isArray(d.saves)) b.saves = d.saves.slice(0, 20).filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string' && x.gear && typeof x.gear === 'object');
    if (typeof d.cur === 'string' && b.saves.some((x) => x.id === d.cur)) b.cur = d.cur;
    if (d.skillCp >= 0) b.skillCp = Number(d.skillCp);
    if (d.mats && typeof d.mats === 'object') for (const k in K.MATS) if (d.mats[k] >= 0 && d.mats[k] !== null) b.mats[k] = Number(d.mats[k]);
    // typed Heroic recipe amounts: { pool: { 6: [curse, mind, part], 7: [...] } }, a blank keeps the page's guess
    if (d.heroQty && typeof d.heroQty === 'object') for (const pool in K.HERO_CRAFT) { const q = d.heroQty[pool]; if (!q || typeof q !== 'object') continue;
      for (const r of [6, 7]) if (Array.isArray(q[r])) { (b.heroQty[pool] = b.heroQty[pool] || {})[r] = [0, 1, 2].map((i) => (q[r][i] != null && q[r][i] !== '' && Number(q[r][i]) >= 0 ? Number(q[r][i]) : null)); } }
    if (d.lam) for (const m of ['dmg', 'cp']) if (d.lam[m] > 0) b.lam[m] = Number(d.lam[m]);
    if (/^\d{4}$/.test(d.server)) b.server = d.server;
    if (typeof d.name === 'string') b.name = d.name.slice(0, 24);
    if (typeof d.who === 'string') b.who = d.who.slice(0, 80);
    if (d.prices) {
      if (d.prices.amp != null && d.prices.amp >= 0) b.prices.amp = Number(d.prices.amp);
      for (const k of ['enh', 'sync', 'codex', 'transfer', 'transferH']) if (d.prices[k] >= 0 && d.prices[k] !== null) b.prices[k] = Number(d.prices[k]);
      if (d.prices.ampH != null && d.prices.ampH >= 0) b.prices.ampH = Number(d.prices.ampH);
      if (d.pv !== 2 && b.prices.sync === 1000000) b.prices.sync = 500000; // the old default, never typed: follow the new one
      if (d.prices.gold != null && d.prices.gold >= 0) b.prices.gold = Number(d.prices.gold);
    }
    for (const k of ['critBuff', 'skill', 'held']) if (d[k] >= 0) b[k] = Number(d[k]);
    if (K.TIER[d.tier]) b.tier = Number(d.tier);
    if (K.SLOT[d.tab]) b.tab = d.tab;
    if (K.POOLS[d.pool]) b.pool = d.pool;
    if (K.SLOT[d.syncSel]) b.syncSel = d.syncSel;
    b.extra = cleanExtra(d.extra); b.coll = cleanColl(d.coll);
    if (d.stonePrice && typeof d.stonePrice === 'object') for (const t in K.STONE_PRICE) for (const k in K.STONE_PRICE[t]) { const v = d.stonePrice[stoneKey(t, k)]; if (v >= 0 && v !== null) b.stonePrice[stoneKey(t, k)] = Number(v); }
    // the lookup's own lists, kept as read
    if (Array.isArray(d.skills) && Array.isArray(d.boards)) { b.skills = d.skills; b.boards = d.boards; }
    if (d.grow) for (const k in b.grow) b.grow[k] = !!d.grow[k];
    for (const k of ['pts', 'crystals', 'arielCrystals', 'marchutanCrystals']) if (d[k] >= 0 && d[k] !== null) b[k] = Math.round(Number(d[k]));
    if (d.gear) for (const s of K.SLOTS) {
      const g = d.gear[s.key]; if (!g) continue;
      const pc = K.piece(s.key, g);
      b.gear[s.key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: typeof g.name === 'string' ? g.name.slice(0, 60) : '', off: typeof g.off === 'string' ? g.off.slice(0, 120) : '', lines: cleanLines(g.lines), crafted: typeof g.crafted === 'boolean' ? g.crafted : null, rate: g.rate >= 0 && g.rate !== null ? Number(g.rate) : null, fused: typeof g.fused === 'boolean' ? g.fused : null, stones: cleanStones(g.stones), skills: cleanSkills(g.skills), stoneSlots: Math.max(0, Math.min(6, Math.round(Number(g.stoneSlots) || 0))),
        real: g.real && g.real.ilvl > 0 ? { ilvl: Math.round(Number(g.real.ilvl)), enh: Math.max(0, Math.min(20, Math.round(Number(g.real.enh) || 0))), amp: Math.max(0, Math.min(5, Math.round(Number(g.real.amp) || 0))) } : null };
    }
    return b;
  }
  let st;
  try { st = merge(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { st = defaults(); }
  let saveT = 0;
  /* ---------- saved characters (this browser only) ---------- */
  const saveId = () => st.server + ':' + st.name.trim().toLowerCase();
  const sheetFor = (cls) => (mathSheet() ? 'mine' : Object.keys(Z.PRESETS).find((k) => k !== 'kr' && k !== 'global' && cls && Z.PRESETS[k].label.indexOf(cls) >= 0) || DEFAULT);
  function keep() { // write the character on screen into its saved copy
    if (!st.cur) return;
    const i = st.saves.findIndex((x) => x.id === st.cur); if (i < 0) { st.cur = ''; return; }
    st.saves[i] = { id: st.cur, name: st.name.trim(), server: st.server, who: st.who, cp: st.cp, wtype: st.wtype, cls: st.cls, gear: JSON.parse(JSON.stringify(st.gear)), skills: st.skills, boards: st.boards, extra: JSON.parse(JSON.stringify(st.extra)), coll: JSON.parse(JSON.stringify(st.coll)) };
  }
  function saveChar() {
    if (!st.name.trim()) return false;
    const id = saveId();
    if (!st.saves.some((x) => x.id === id)) { if (st.saves.length >= 20) st.saves.shift(); st.saves.push({ id }); }
    st.cur = id; keep(); return true;
  }
  function loadChar(id) {
    const x = st.saves.find((y) => y.id === id); if (!x) return;
    const b = merge({ v: 1, gear: x.gear, extra: x.extra, coll: x.coll });
    st.gear = b.gear; st.extra = b.extra; st.coll = b.coll; st.name = x.name; if (/^\d{4}$/.test(x.server)) st.server = x.server; st.who = x.who || ''; st.cp = x.cp > 0 ? x.cp : 0; st.target = 0; st.open = ''; st.tab = '';
    if (K.WEAPONS[x.wtype]) st.wtype = x.wtype; st.cls = x.cls || ''; st.cur = id;
    st.sheet = sheetFor(st.cls); st.critBuff = critBuffOf(st.sheet);
    const full = Array.isArray(x.skills) && Array.isArray(x.boards); st.skills = full ? x.skills : null; st.boards = full ? x.boards : null;
  }
  const flush = () => { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage can be unavailable */ } };
  function save() { keep(); clearTimeout(saveT); saveT = setTimeout(flush, 400); }
  window.addEventListener('pagehide', () => { keep(); flush(); });

  /* ---------- +1 skill lines ----------
     A piece's skill line gives the skill's top level, so it is worth that level's step (K.skillStep): 1,000 for a
     level 20 Active, 100 for a level 9 one. Aion 2 Maps prices them the same way (Gale Arrow +1 on a ring: 1,000 at
     level 20). The "+1 to a skill" a Sync can land is the average next level over the character's skills of the kind
     the slot rolls: its lists show Actives on weapon, guard and rings, Passives on armour, necklace and earrings.
     A figure typed in "A +1 skill line is worth" replaces both where the skill list was not read. */
  const skillKind = (pool) => (pool === 'weapon' || pool === 'guard' || pool === 'ring' ? 'active' : 'passive');
  function skillOutCp(pool) {
    if (st.skillCp > 0 || pool === 'bracelet') return st.skillCp;
    const list = (st.skills || []).filter((k) => k.kind === skillKind(pool));
    return list.length ? list.reduce((a, k) => a + K.skillStep(k.kind, (k.level || 0) + 1), 0) / list.length : 0;
  }
  function skillLineCp(name, pool) {
    const k = (st.skills || []).find((x) => x.name === name && x.kind !== 'stigma');
    return k && k.level > 0 ? K.skillStep(k.kind, k.level) : skillOutCp(pool);
  }
  const syncOpts = (pool, tier) => ({ tier, skill: st.skill / 100, skillCp: skillOutCp(pool) });

  /* ---------- the sums ---------- */
  function ctx() {
    K.tune(st.cp); // Combat Power per stat grows with the character's own
    const v = Object.assign({}, sheetValues(st.sheet), { critBuff: st.critBuff });
    const s = A.toState(v), p = A.toParams(v);
    const prices = { enh: st.prices.enh, amp: st.prices.amp == null ? marketAmp() : st.prices.amp, ampH: st.prices.ampH == null ? marketAmpH() : st.prices.ampH };
    const tracks = [];
    for (const sl of K.SLOTS) {
      const g = st.gear[sl.key];
      if (g.off) continue;
      tracks.push(K.track(A, s, p, K.piece(sl.key, g), prices));
    }
    const M = METRIC[st.metric], lam = st.lam[st.metric];
    const c = { s, p, prices, tracks, M, lam, plan: K.plan(tracks, lam, st.metric) };
    c.sync = syncAll(c, st.metric); c.craft = craftAll(c, st.metric);
    // the target planner always counts Combat Power
    c.syncCp = st.metric === 'cp' ? c.sync : syncAll(c, 'cp'); c.craftCp = st.metric === 'cp' ? c.craft : craftAll(c, 'cp');
    // the target planner counts Combat Power; the Manastone table follows the scale switch
    c.stones = stoneAll(st.lam.cp, 'cp', c); c.stoneView = st.metric === 'dmg' ? stoneAll(lam, 'dmg', c) : c.stones;
    c.gold = goldAll(c);
    c.sol = solve(c);
    c.grow = growCalc(); c.extras = growExtras(c.grow);
    // Syncs that pay at your price, on pieces whose lines were read
    c.syncPlan = { cost: 0, gain: 0, n: 0 };
    for (const k in c.sync) for (const a of c.sync[k]) if (a.known && a.best) { c.syncPlan.cost += a.best.kinah; c.syncPlan.gain += a.best.eGain; c.syncPlan.n++; }
    return c;
  }
  /* every line worth a look on every piece: the weakest stat line first, then the next (each priced with the others kept) */
  function syncAll(c, metric) {
    const out = {};
    for (const tr of c.tracks) {
      const pc = tr.piece, g = st.gear[pc.slot];
      const o = Object.assign(syncOpts(tr.slot.pool, pc.ilvl), { cost: st.prices.sync, lam: st.lam[metric], lines: g.lines, held: metric === 'dmg' ? st.held / 100 : 0, metric,
        skillLines: g.lines ? (g.skills || []).map((k) => ({ name: k.name, cp: skillLineCp(k.name, tr.slot.pool) })) : null });
      const first = K.syncAdvice(A, c.s, c.p, tr.slot.pool, o), list = [first], taken = [];
      // a piece holds each stat once, so a later line is priced without the stat an earlier reroll is after
      if (first.known) for (let r = 1; r < first.count; r++) {
        const k = K.chased(list[r - 1].pick); if (k) taken.push(k);
        list.push(K.syncAdvice(A, c.s, c.p, tr.slot.pool, Object.assign({ rank: r, taken: taken.slice() }, o)));
      }
      first.taken = taken.concat(K.chased(list[list.length - 1].pick) || []);
      out[pc.slot] = list;
    }
    return out;
  }
  /* every crafted rung a slot could move to, at every level of the new piece. An option's gain is on the page's scale. */
  function craftAll(c, metric) {
    const out = {}, lam = st.lam[metric];
    for (const tr of c.tracks) {
      const pc = tr.piece, pool = tr.slot.pool, g = st.gear[pc.slot];
      if (!K.CRAFT[pool]) continue;
      const crafted = isCrafted(g), cur = crafted ? K.rungOf(pc.ilvl) : -1, opts = [], top = K.RUNGS.length - 1, mats = matsNow();
      // the extra line cannot repeat a stat the piece holds, nor the one a reroll of its other lines is after
      const sl = ((metric === st.metric ? c.sync : c.syncCp) || {})[pc.slot], full = sl && sl[0] ? (sl[0].keys || []).concat(sl[0].taken || []) : [];
      const extra = K.LINES_CRAFTED - K.linesOf(crafted, pc.ilvl); // lines read on a piece are its stat lines only; skill lines fill the rest
      const heldLines = sl && sl[0] && sl[0].mine ? sl[0].mine.reduce((a, ln) => a + (ln.key ? ln.gain : 0), 0) : 0, rungs = [];
      for (let r = crafted ? cur + 1 : K.rungFrom(pc.ilvl); r <= top; r++) {
        const ilvl = K.RUNG_ILVL[r], road = K.craftRoad(pool, st.wtype, cur, r, mats, st.heroQty[pool]);
        const sw = K.swap(A, c.s, c.p, pc, ilvl, c.prices, pc.enh + pc.amp);
        if (!road || !sw) continue;
        // A crafted worn piece continues by Transfer craft (road.keep): levels and lines ride up, no stone, nothing to Sync.
        // A dropped piece's levels move over by Transfer. A Heroic rung is a Transfer craft: it carries the Wise piece's
        // levels and lines up for nothing, so the only Transfer is the one onto the Wise piece (none when Wise is worn).
        // A worn Heroic drop cannot go down onto a Unique piece: it moves onto the finished Noble piece instead.
        const land = road.keep ? null : K.isHeroic(pc.ilvl) ? ilvl : road.via, move = land == null ? 0 : moveCost(K.RUNG_ILVL[land] || land), moveStones = land == null ? 0 : K.transferStones(K.RUNG_ILVL[land] || land);
        let line = null, fresh = null;
        if (extra > 0) { fresh = K.freshLine(K.dropKeys(K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, ilvl)), metric), full), st.prices.sync); line = K.bestFresh(fresh, lam); }
        const lineCost = line ? extra * line.kinah : 0, lineGain = line ? extra * line.eGain : 0;
        // a line reads at the item level of the piece it sits on, so the lines held are worth more on the new piece
        const scale = pool === 'bracelet' ? 0 : heldLines * (K.tierOf(ilvl) / K.tierOf(pc.ilvl) - 1);
        rungs.push({ rung: r, ilvl, road, fresh });
        for (const row of sw.rows) opts.push({ rung: r, ilvl, road, row, from: sw.from, line, fresh, extra, mats: road.cost, hone: row.cost, lineCost, lineGain, scale, move, stones: moveStones, guess: road.guess || row.guess,
          cost: road.cost + row.cost + lineCost + move, gain: (metric === 'cp' ? row.cp / K.CP_UNIT : row.gain) + lineGain + scale });
      }
      // The card's pick: each rung taken to the level the worn piece holds today, so the figure is what crafting adds
      // and not what the Enhance levels on top of it add. The target at the top weighs every level of every rung.
      const lvl = pc.enh + pc.amp, same = [];
      for (let r = 0; r <= top; r++) { let o = null; for (const x of opts) if (x.rung === r && x.row.level <= lvl) o = x; if (o) same.push(o); }
      let best = null;
      for (const o of same) if (o.gain > 0 && (!best || o.cost / o.gain < best.cost / best.gain)) best = o;
      out[pc.slot] = { crafted, cur, extra, opts, same, best, rungs };
    }
    return out;
  }
  /* Manastones: for every piece whose stones the lookup read, the bars worth stopping on with each stone grade.
     Always in Combat Power; `best` is the bar that leaves the most behind at your price when the page counts it. */
  const marketStone = (type, kind) => { const sv = serverInfo(st.server), v = sv && sv.stones && sv.stones[stoneKey(type, kind)]; return v > 0 ? v : K.STONE_PRICE[type][kind][1]; };
  const stonePrice = (type, kind) => { const v = st.stonePrice[stoneKey(type, kind)]; return v != null ? v : marketStone(type, kind); };
  /* In damage, a line is worth what the damage model says it adds, in points of 0.001% (1,000 = 1%); Accuracy,
     Evasion and the defensive lines add none. */
  const DMG_PT = 1000;
  function stoneAll(lam, metric, c) {
    const out = {}, dmg = metric === 'dmg', per = dmg ? lam / DMG_PT : lam / 100, base = dmg ? A.dmg(c.s, c.p) : 0, memo = {};
    const val = dmg ? (k, v) => { if (!A.STATS[k]) return 0; const id = k + ':' + v; return id in memo ? memo[id] : (memo[id] = Math.max(0, A.gain1(c.s, c.p, k, v, base)) * 100 * DMG_PT); } : null;
    for (const sl of K.SLOTS) {
      const g = st.gear[sl.key]; if (!g || !g.stones || !(g.stoneSlots > 0)) continue;
      const type = K.stoneType(sl.key), held = K.stoneSetCp(g.stones, val), a = { sl, type, held, slots: g.stoneSlots, kinds: {}, best: null, dmg, val, atk1: dmg ? val('atk', 10) / 10 : K.CPW.atk };
      for (const kind in K.STONES) {
        const cost = stonePrice(type, kind) + K.STONE_FEE * g.stoneSlots, r = K.stoneRules({ kind, slots: g.stoneSlots, held, cost, val });
        a.kinds[kind] = Object.assign(r, { kind, cost });
        for (const rule of r.rules) { const net = rule.gain - rule.kinah / per; if (net > 0 && (!a.best || net > a.best.net)) a.best = { kind, rule, net }; }
      }
      out[sl.key] = a;
    }
    return out;
  }
  /* Buying an item level 36 gold piece for a slot, Enhancing it and Transferring it onto the worn piece: every rule
     to settle by at every level. Always in Combat Power. Only for pieces whose lines were read, because the worn
     piece's lines are what the bought piece replaces. */
  function goldAll(c) {
    const out = {};
    for (const tr of c.tracks) {
      const pc = tr.piece, pool = tr.slot.pool, g = st.gear[pc.slot], a = (c.syncCp[pc.slot] || [])[0];
      if (!K.isGoldSlot(pool) || !a || !a.known) continue;
      const outs = K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, pc.ilvl)), 'cp');
      const lines = K.linesOf(isCrafted(g), pc.ilvl);
      const held = a.mine.reduce((x, ln) => x + ln.gain, 0) + Math.max(0, lines - a.mine.length) * skillOutCp(pool) / K.CP_UNIT; // lines not read are +1 skill lines
      const price = goldPrice(pool);
      // the bought piece is bound from nothing; the worn one only owes what it still lacks
      const bind = Math.max(0, K.bindCost(0, st.prices.codex).cost - K.bindCost(g.rate == null ? 100 : g.rate, st.prices.codex).cost);
      out[pc.slot] = Object.assign(K.goldPlan({ pc, outs, held, heldLines: a.mine.map((ln) => ln.gain), lines, price, bind, stone: K.isHeroic(pc.ilvl) ? st.prices.transferH : st.prices.transfer, prices: c.prices }), { track: tr, held, lines, price, mine: a.mine });
    }
    return out;
  }
  /* options no other option beats: cheaper, or more Combat Power */
  function pareto(opts) {
    const out = []; let top = 0;
    for (const o of opts.filter((x) => x.cp > 0 && isFinite(x.cost)).sort((x, y) => x.cost - y.cost || y.cp - x.cp)) if (o.cp > top + 1e-9) { out.push(o); top = o.cp; }
    return out;
  }
  /* the cheapest road to any Combat Power: one level per piece (worn or crafted), one bar per line. A slot that can
     take a gold piece is one group: either a gold piece (its lines and levels replace the worn piece's), or a mix of
     the worn piece's own steps and Syncs, kept every 50 Combat Power. */
  /* a list from pareto with the points closer than `gap` Combat Power to the one before dropped (the last is kept) */
  const thin = (list, gap) => { let at = -Infinity; return list.filter((o, i) => (o.cp >= at + gap || i === list.length - 1) && ((at = o.cp), true)); };
  /* a group's cheapest mixes, one kept every `step` Combat Power */
  function frontier(groups, step) {
    const sub = K.cheapest(groups, 60000, 10), out = [], top = Math.min(60000, sub.reach);
    for (let need = step; need < top + step; need += step) { const r = sub.at(Math.min(need, top)); if (r.ok && r.cp > 0) out.push({ cost: r.cost, cp: r.cp, parts: r.picks.map((x) => x.option) }); }
    return pareto(out);
  }
  /* Every way a gold piece can end up in a slot: on the worn piece or on any crafted rung (the Transfer lands there
     and the worn piece's own Transfer is saved), settled by any rule, with any Syncs on the lines it is left with
     and any bar for a crafted piece's fifth line, to any Amplify level. Lines read at the item level of the piece
     they end on. Returns the options nothing beats. */
  function goldRoads(c, tr, gp, cr) {
    const pc = tr.piece, pool = tr.slot.pool, U = K.CP_UNIT, wornCrafted = gp.lines > K.GOLD_LINES;
    const outs = K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, pc.ilvl)), 'cp');
    // a rule, then Syncs on what is left: cost and what the four lines are worth together (worn item level)
    const rq = [];
    for (const R of pareto(gp.rules.map((r) => ({ cost: r.pieces * gp.price, cp: r.eGain * U + 1, r }))).map((x) => x.r)) {
      const after = frontier(K.leftoverSync(outs, R, K.GOLD_LINES, st.prices.sync).map((rules, i) => ({ options: rules.map((rule) => ({ rule, i, cost: rule.kinah, cp: rule.eGain * U })) })), 25);
      for (const q of [{ cost: 0, cp: 0, parts: [] }].concat(after)) rq.push({ cost: R.pieces * gp.price + q.cost, cp: R.eGain * U + q.cp + 1, R, q });
    }
    const RQ = thin(pareto(rq), 40), hone = K.enhanceBill(K.GOLD_ILVL, 0, 15, c.prices), all = [];
    const fifth = (ilvl) => pareto(K.freshLine(K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, ilvl)), 'cp'), st.prices.sync).map((r) => ({ cost: r.kinah, cp: r.eGain * U + 1, r })));
    const ends = [{ ilvl: pc.ilvl, road: null, five: wornCrafted }].concat(cr ? cr.rungs.map((x) => ({ ilvl: x.ilvl, rung: x.rung, road: x.road, five: true })) : []);
    for (const P of ends) {
      const sw = K.swap(A, c.s, c.p, pc, P.ilvl, c.prices, 15); if (!sw) continue;
      // where the bought piece lands: the worn piece (a crafted one then continues up by Transfer craft), a crafted
      // Unique rung, or the Wise piece a Heroic rung is then made from (a Transfer craft carries it up)
      const landIlvl = P.road && P.road.keep ? pc.ilvl : P.road && P.rung >= 6 && P.road.via != null ? K.RUNG_ILVL[P.road.via] : P.ilvl;
      const f = K.tierOf(P.ilvl) / K.tierOf(pc.ilvl), stones = K.transferStones(landIlvl), stoneCost = K.transferCost(landIlvl, st.prices), fixed = hone.cost + stoneCost + gp.bind + (P.road ? P.road.cost : 0);
      const Fs = P.five ? thin(fifth(P.ilvl), 30) : [null];
      for (const row of sw.rows) for (const x of RQ) for (const F of Fs) {
        all.push({ cost: fixed + row.cost + x.cost + (F ? F.cost : 0), cp: row.cp + (x.cp - 1) * f + (F ? F.cp - 1 : 0) - gp.held * U, P, row, x, F, f, stones, stoneCost });
      }
    }
    return pareto(all).map((o) => {
      const R = o.x.R, lineCp = o.cp - o.row.cp;
      return { kind: 'gold', slot: tr.slot, track: tr, plan: gp, cost: o.cost, cp: o.cp,
        gold: { rule: R, level: o.row.level, label: o.row.label, pieces: R.pieces, buy: R.pieces * gp.price, hone: hone.cost, same: K.enhanceBill(o.P.ilvl, 0, 15, c.prices).cost, amp: o.row.cost,
          stones: o.stones, stoneCost: o.stoneCost, bind: gp.bind, cost: o.cost, cp: o.cp, levelCp: o.row.cp, lineCp, end: o.P, after: o.x.q.parts, afterCost: o.x.q.cost, afterCp: o.x.q.cp * o.f, fifth: o.F ? o.F.r : null } };
    });
  }
  /* the cheapest road to any Combat Power. Each piece ends on one level, worn or crafted, with any bar for a crafted
     piece's fifth line; each line settles on one bar. A slot that can take a gold piece is one group: a gold road
     (goldRoads), or a mix of the worn piece's own steps and Syncs kept every 50 Combat Power, so the two never
     stack. */
  function solve(c) {
    const groups = []; c.front = {};
    for (const tr of c.tracks) {
      const key = tr.piece.slot, opts = tr.rows.map((r) => ({ kind: 'hone', slot: tr.slot, track: tr, row: r, cost: r.sumCost, cp: r.sumCp }));
      const cr = c.craftCp[key];
      if (cr) for (const o of cr.opts) {
        // the fifth line can stop on any bar, not only the one that pays at your price: a far target wants the best line
        const bars = o.extra > 0 && o.fresh ? o.fresh : [o.line];
        for (const ln of bars) { const lineCost = ln ? o.extra * ln.kinah : 0, lineGain = ln ? o.extra * ln.eGain : 0, cost = o.cost - o.lineCost + lineCost, gain = o.gain - o.lineGain + lineGain;
          opts.push({ kind: 'craft', slot: tr.slot, track: tr, craft: ln === o.line ? o : Object.assign({}, o, { line: ln, lineCost, lineGain, cost, gain }), cost, cp: gain * K.CP_UNIT }); }
      }
      const own = [{ options: pareto(opts) }];
      c.syncCp[key].forEach((a, i) => { if (a.known && a.rules.length) own.push({ options: a.rules.map((r) => ({ kind: 'sync', slot: tr.slot, track: tr, advice: a, rule: r, rank: i, cost: r.kinah, cp: r.eGain * K.CP_UNIT })) }); });
      const gp = c.gold[key];
      if (gp) {
        const combos = frontier(own, 50).map((x) => Object.assign(x, { kind: 'combo' })), golds = goldRoads(c, tr, gp, cr);
        c.front[key] = { combos, golds };
        groups.push({ options: thin(pareto(combos.concat(golds)), 40) });
      } else for (const g of own) groups.push(g);
      const sa = c.stones[key];
      if (sa) { const so = []; for (const kind in sa.kinds) for (const rule of sa.kinds[kind].rules) if (rule.gain > 0) so.push({ kind: 'stone', slot: tr.slot, track: tr, stone: sa, grade: kind, rule, cost: rule.kinah, cp: rule.gain }); if (so.length) groups.push({ options: so }); }
    }
    // no ceiling: everything charted is in reach. Past 60,000 the step widens (20, 30 ... Combat Power) so the sum stays as quick.
    const reach = groups.reduce((a, g) => a + g.options.reduce((m, o) => Math.max(m, o.cp), 0), 0);
    return K.cheapest(groups, Infinity, 10 * Math.max(1, Math.ceil(reach / 60000)));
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
    const sel = clear($('saved'));
    if (!st.saves.length) sel.append(h('option', { value: '' }, 'No saved characters yet'));
    else { if (!st.cur) sel.append(h('option', { value: '' }, 'Not saved')); for (const x of st.saves) { const s = serverInfo(x.server); sel.append(h('option', { value: x.id }, x.name + (s ? ' (' + s.name + ')' : '') + (x.cp ? ', ' + fmtN(x.cp) : ''))); } }
    sel.value = st.cur; sel.disabled = !st.saves.length;
    $('delBtn').disabled = !st.cur;
    $('sheetNote').textContent = (st.cur ? 'Saved in this browser, and kept up to date as you change it. ' : 'Look a character up, or set the gear by hand and press Save. Saves stay in this browser. ')
      + (st.sheet === 'mine' ? 'Damage per stat comes from the sheet you saved in Damage Math.' : `Damage per stat comes from a built-in ${st.cls || 'Ranger'} sheet until you save your own in Damage Math.`);
    fillServers();
    $('f-name').value = st.name;
    $('f-skillCp').value = st.skillCp;
    $('f-enh').value = st.prices.enh; if (document.activeElement !== $('f-sync')) $('f-sync').value = fmtN(st.prices.sync);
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
    for (const b of $('metricSeg').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.m === st.metric ? 'true' : 'false');
    document.body.dataset.metric = st.metric;
    $('lamLabel').textContent = 'Kinah you would pay for ' + M.unit;
    if (document.activeElement !== $('f-lam')) $('f-lam').value = fmtN(st.lam[st.metric] / M.div);
    $('f-lamRange').value = lamToPos(st.lam[st.metric], M);
    const s = serverInfo(st.server), auto = st.prices.amp == null;
    if (document.activeElement !== $('f-amp')) $('f-amp').value = fmtN(auto ? marketAmp() : st.prices.amp);
    if (document.activeElement !== $('f-sync')) $('f-sync').value = fmtN(st.prices.sync);
    if (document.activeElement !== $('f-codex')) $('f-codex').value = fmtN(st.prices.codex);
    if (document.activeElement !== $('f-transfer')) $('f-transfer').value = fmtN(st.prices.transfer);
    if (document.activeElement !== $('f-transferH')) $('f-transferH').value = fmtN(st.prices.transferH);
    if (document.activeElement !== $('f-ampH')) { $('f-ampH').value = st.prices.ampH != null ? fmtN(st.prices.ampH) : ''; $('f-ampH').placeholder = fmtN(marketAmpH()); }
    $('ampHHint').textContent = `Kinah. Blank follows ${s && s.ampH ? s.name + '’s lowest listing' : 'two Unique stones'}, and never more than two Unique stones, which transmute into one (${fmtN(marketAmpH())}).`;
    if (document.activeElement !== $('f-gold')) { $('f-gold').value = st.prices.gold != null ? fmtN(st.prices.gold) : ''; $('f-gold').placeholder = fmtN(marketGold('guard')); }
    $('goldHint').textContent = `Kinah. Blank follows ${s && s.gold ? s.name + '’s' : 'Nezekan’s'} lowest listing for each slot (a guard: ${fmtN(marketGold('guard'))}).`;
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
    const E = K.enhMax(g.ilvl);
    if (patch.amp > 0) g.enh = E;
    if (g.enh < E) g.amp = 0;
    const pc = K.piece(key, g);
    st.gear[key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: patch.ilvl != null ? '' : g.name, off: '', lines: patch.ilvl != null ? null : g.lines, crafted: patch.ilvl != null ? null : g.crafted }; // a new item level is another piece
    save(); render();
  }
  const lineText = (ln) => (ln.skill ? ln.name + ' skill level' : `${ln.name} ${trim(ln.value)}${ln.pct ? '%' : ''}`);
  function card(pick, c) {
    const tr = pick.track, pc = tr.piece, key = pc.slot, M = c.M, g = st.gear[key];
    const done = !tr.rows.length, last = pick.last, flat = tr.slot.fam === 'armour' && st.metric === 'dmg';
    const now = h('div', { class: 'now' },
      sel('g-' + key + '-ilvl', K.ILVLS.map((v) => [v, String(v)]), pc.ilvl, 'Item level', (v) => setGear(key, { ilvl: v })),
      sel('g-' + key + '-enh', Array.from({ length: K.enhMax(pc.ilvl) + 1 }, (_, i) => [i, '+' + i]), pc.enh, 'Enhance', (v) => setGear(key, { enh: v, amp: 0 })),
      sel('g-' + key + '-amp', Array.from({ length: pc.cap + 1 }, (_, i) => [i, i ? String(i) : 'none']), pc.amp, 'Amplify', (v) => setGear(key, { amp: v })));
    const to = flat ? h('p', { class: 'to hold', text: 'Enhance and Amplify add no damage' })
      : done ? h('p', { class: 'to hold', text: 'Done: nothing left to raise' })
      : last ? h('p', { class: 'to' }, 'Go to ', h('b', { text: last.label }))
        : h('p', { class: 'to hold', text: 'Stay at ' + levelText(pc.enh, pc.amp) });
    const dl = h('dl');
    const row = (k, v) => dl.append(h('dt', { text: k }), h('dd', { text: v }));
    if (last) { row('Costs', fmtK(last.sumCost)); row('Adds', M.sum(last)); row('Dearest part', fmtR(pick.stop.rate) + ' ' + M.per); }
    if (pick.next) row('Next: ' + stretchName(pick.next), fmtR(pick.next.rate) + ' ' + M.per);
    else if (!done && last) row('After that', 'nothing left');
    return h('article', { class: 'card' + (last ? ' go' : '') },
      h('div', { class: 'card-top' }, h('h3', { text: tr.slot.name }), g.name ? h('span', { class: 'nm', title: g.name, text: g.name }) : null),
      now, to, flat ? null : dl,
      !flat && tr.rows.some((r) => r.est) ? h('p', { class: 'est', text: 'Attack per level is an estimate at this item level.' }) : null,
      !flat && tr.rows.some((r) => r.guess) ? h('p', { class: 'est', text: 'Heroic: the chances past +15 are the Asian release’s, and Amplify is taken to cost what a Unique piece’s does. Not confirmed on Global.' }) : null,
      done || flat ? null : h('button', { class: 'btn sm open', type: 'button', onclick: () => { st.tab = key; save(); render(); reveal('piece'); } }, 'Level by level'));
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
    const SP = c.syncPlan, unitsGain = (st.metric === 'cp' ? P.cp / 100 : P.gain * 100), all = unitsGain + SP.gain * 100, cost = P.cost + SP.cost;
    const tiles = clear($('tiles'));
    const tile = (k, v, s) => tiles.append(h('div', { class: 'tile' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: v }), h('p', { class: 's', text: s })));
    if (st.metric === 'cp') tile('Combat Power after', st.cp ? fmtN(st.cp + all * 100) : M.total(all), st.cp ? `from ${fmtN(st.cp)}: ${M.total(unitsGain)} levels, ${M.total(SP.gain * 100)} Syncs` : `${M.total(unitsGain)} levels, ${M.total(SP.gain * 100)} Syncs`);
    else tile('Damage', M.total(all), `${M.total(unitsGain)} levels, ${M.total(SP.gain * 100)} Syncs; +${fmtN(P.cp)} Combat Power from the levels`);
    tile('Cost', fmtK(cost), all > 0 ? fmtR(cost / all) + ' ' + M.per + ' on average' : 'nothing to buy');
    tile('Levels', fmtK(P.cost), `${steps} step${steps === 1 ? '' : 's'} on ${pieces} piece${pieces === 1 ? '' : 's'}, ${fmtK(kinah)} of it Kinah fees`);
    tile('Syncs', fmtK(SP.cost), SP.n ? `${SP.n} line${SP.n === 1 ? '' : 's'} worth rerolling, on average` : 'none pays, or no lines read yet');
    tile('Stones', fmtN(enhSt) + ' / ' + fmtN(ampSt), `Enhance at ${trim(c.prices.enh)}, Amplify at ${fmtN(c.prices.amp)} Kinah`);
    tile('With bad luck', fmtK(worst), 'levels, if every try waits for pity');
    $('planNote').textContent = `Everything that costs ${fmtR(c.lam)} Kinah ${M.per} or less. Costs are averages over many tries and count stones at the prices on the left. A step on one piece is priced as if the others stay where they are.`;
  }

  /* ---------- 2. every step ---------- */
  function renderLadder(c) {
    const M = c.M, L = c.plan.ladder;
    clear($('ladderTbl').tHead).append(h('tr', null, h('th', { text: 'Step' }), h('th', { text: M.head }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: 'Cost' }), h('th', { class: 'r', text: 'Running cost' }), h('th', { class: 'r', text: 'Running ' + M.gainHead.toLowerCase() })));
    const body = clear($('ladderTbl').tBodies[0]);
    const max = L.reduce((m, x) => Math.max(m, x.rate), 0), lo = L.length ? L[0].rate : 1;
    const width = (r) => (max > lo ? 8 + 92 * Math.log(r / lo) / Math.log(max / lo) : 50);
    let cost = 0, gain = 0, cut = false;
    const cutRow = () => { cut = true; body.append(h('tr', { class: 'cut' }, h('td', { colspan: 6, text: `Your price: ${fmtR(c.lam)} ${M.per}` }))); };
    for (const x of L) {
      if (!cut && x.rate > c.lam) cutRow();
      cost += x.cost; gain += x.gain;
      body.append(h('tr', { class: x.rate <= c.lam ? 'in' : null },
        h('td', { class: 'nw' }, h('b', { text: x.slot.name }), ' ' + stretchName(x)),
        h('td', { class: 'bar' }, h('i', { style: `width:${width(x.rate).toFixed(0)}px`, 'aria-hidden': 'true' }), h('span', { class: 'num', text: fmtR(x.rate) })),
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
        h('td', { class: 'r', text: unit(r) > 0 ? fmtR(r.cost / unit(r)) : '—' }),
        h('td', { class: 'r sep', text: fmtK(r.sumCost) }),
        h('td', { class: 'r', text: M.sum(r) }),
        h('td', { class: 'r', text: sumUnit(r) > 0 ? fmtR(r.sumCost / sumUnit(r)) : '—' }),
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
  /* a rule's lines, weakest first: the one you settle for, then everything better */
  const ruleLines = (r) => r.accept.filter((x) => x.gain > 0).slice().sort((x, y) => x.gain - y.gain);
  const topText = (x) => (x.hi != null ? `${x.label} ${trim(x.hi)}${x.unit}` : x.label);
  function chips(lines, max) {
    const box = h('span', { class: 'chips' });
    for (const x of lines.slice(0, max)) box.append(h('span', { class: 'chip', title: x.hi != null ? `${trim(x.lo)}${x.unit} to ${trim(x.hi)}${x.unit}, ${trim(x.prob * 100, 1)}% a Sync` : `${trim(x.prob * 100, 1)}% a Sync`, text: topText(x) }));
    if (lines.length > max) box.append(h('span', { class: 'chip more', text: '+' + (lines.length - max) }));
    return box;
  }
  function openOdds(tr, a) {
    st.pool = tr.slot.pool; if (K.TIER[tr.piece.ilvl]) st.tier = tr.piece.ilvl;
    if (st.metric === 'dmg') st.held = Math.round(a.held * 10000) / 100;
    save(); fillRail(); render(); $('syncOdds').open = true; reveal('syncOdds');
  }
  /* The Fuse line a piece without one would draw: stat lines only (the analyzer lists no skill for it), never a stat
     the piece holds. Combat Power, on average and at best. */
  function fuseOdds(c, tr) {
    const pool = tr.slot.pool, sy = (c.syncCp[tr.piece.slot] || [])[0];
    const stat = K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, tr.piece.ilvl)), 'cp').filter((x) => !x.skill);
    const share = stat.reduce((a, x) => a + x.prob, 0) || 1, outs = K.dropKeys(stat.map((x) => Object.assign({}, x, { prob: x.prob / share })), sy && sy.keys ? sy.keys : []);
    return { avg: outs.reduce((a, x) => a + x.prob * x.gain, 0) * K.CP_UNIT, top: outs.reduce((m, x) => (x.gain > m.gain ? x : m), outs[0]) };
  }
  /* One piece, everything the Sync tab shows about it (Shizu, 2026-12-24). Each line it holds: what it reads, the top
     of its range (what it reads bound to 100%), what both are worth, and what to do with it. Then what the piece
     lacks, split by what pays for it: Soul Codex (Bind to 100%), Philosopher's Stones (the Fuse line) and Syncs.
     A line is never rerolled for the stat it already is: a low roll is a Bind, not a Sync. */
  function pieceView(c, tr) {
    const pc = tr.piece, pool = tr.slot.pool, g = st.gear[pc.slot], m = st.metric;
    const list = c.sync[pc.slot] || [], first = list[0], known = !!(first && first.known);
    const all = K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, pc.ilvl)), m); // every line at the top of its range
    const v = { tr, pc, pool, g, known, all, outs: first ? first.outs : all, lines: [], held: 0, now: 0, perfect: 0, roll: { n: 0, cost: 0, gain: 0 }, bind: null, fuse: null };
    if (known) {
      const by = new Map(); for (const a of list) if (a.give) by.set(a.give.i, a);
      for (const ln of first.mine) {
        const a = by.get(ln.i) || null, top = ln.key ? all.find((x) => x.k === ln.key) : null, hi = top && top.hi != null ? top.hi : null;
        const val = Number(ln.value) || 0, share = ln.skill || !(hi > 0) ? 1 : Math.min(1, val / hi);
        const src = ln.skill ? null : g.lines[ln.i];
        const row = { ln, a, hi, val, top: ln.gain, now: ln.gain * share, fuse: !!(src && src.fuse), rule: a ? a.pick : null,
          verdict: !(ln.gain > 0) && !(a && a.rules.length) ? 'keep' : !a || !a.rules.length ? 'keep' : a.best ? 'roll' : 'dear' };
        if (row.verdict === 'roll') { v.roll.n++; v.roll.cost += a.best.kinah; v.roll.gain += a.best.eGain; }
        v.held += row.top; v.now += row.now; v.lines.push(row);
      }
      // the best set this many lines could be: a piece holds each stat once, a +1 skill line can repeat
      const stats = all.filter((x) => x.k).map((x) => x.gain).sort((a, b) => b - a), sk = (all.find((x) => x.skill) || { gain: 0 }).gain;
      for (let i = 0, j = 0; i < v.lines.length; i++) v.perfect += j < stats.length && stats[j] >= sk ? stats[j++] : sk;
      const want = new Set(all.filter((x) => x.k).slice(0, v.lines.filter((r) => !r.ln.skill).length).map((x) => x.k));
      for (const r of v.lines) r.want = !!(r.ln.key && want.has(r.ln.key) && r.top > 0);
      if (g.rate != null) { const bg = K.bindGain(pool, pc.ilvl, g.lines, g.rate), bc = K.bindCost(g.rate, st.prices.codex); v.bind = { rate: g.rate, cp: bg.cp, est: bg.est, lines: bg.lines, cost: bc }; }
      if (g.fused === false && pc.ilvl >= 54) v.fuse = fuseOdds(c, tr);
    }
    return v;
  }
  /* buy a gold piece for this slot or not, at your price: the gold option that leaves the most behind against the best
     Enhance and Sync on the worn piece */
  function goldPick(c, key) {
    const gp = c.gold[key]; if (!gp) return null;
    const lam = st.metric === 'cp' ? c.lam : st.lam.cp, net = (o) => o.cp / 100 * lam - o.cost, fr = c.front[key] || { combos: [], golds: [] };
    const best = (list) => list.reduce((b, o) => (o.cp > 0 && (!b || net(o) > net(b)) ? o : b), null);
    const g = best(gp.options), w = best(fr.combos), wn = w && net(w) > 0 ? net(w) : 0;
    // nothing pays: show the cheapest Combat Power a gold piece offers, so the price to wait for is on screen
    const show = g && net(g) > 0 ? g : gp.options.reduce((b, o) => (o.cp > 0 && (!b || o.cost / o.cp < b.cost / b.cp) ? o : b), null);
    return { key, gp, o: show, buy: !!(g && net(g) > 0 && net(g) > wn), w: w && net(w) > 0 ? w : null, net: g ? net(g) - wn : -Infinity, pays: !!(g && net(g) > 0), lam };
  }
  const VERDICT = { keep: 'Keep', roll: 'Reroll', dear: 'Keep' };
  const lineChip = (r) => h('span', { class: 'gl v-' + r.verdict + (r.want ? ' want' : '') + (r.top > 0 ? '' : ' dead') + (r.fuse ? ' fz' : '') },
    h('span', { class: 'gl-n', text: r.ln.skill ? r.ln.name : r.ln.name.replace(/ \[.*/, '') }), r.ln.skill ? null : h('span', { class: 'gl-v', text: trim(r.val) + (r.ln.pct ? '%' : '') }));
  function renderSyncPieces(c) {
    const m = st.metric, M = c.M, U = K.CP_UNIT, grid = clear($('syncGrid')), views = {};
    for (const tr of c.tracks) views[tr.piece.slot] = pieceView(c, tr);
    const keys = Object.keys(views), anyKnown = keys.some((k) => views[k].known);
    if (!views[st.syncSel]) st.syncSel = keys.find((k) => views[k].roll.n) || keys.find((k) => views[k].known) || keys[0] || '';
    // what is missing, by what pays for it
    const T = { bind: 0, bindN: 0, kinah: 0, codex: 0, fuse: 0, fuseN: 0, roll: 0, rollN: 0, rollCost: 0, held: 0, perfect: 0 };
    for (const k of keys) { const v = views[k];
      if (v.bind && v.bind.cp > 0) { T.bind += v.bind.cp; T.bindN++; T.kinah += v.bind.cost.kinah; T.codex += v.bind.cost.codex; }
      if (v.fuse) { T.fuse += v.fuse.avg; T.fuseN++; }
      T.roll += v.roll.gain; T.rollN += v.roll.n; T.rollCost += v.roll.cost; T.held += v.held; T.perfect += v.perfect; }
    const tiles = clear($('syncTiles')), tile = (k, val, s) => tiles.append(h('div', { class: 'tile' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: val }), h('p', { class: 's', text: s })));
    if (anyKnown) {
      tile('Missing: Soul Codex', '+' + fmtN(T.bind) + ' CP', T.bindN ? `${T.bindN} piece${T.bindN > 1 ? 's' : ''} under 100% · about ${fmtK(T.kinah)} Kinah, ${fmtN(T.codex)} Codex` : 'every piece is bound to 100%');
      tile('Missing: Philosopher’s Stones', '+' + fmtN(T.fuse) + ' CP', T.fuseN ? `${T.fuseN} piece${T.fuseN > 1 ? 's' : ''} with no Fuse line · ${T.fuseN * 2} stones, ${fmtK(T.fuseN * 1000000)} Kinah` : 'every piece has its Fuse line');
      tile('Rerolls at your price', fmtU(m, T.roll), T.rollN ? `${T.rollN} line${T.rollN > 1 ? 's' : ''} · ${fmtK(T.rollCost)} Kinah on average` : 'no line pays to reroll');
      tile('Lines held', T.perfect > 0 ? trim(100 * T.held / T.perfect, 0) + '%' : '—', `${fmtU(m, T.held)} of ${fmtU(m, T.perfect)} with perfect lines`);
    }
    // four rows of four (Shizu, 2026-12-24): weapon and guard, then armour, then accessories, bracelets last
    const GRID = ['weapon', 'guard', 'helm', 'shoulders', 'chest', 'legs', 'gloves', 'boots', 'cloak', 'necklace', 'earring1', 'earring2', 'ring1', 'ring2', 'bracelet1', 'bracelet2'];
    for (const sl of GRID.map((k) => K.SLOT[k]).concat(K.SLOTS.filter((x) => GRID.indexOf(x.key) < 0))) {
      const v = views[sl.key], g = st.gear[sl.key];
      if (!v) { grid.append(h('div', { class: 'gp off' }, h('span', { class: 'gp-top' }, h('b', { text: sl.name })), h('span', { class: 'gp-none', text: g.name ? 'not charted' : 'empty' }))); continue; }
      const on = st.syncSel === sl.key, pick = () => { st.syncSel = sl.key; save(); render(); };
      const card = h('button', { class: 'gp' + (on ? ' on' : '') + (v.roll.n ? ' roll' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: pick },
        h('span', { class: 'gp-top' }, h('b', { text: sl.name }), h('span', { class: 'gp-il', text: v.pc.ilvl + (g.rate != null ? ' · ' + trim(g.rate, 0) + '%' : '') })));
      if (!v.known) card.append(h('span', { class: 'gp-none', text: 'lines not read' }));
      else {
        const box = h('span', { class: 'gp-lines' }); for (const r of v.lines) box.append(lineChip(r)); card.append(box);
        card.append(h('span', { class: 'gp-bar', title: `Lines held: ${fmtU(m, v.held)} of ${fmtU(m, v.perfect)}` }, h('i', { style: `width:${v.perfect > 0 ? Math.round(100 * Math.min(1, v.held / v.perfect)) : 0}%` })));
        const miss = h('span', { class: 'gp-miss' }), cell = (k, val, cls) => miss.append(h('span', { class: cls || null }, h('small', { text: k }), h('b', { text: val })));
        cell('Codex', v.bind ? (v.bind.cp > 0 ? '+' + fmtN(v.bind.cp) : '✓') : '—', v.bind && v.bind.cp > 0 ? 'm-bind' : 'ok');
        cell('Fuse', v.fuse ? '+' + fmtN(v.fuse.avg) : g.fused ? '✓' : '—', v.fuse ? 'm-fuse' : 'ok');
        cell('Sync', v.roll.n ? fmtU(m, v.roll.gain) : '✓', v.roll.n ? 'm-roll' : 'ok');
        card.append(miss);
      }
      grid.append(card);
    }
    // the piece picked, in full
    const box = clear($('syncDetail')), v = views[st.syncSel];
    if (!v) { box.append(h('p', { class: 'dim', text: 'No piece to show.' })); return; }
    const g = v.g, pc = v.pc, lam = st.lam[m];
    box.append(h('div', { class: 'sd-head' }, h('h3', { text: v.tr.slot.name }), h('span', { class: 'dim', text: [g.name, 'item level ' + pc.ilvl, levelText(pc.enh, pc.amp), g.rate != null ? `Soul Binding ${trim(g.rate, 1)}%` : null].filter(Boolean).join(' · ') })));
    if (v.known) {
      const facts = h('div', { class: 'sd-facts' }), fact = (k, val, s, cls) => facts.append(h('div', { class: 'sd-fact' + (cls ? ' ' + cls : '') }, h('small', { text: k }), h('b', { text: val }), h('span', { text: s })));
      fact('Lines today', fmtU(m, v.now), `${fmtU(m, v.held)} bound to 100%`);
      fact('Perfect lines', fmtU(m, v.perfect), v.perfect > 0 ? `you hold ${trim(100 * v.held / v.perfect, 0)}%` : '');
      if (v.bind) fact('Missing: Soul Codex', v.bind.cp > 0 ? (v.bind.est ? 'about +' : '+') + fmtN(v.bind.cp) + ' CP' : 'nothing', v.bind.cp > 0 || v.bind.cost.binds ? `about ${v.bind.cost.binds} Bind${v.bind.cost.binds === 1 ? '' : 's'}: ${fmtK(v.bind.cost.kinah)} Kinah, ${fmtN(v.bind.cost.codex)} Codex` : 'bound to 100%', v.bind.cp > 0 ? 'm-bind' : 'ok');
      fact('Missing: Philosopher’s Stones', v.fuse ? '+' + fmtN(v.fuse.avg) + ' CP' : g.fused ? 'nothing' : '—', v.fuse ? `Fuse line, on average · best ${v.fuse.top.label} +${fmtN(v.fuse.top.gain * U)} · 2 stones, 1M Kinah${g.rate < 100 ? ', needs 100%' : ''}` : g.fused ? 'has its Fuse line' : 'no Fuse below item level 54', v.fuse ? 'm-fuse' : 'ok');
      fact('Rerolls at your price', v.roll.n ? fmtU(m, v.roll.gain) : 'none', v.roll.n ? `${v.roll.n} line${v.roll.n > 1 ? 's' : ''} · ${fmtK(v.roll.cost)} Kinah` : 'no line pays', v.roll.n ? 'm-roll' : 'ok');
      box.append(facts);
      // the lines held
      const tb = h('tbody'), th = (t, r) => h('th', { class: r ? 'r' : null, text: t });
      for (const r of v.lines.slice().sort((x, y) => y.top - x.top)) {
        const ln = r.ln, rule = r.rule, ls = rule ? ruleLines(rule) : [], u = ln.pct ? '%' : '';
        const low = !ln.skill && r.hi != null && r.hi - r.val > (ln.pct ? 0.05 : 1);
        tb.append(h('tr', { class: r.verdict === 'roll' ? 'in' : null },
          h('td', null, h('b', { text: ln.skill ? ln.name : ln.name.replace(/ \[.*/, '') }), r.fuse ? h('span', { class: 'chip fz', text: 'Fuse' }) : null, r.want ? h('span', { class: 'chip sv-want', text: 'top line' }) : !(r.top > 0) ? h('span', { class: 'chip sv-dead', text: 'dead' }) : null),
          h('td', { class: 'r nw' }, ln.skill ? '+1 level' : trim(r.val) + u, low ? h('span', { class: 'sub', text: `${trim(r.hi)}${u} bound` }) : null),
          h('td', { class: 'r' }, fmtU(m, r.now), low && r.top - r.now > 1e-9 ? h('span', { class: 'sub', text: fmtU(m, r.top) + ' bound' }) : null),
          h('td', null, h('b', { class: 'do-' + r.verdict, text: VERDICT[r.verdict] }), r.verdict === 'dear' && rule ? h('span', { class: 'sub nw', text: `pays past ${fmtR(rule.rate)}` }) : null),
          h('td', null, rule && ls.length ? [chips(ls.slice(0, 1), 1), ls.length > 1 ? h('span', { class: 'dim', text: ' or ' }) : null, ls.length > 1 ? chips(ls.slice(1).reverse(), 3) : null] : h('span', { class: 'dim', text: '—' })),
          h('td', { class: 'r nw' }, rule ? [fmtK(rule.kinah), h('span', { class: 'sub', text: trim(rule.syncs, 1) + ' Syncs' })] : '—'),
          h('td', { class: 'r nw' }, rule ? [fmtU(m, rule.eGain), h('span', { class: 'sub rate r-' + (rule.rate <= lam ? 'good' : rule.rate <= 2 * lam ? 'mid' : 'bad'), text: fmtR(rule.rate) + ' ' + M.per })] : '—')));
      }
      box.append(h('h4', { text: 'Lines on this piece' }), h('div', { class: 'tbl-wrap' }, h('table', { class: 'sd-tbl' }, h('thead', null, h('tr', null, th('Line'), th('Reads', 1), th(M.gainHead, 1), th('Do'), th('Reroll: settle at, or better'), th('Kinah', 1), th('Adds', 1))), tb)));
      const gk = goldPick(c, pc.slot);
      if (gk) box.append(h('p', { class: 'sd-gold' }, h('span', { class: 'tag', text: 'Gold piece' }), h('b', { class: gk.buy ? 'do-roll' : 'do-keep', text: gk.buy ? 'Buy' : 'Skip' }),
        h('span', { class: 'dim', text: gk.buy ? ` +${fmtN(gk.o.cp)} for ${fmtK(gk.o.cost)}, Bind included` : gk.o ? ` cheapest is ${fmtK(gk.o.cost / gk.o.cp)} per CP, Bind included` : ' nothing beats the worn piece' }),
        h('button', { class: 'btn sm', type: 'button', onclick: () => { goldOpen = pc.slot; render(); reveal('gold'); } }, 'Open')));
    } else box.append(h('p', { class: 'dim', text: 'Look your character up to read this piece’s lines. The list below is what the slot can roll.' }));
    // every line the slot rolls, best first
    const held = new Map(v.lines.filter((r) => r.ln.key).map((r) => [r.ln.key, r])), lb = h('tbody'), best = v.all.reduce((a, x) => Math.max(a, x.gain), 0);
    for (const x of v.all) {
      const mine = x.k ? held.get(x.k) : null, o = v.outs.find((y) => (x.k ? y.k === x.k : y.skill === x.skill && y.rest === x.rest));
      lb.append(h('tr', { class: mine ? 'held' : null },
        h('td', null, x.label.replace(/ \[.*/, ''), mine ? h('span', { class: 'chip sv-want', text: 'held' }) : null, x.est ? h('span', { class: 'dim', text: m === 'cp' && x.cpEst ? ' (a guess)' : '' }) : null),
        h('td', { class: 'r', text: x.hi != null ? `${trim(x.lo)}${x.unit} to ${trim(x.hi)}${x.unit}` : '—' }),
        h('td', { class: 'r' + (x.gain > 0 ? '' : ' dim') }, x.gain > 0 ? fmtU(m, x.gain) : 'none'),
        h('td', { class: 'bar' }, h('i', { style: `width:${best > 0 ? Math.round(100 * x.gain / best) : 0}%`, 'aria-hidden': 'true' })),
        h('td', { class: 'r', text: mine ? 'held' : o ? trim(o.prob * 100, 1) + '%' : '—' }),
        h('td', { class: 'r dim', text: mine || !o || !(o.prob > 0) ? '' : '1 in ' + fmtN(1 / o.prob) })));
    }
    box.append(h('h4', { text: 'Best lines for this slot' }), h('div', { class: 'tbl-wrap' }, h('table', { class: 'sd-tbl sd-pool' }, h('thead', null, h('tr', null, h('th', { text: 'Line' }), h('th', { class: 'r', text: 'Range' }), h('th', { class: 'r', text: M.gainHead + ' at top' }), h('th'), h('th', { class: 'r', text: 'Chance a Sync' }), h('th'))), lb)));
    $('syncPiecesNote').textContent = (anyKnown ? '' : 'Look your character up to read each piece’s lines. ')
      + `Every line counts at the top of its range: a low roll is fixed with Soul Codex (Bind), never with a Sync or a new piece. Sync first, Bind last: each Bind costs more than the one before. A Sync is ${fmtK(st.prices.sync)} Kinah; Bind costs are estimates (ten Binds from 0%: 2.13M Kinah and 408 Codex), with a Soul Codex counted at ${fmtK(st.prices.codex)} Kinah.`;
  }
  function renderSync(c) {
    const M = c.M, m = st.metric, lam = st.lam[m], cost = st.prices.sync, held = m === 'dmg' ? st.held / 100 : 0;
    $('heldCtl').style.display = m === 'dmg' ? '' : 'none';
    clear($('syncTbl').tHead).append(h('tr', null, h('th', { text: 'Slot' }), h('th', { text: 'Keep syncing until you land' }), h('th', { class: 'r', text: 'Syncs' }), h('th', { class: 'r', text: 'Kinah' }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: M.head }), h('th', { text: 'At your price' })));
    clear($('syncRules').tHead).append(h('tr', null, h('th', { text: 'Stop at' }), h('th', { class: 'r', text: 'Chance a Sync' }), h('th', { class: 'r', text: 'Syncs' }), h('th', { class: 'r', text: 'Kinah' }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: M.head })));
    clear($('syncLines').tHead).append(h('tr', null, h('th', { text: 'Line' }), h('th', { class: 'r', text: 'Range' }), h('th', { class: 'r', text: 'Chance a Sync' }), h('th', { class: 'r', text: M.gainHead + ' at top roll' })));
    const body = clear($('syncTbl').tBodies[0]);
    let shown = null;
    for (const pool of Object.keys(K.POOLS)) {
      const outs = K.metricOuts(K.syncOutcomes(A, c.s, c.p, pool, syncOpts(pool, st.tier)), m), rules = K.syncRules(outs, cost, held);
      const best = K.bestSync(rules, lam), r = best || K.cheapestSync(rules);
      if (pool === st.pool) shown = { outs, rules, pick: r, best };
      body.append(h('tr', { class: pool === st.pool ? 'on' : null, tabindex: 0, onclick: () => { st.pool = pool; save(); render(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.pool = pool; save(); render(); } } },
        h('td', { text: K.POOL_NAMES[pool] }),
        h('td', { text: r ? acceptText(r) : 'no line beats the one you hold' }),
        h('td', { class: 'r', text: r ? trim(r.syncs, 1) : '—' }),
        h('td', { class: 'r', text: r ? fmtK(r.kinah) : '—' }),
        h('td', { class: 'r', text: r ? fmtU(m, r.eGain) : '—' }),
        h('td', { class: 'r', text: r ? fmtR(r.rate) : '—' }),
        h('td', { class: best ? 'yes' : 'dim', text: best ? 'Worth it' : 'Too dear' })));
    }
    $('syncH').textContent = `${K.POOL_NAMES[st.pool]}: where to set the bar`;
    const lb = clear($('syncLines').tBodies[0]);
    for (const o of shown.outs) lb.append(h('tr', null,
      h('td', null, o.label, o.est ? h('span', { class: 'dim', text: m === 'cp' && o.cpEst ? ' (a guess)' : ' (range is an estimate)' }) : null),
      h('td', { class: 'r', text: o.hi != null ? `${trim(o.lo)}${o.unit} to ${trim(o.hi)}${o.unit}` : '—' }),
      h('td', { class: 'r', text: trim(o.prob * 100, 1) + '%' }),
      h('td', { class: 'r' + (o.gain > 0 ? '' : ' dim'), text: o.gain > 0 ? fmtU(m, o.gain) : 'none' })));
    const rb = clear($('syncRules').tBodies[0]);
    for (const r of shown.rules) {
      const worst = r.accept.reduce((x, y) => (y.gain < x.gain ? y : x), r.accept[0]);
      rb.append(h('tr', { class: shown.pick && r.threshold === shown.pick.threshold ? 'best' : null },
        h('td', { text: r.accept.length > 1 ? worst.label + ' or better' : worst.label + ' only' }),
        h('td', { class: 'r', text: trim(r.pAcc * 100, 1) + '%' }),
        h('td', { class: 'r', text: trim(r.syncs, 1) }),
        h('td', { class: 'r', text: fmtK(r.kinah) }),
        h('td', { class: 'r', text: fmtU(m, r.eGain) }),
        h('td', { class: 'r', text: fmtR(r.rate) })));
    }
    if (!shown.rules.length) rb.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'No line in this list beats the one you hold.' })));
    $('syncNote').textContent = `Priced at ${fmtK(cost)} Kinah a Sync and judged at ${fmtR(lam)} Kinah ${M.per}. The highlighted row ${shown.best ? 'leaves the most behind at that price' : 'is the cheapest; none pays at that price'}. `
      + (st.pool === 'bracelet' ? 'Bracelets roll eight deity stats (never Time or Space) and no skill lines.' : 'Every line the slot can roll is listed (Aion 2 Maps’ read of the client). A piece never holds a stat twice, so on your own pieces the stats they hold leave the list and the rest get likelier.');
  }

  /* ---------- the target ---------- */
  const goldTo = (o) => (o.level > 15 ? '+15, then ' + o.label : '+15');
  const KIND = { hone: 'Hone', sync: 'Sync', craft: 'Craft', stone: 'Stones', gold: 'Buy' };
  const KIND_NAME = { stone: 'Manastones and Soulstones', hone: 'Honing', gold: 'Buying gold gear', sync: 'Sync', craft: 'Crafting' };
  const stoneName = (type, kind) => K.STONE_PRICE[type][kind][0];
  function stepWhat(o) {
    const pc = o.track.piece;
    if (o.kind === 'hone') return [levelText(pc.enh, pc.amp) + ' → ', h('b', { text: o.row.label })];
    if (o.kind === 'craft') return [o.craft.road.keep ? 'Transfer craft to ' : null, h('b', { text: K.RUNGS[o.craft.rung] }), ` (item level ${o.craft.ilvl}) → `, h('b', { text: o.craft.row.label })];
    if (o.kind === 'gold') return [h('b', { text: 'Item level 36 piece' }), ' with ', settleOn(o.gold.rule), ' → ', h('b', { text: '+15' }), ', Transfer', o.gold.end && o.gold.end.road ? [o.gold.end.road.keep ? ' onto the worn piece, Transfer craft it to ' : ' onto a crafted ', h('b', { text: `${K.RUNGS[o.gold.end.rung]} (${o.gold.end.ilvl})` })] : null,
      o.gold.level > 15 ? [', then ', h('b', { text: o.gold.label })] : null, o.gold.after && o.gold.after.length ? h('span', { class: 'dim', text: `, and Sync ${o.gold.after.length} leftover line${o.gold.after.length > 1 ? 's' : ''}` }) : null];
    if (o.kind === 'stone') return [h('b', { text: stoneName(o.stone.type, o.grade) }), ` until the set is +${fmtN(o.rule.bar)} or more (now +${fmtN(o.stone.held)})`];
    const ls = ruleLines(o.rule);
    return [o.advice.give ? lineText(o.advice.give) : 'a dead line', ' → ', chips(ls.slice(0, 1), 1), ls.length > 1 ? h('span', { class: 'dim', text: ' or better: ' }) : null, ls.length > 1 ? chips(ls.slice(1).reverse(), 3) : null];
  }
  function goTo(id, fn) { return h('button', { class: 'btn sm', type: 'button', onclick: (e) => { e.stopPropagation(); if (fn) fn(); save(); render(); reveal(id); } }, 'Full breakdown'); }
  function stepMore(o) {
    const box = h('div', { class: 'step-more' }), tb = h('tbody'), row = (a, b, cc, d) => tb.append(h('tr', null, h('td', { text: a }), h('td', { class: 'r dim', text: b }), h('td', { class: 'r', text: cc }), h('td', { class: 'r', text: d })));
    if (o.kind === 'hone') {
      for (const r of o.track.rows) { if (r.level > o.row.level) break; row(r.label, r.maxTries > 1 ? `${fmtPct(r.chance)}, ${trim(r.tries, 1)} tries` : 'always', '+' + fmtN(r.cp), fmtK(r.cost)); }
      box.append(h('table', null, tb), goTo('piece', () => { st.tab = o.track.piece.slot; }));
    } else if (o.kind === 'gold') {
      goldRows(o.gold, o.plan, row);
      box.append(h('table', null, tb), goTo('gold'));
    } else if (o.kind === 'stone') {
      row('One engraving', `${fmtPct(o.rule.p)} reach the bar`, '', fmtK(o.stone.kinds[o.grade].cost));
      row('On average', `${trim(o.rule.tries, 1)} engravings`, '+' + fmtN(o.rule.gain), fmtK(o.rule.kinah));
      box.append(h('table', null, tb), goTo('stones'));
    } else if (o.kind === 'sync') {
      const held = o.advice.held;
      for (const x of ruleLines(o.rule).reverse()) row(topText(x), trim(x.prob / o.rule.pAcc * 100, 0) + '% of the time', fmtU('cp', x.gain - held), '');
      row('On average', `${trim(o.rule.syncs, 1)} Syncs`, fmtU('cp', o.rule.eGain), fmtK(o.rule.kinah));
      box.append(h('table', null, tb), goTo('syncs'));
    } else {
      const cr = o.craft;
      for (const s of cr.road.steps) row(s.name, s.expected < s.cost ? 'skipped one time in four' : s.bill.length + ' materials', '', fmtK(s.expected));
      if (cr.stones > 0) row(cr.rung >= 6 && !K.isHeroic(tr.piece.ilvl) ? 'Transfer the worn piece onto the Wise piece' : 'Transfer the worn piece onto it', `${cr.stones} Transfer Stone${cr.stones > 1 ? 's' : ''}${K.isHeroic(tr.piece.ilvl) ? ' (Heroic)' : ''}, levels and lines kept`, '', fmtK(cr.move));
      else row('Levels and lines', 'carried up by the Transfer craft', '', fmtK(0));
      if (cr.row.level > cr.from) row(`Enhance and Amplify to ${cr.row.label}`, 'from ' + lvLabel(cr.ilvl, cr.from), '', fmtK(cr.hone));
      if (cr.guess) row('Estimate', cr.road.guess ? 'Heroic recipe amounts and chances are not confirmed' : 'Heroic chances are not confirmed', '', '');
      if (cr.extra > 0 && cr.line) row(`Its extra line${cr.extra > 1 ? 's' : ''}: ${ruleLines(cr.line).length ? topText(ruleLines(cr.line)[0]) + ' or better' : 'whatever lands'}`, `${trim(cr.extra * cr.line.syncs, 1)} Syncs`, fmtU('cp', cr.lineGain), fmtK(cr.lineCost));
      box.append(h('table', null, tb), goTo('craft'));
    }
    return box;
  }
  function renderTarget(c) {
    const now = st.cp, first = Math.floor(now / 10000) * 10000 + 10000, target = st.target > now ? st.target : first;
    if (document.activeElement !== $('f-cp')) $('f-cp').value = now ? fmtN(now) : '';
    if (document.activeElement !== $('f-target')) $('f-target').value = fmtN(target);
    // Stigma and boards cost no Kinah: what is switched on comes off the Combat Power the gear has to find
    const free = c.extras.filter((x) => st.grow[x.key] && x.cp >= 1), freeCp = free.reduce((a, x) => a + x.cp, 0);
    const sol = c.sol, res = sol.at(target - now - freeCp);
    const gb = clear($('tgGrow'));
    if (c.extras.length) gb.append(h('span', { class: 'bps-k', text: 'No Kinah' }));
    for (const x of c.extras) gb.append(h('button', { class: 'bp' + (st.grow[x.key] ? ' on' : '') + (x.cp >= 1 ? '' : ' off'), type: 'button', 'aria-pressed': st.grow[x.key] ? 'true' : 'false', disabled: x.cp >= 1 ? null : '',
      title: 'Count this as done, so the gear has less to find', onclick: () => { st.grow[x.key] = !st.grow[x.key]; save(); render(); } },
      h('b', { text: x.name }), h('span', { text: x.cp >= 1 ? `+${fmtN(x.cp)} · ${x.cost}` : 'nothing left' })));
    // every 10,000 from here
    const cb = clear($('tgChips'));
    for (let t = first, n = 0; n < 12; t += 10000, n++) {
      const r = sol.at(t - now - freeCp);
      cb.append(h('button', { class: 'bp' + (t === target ? ' on' : '') + (r.ok ? '' : ' off'), type: 'button', onclick: () => { st.target = t; st.open = ''; save(); render(); } },
        h('b', { text: fmtN(t / 1000) + 'k' }), h('span', { text: r.ok ? fmtK(r.cost) : 'out of reach' })));
      if (!r.ok) break;
    }
    const sum = clear($('tgSum')), list = clear($('tgSteps'));
    if (!res.ok) {
      sum.append(h('p', { class: 'v', text: 'Out of reach' }), h('p', { class: 's', text: `Everything charted adds ${fmtN(sol.reach)}: up to ${fmtN(now + sol.reach)}.` }));
    } else {
      const picks = res.picks.flatMap((x) => x.option.parts || [x.option]).sort((a, b) => a.cost / a.cp - b.cost / b.cp), max = picks.reduce((m, o) => Math.max(m, o.cost), 1);
      sum.append(h('p', { class: 'v' }, h('b', { text: fmtK(res.cost) }), ' Kinah'), h('p', { class: 's', text: `+${fmtN(res.cp)} Combat Power in ${picks.length} step${picks.length === 1 ? '' : 's'}, on average` + (freeCp ? `, after +${fmtN(freeCp)} from ${free.map((x) => x.name).join(', ')}` : '') }));
      for (const x of free) list.append(h('div', { class: 'step k-grow', role: 'button', tabindex: 0, onclick: () => reveal('grow') },
        h('span', { class: 'pc', text: x.name }), h('span', { class: 'what' }, h('span', { class: 'ln' }, h('span', { class: 'tag', text: 'Free' }), h('span', null, x.what.map((w, i) => [i ? ', ' : '', w])))),
        h('span', { class: 'cpv', text: '+' + fmtN(x.cp) }), h('span', { class: 'cost' }, h('i', { style: 'width:2%', 'aria-hidden': 'true' }), h('span', { text: x.cost }))));
      // one section per kind of step, so every Sync sits together; one bar per step
      const line = (o) => h('span', { class: 'ln k-' + o.kind }, h('span', { class: 'tag', text: KIND[o.kind] }), h('span', null, stepWhat(o)));
      // Kinah for one Combat Power, coloured against the price typed on the left: at or under it, up to twice, or more
      const fair = st.lam.cp / 100, tier = (r) => (r <= fair ? 'good' : r <= 2 * fair ? 'mid' : 'bad');
      const rate = (cost, cp) => (cp > 0 ? h('span', { class: 'rate r-' + tier(cost / cp), title: 'Kinah for one Combat Power' }, fmtK(cost / cp), h('small', { text: ' /CP' })) : h('span', { class: 'rate' }));
      if (picks.length) list.append(h('div', { class: 'rate-key' }, 'Kinah per CP: ', h('span', { class: 'rate r-good', text: `up to ${fmtK(fair)}` }), ' your price · ',
        h('span', { class: 'rate r-mid', text: `up to ${fmtK(2 * fair)}` }), ' · ', h('span', { class: 'rate r-bad', text: 'more' })));
      for (const kind of ['stone', 'hone', 'gold', 'sync', 'craft']) {
        const items = picks.filter((o) => o.kind === kind); if (!items.length) continue;
        list.append(h('div', { class: 'kind-h k-' + kind }, h('span', { class: 'tag', text: KIND[kind] }), h('b', { text: KIND_NAME[kind] }),
          h('span', { class: 'dim', text: `${items.length} step${items.length > 1 ? 's' : ''}` }),
          h('span', { class: 'sum' }, h('b', { text: '+' + fmtN(items.reduce((x, o) => x + o.cp, 0)) }), ' · ' + fmtK(items.reduce((x, o) => x + o.cost, 0)) + ' · ', rate(items.reduce((x, o) => x + o.cost, 0), items.reduce((x, o) => x + o.cp, 0)))));
        items.forEach((o, i) => {
          const key = kind + ':' + o.track.piece.slot + ':' + i, open = st.open === key;
          const toggle = () => { st.open = open ? '' : key; save(); render(); };
          list.append(h('div', { class: 'step v5' + (open ? ' open' : ''), role: 'button', tabindex: 0, 'aria-expanded': open ? 'true' : 'false', onclick: toggle,
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } } },
            h('span', { class: 'pc', text: o.slot.name }), h('span', { class: 'what' }, h('span', null, stepWhat(o))), h('span', { class: 'cpv', text: '+' + fmtN(o.cp) }), rate(o.cost, o.cp),
            h('span', { class: 'cost' }, h('i', { style: `width:${Math.max(2, 100 * o.cost / max).toFixed(0)}%`, 'aria-hidden': 'true' }), h('span', { text: fmtK(o.cost) }))));
          if (open) list.append(h('div', { class: 'step-more' }, h('p', { class: 'sm-h' }, line(o), h('span', { class: 'cpv', text: ` +${fmtN(o.cp)} for ${fmtK(o.cost)}` })), stepMore(o)));
        });
      }
      if (!picks.length && !free.length) list.append(h('p', { class: 'dim', text: 'You are there already.' }));
    }
    const P = c.plan, SP = c.syncPlan, effCp = st.metric === 'cp' ? P.cp + SP.gain * K.CP_UNIT : P.cp;
    $('tgNote').textContent = (now ? '' : 'Type your Combat Power, or look your character up, to plan against real breakpoints. ')
      + `At your price (${fmtR(c.lam)} Kinah ${c.M.per}) the plan below ends at ${now ? fmtN(now + effCp) : '+' + fmtN(effCp)} for ${fmtK(P.cost + (st.metric === 'cp' ? SP.cost : 0))}. `
      + 'The road here is the cheapest mix of Enhance, Amplify, Sync, crafting and bought gold pieces that reaches the target; costs are averages, and a Sync’s Combat Power is what it lands on average. Pick a step to open it.';
    $('heroK').textContent = `To reach ${fmtN(target)} Combat Power`;
    const hv = clear($('heroV'));
    if (res.ok) hv.append(h('b', { text: fmtK(res.cost) }), ' Kinah for ', h('b', { text: '+' + fmtN(res.cp) })); else hv.append('Out of reach of what is charted');
    $('heroS').textContent = `At ${fmtR(c.lam)} Kinah ${c.M.per}, your price buys ${c.M.total((st.metric === 'cp' ? P.cp / 100 : P.gain * 100) + SP.gain * 100)} for ${fmtK(P.cost + SP.cost)}.`;
  }

  /* ---------- Stigma and Daevanion ---------- */
  /* The sums take a second, so they are kept until the lookup, the Combat Power or a budget changes. */
  let growMemo = { key: '', boards: null, val: null };
  function growCalc() {
    if (!st.boards || !st.skills) return null;
    const key = [st.cp, st.pts, st.crystals, st.arielCrystals, st.marchutanCrystals].join('|');
    if (growMemo.boards === st.boards && growMemo.key === key) return growMemo.val;
    K.tune(st.cp);
    const val = { stigma: K.stigmaPlan(st.skills, st.pts), stat: K.boardPlan(st.boards, st.skills, 'stat', st.crystals),
      ariel: K.boardPlan(st.boards, st.skills, 'ariel', st.arielCrystals), azphel: K.boardPlan(st.boards, st.skills, 'azphel', 0),
      marchutan: K.boardPlan(st.boards, st.skills, 'marchutan', st.marchutanCrystals) };
    growMemo = { key, boards: st.boards, val };
    growSearch(val);
    return val;
  }
  /* The boards' best route is the Daevanion Optimizer's own search (daevanion/optimizer.js) at that page's default
     settings: every reset allowed, the same rounds and seed, skill points taken as maxed. It takes seconds, so the
     quick rule's answer (K.bestBoard) is shown first, marked as still searching, and swapped when the search ends.
     Combat Power is always today's: the board the search picked, at the skill levels the character has now. */
  let growJob = null;
  function growSearch(val) {
    if (growJob) { clearTimeout(growJob.timer); growJob = null; }
    const O = window.A2DV; if (!O) return;
    const extra = {}; for (const k of st.skills || []) if (k.x > 0) extra[k.name] = k.x;
    const jobs = [];
    const add = (p, key, slot, B) => {
      const M = K.boardModel(st.boards, st.skills, p.M.ids); O.skillPoints(M, extra, true);
      jobs.push({ p, slot, R: O.runner(K, M, B, key) });
    };
    const pools = ['marchutan', 'ariel', 'stat'].filter((k) => val[k] && val[k].best);
    for (const k of pools) { val[k].wait = true; add(val[k], k, 'best', val[k].best.budget); }
    for (const k of pools) if (val[k].spent > 0 && val[k].spent < val[k].best.budget) add(val[k], k, 'same', val[k].spent);
    if (!jobs.length) return;
    const job = growJob = { timer: null };
    const land = (j) => {
      const r = j.R.result(), p = j.p, s = p.M.state(r.open);
      const plan = { cp: p.M.value(s), base: p.cp, gain: p.M.value(s) - p.cp, maxed: r.gain, spent: s.spent, was: p.spent, budget: r.budget, state: s,
        take: r.take.map((n) => p.M.nodes[n.i]), drop: r.drop.map((n) => p.M.nodes[n.i]) };
      p[j.slot] = plan;
      if (j.slot === 'best') { p.wait = false; if (p.spent >= plan.budget) p.same = plan; }
    };
    const tick = () => {
      if (growJob !== job || growMemo.val !== val) return;
      const j = jobs[0];
      if (j.R.tick(12).done) { // short slices: a frame still fits between two of them, so the page scrolls while it searches
        land(j); jobs.shift();
        // once when the routes are in, once more for "same crystals". The kept sums hold this plan: only its switches are stale.
        if (!jobs.length || jobs[0].slot !== j.slot) { if (C && C.grow === val) C.extras = growExtras(val); render(); }
      }
      if (jobs.length) job.timer = setTimeout(tick, 0); else growJob = null;
    };
    job.timer = setTimeout(tick, 0);
  }
  /* what the three switches at the top add to the plan: [{ key, name, cp, cost (text), what (nodes) }] */
  function growExtras(g) {
    if (!g) return [];
    const out = [], sg = g.stigma;
    out.push({ key: 'stigma', name: 'Stigma', cp: sg.best.gain, cost: `${fmtN(sg.best.pts)} points`,
      what: sg.rows.filter((r) => r.to > r.level).map((r) => [h('b', { text: r.name || 'Empty slot' }), ` ${r.level} → ${r.to}`]) });
    for (const [key, name] of [['stat', 'Stat boards'], ['ariel', 'Ariel'], ['marchutan', 'Marchutan']]) {
      const p = g[key]; if (!p || !p.best) continue;
      const more = p.best.spent - p.spent;
      out.push({ key: key === 'stat' ? 'board' : key, name, cp: p.best.gain, cost: (more > 0 ? `${fmtN(more)} crystals` : 'no crystals') + (p.best.drop.length ? ' + reset' : ''),
        what: [[`open ${p.best.take.length} node${p.best.take.length === 1 ? '' : 's'}`, p.best.drop.length ? `, close ${p.best.drop.length}` : '']] });
    }
    return out;
  }
  const GRADE = { Common: 'g1', Rare: 'g2', Legend: 'g3', Unique: 'g4' };
  /* nodes as counted chips: "Attack Bonus +3 ×2" */
  function nodeChips(nodes, max) {
    const by = new Map();
    for (const n of nodes) by.set(n.label, (by.get(n.label) || 0) + 1);
    const all = [...by.entries()].sort((a, b) => b[1] - a[1]), box = h('span', { class: 'chips' });
    for (const [label, n] of all.slice(0, max)) box.append(h('span', { class: 'chip', text: n > 1 ? `${label} ×${n}` : label }));
    if (all.length > max) box.append(h('span', { class: 'chip more', text: `+${all.length - max} more` }));
    return box;
  }
  function boardMaps(p) {
    const M = p.M, plan = p.best, wrap = h('div', { class: 'maps' });
    for (const id of M.ids) {
      const ns = M.nodes.filter((n) => n.board === id); if (!ns.length) continue;
      const r0 = Math.min(...ns.map((n) => n.r)), c0 = Math.min(...ns.map((n) => n.c)), cols = Math.max(...ns.map((n) => n.c)) - c0 + 1;
      const grid = h('div', { class: 'map', style: `grid-template-columns:repeat(${cols},var(--cell))`, role: 'img', 'aria-label': ns[0].boardName + ' board' });
      let open = 0, spent = 0, tot = 0;
      for (const n of ns) {
        const keep = plan ? plan.state.open[n.i] : n.was, cp = n.skill ? K.nodeGain(M, p.now, n, true) : n.stat;
        if (!n.start) { tot += n.cost; if (n.was) { open++; spent += n.cost; } }
        const cls = 'cell ' + (n.start ? 'start' : (GRADE[n.grade] || 'g1') + (n.was ? ' on' : '') + (n.was && !keep ? ' drop' : '') + (!n.was && keep ? ' take' : '') + (n.skill ? ' sk' : ''));
        grid.append(h('i', { class: cls, style: `grid-row:${n.r - r0 + 1};grid-column:${n.c - c0 + 1}`,
          title: n.start ? 'Start' : `${n.label} · ${n.cost} crystal${n.cost > 1 ? 's' : ''} · ${n.was ? 'open' : '+' + fmtN(cp) + ' Combat Power'}${n.was && !keep ? ' · close it' : ''}${!n.was && keep ? ' · open it' : ''}${n.guess ? ' · a guess' : ''}` }));
      }
      wrap.append(h('figure', { class: 'mapbox' }, h('figcaption', null, h('b', { text: ns[0].boardName }), h('span', { text: ` ${spent} / ${tot}` })), grid));
    }
    return wrap;
  }
  function boardBlock(title, p, capId, capKey, pool) {
    const box = h('div', { class: 'grow-block' });
    const cap = h('label', { class: 'ctrl sm' }, 'Crystals you can hold', h('span', { class: 'inp' }, h('input', { type: 'number', id: capId, min: 0, step: 1, value: st[capKey], inputmode: 'numeric',
      onchange: (e) => { st[capKey] = Math.max(0, Math.round(num(e.target.value))); save(); render(); } })));
    box.append(h('div', { class: 'grow-h' }, h('h3', { text: title }), cap));
    const facts = h('div', { class: 'facts' });
    const fact = (k, v, s, on) => facts.append(h('div', { class: 'fact' + (on ? ' on' : '') }, h('span', { class: 'k', text: k }), h('b', { text: v }), h('span', { class: 's', text: s })));
    fact('Open now', '+' + fmtN(p.cp), `${p.spent} of ${p.total} crystals`);
    fact('Same crystals, best route', p.same.gain >= 1 ? '+' + fmtN(p.same.gain) : 'no gain', p.same.gain >= 1 ? `close ${p.same.drop.length}, open ${p.same.take.length}` : 'nothing better found', p.same.gain >= 1);
    const maxed = p.best.maxed != null && Math.abs(p.best.maxed - p.best.gain) >= 1 ? ` · +${fmtN(p.best.maxed)} once skill points are maxed` : '';
    fact(`At ${fmtN(p.best.budget)} crystals`, '+' + fmtN(p.best.gain), p.wait ? 'a first route · searching for the best one…' : `${fmtN(p.best.spent - p.spent)} more crystals${maxed}`, p.best.gain >= 1);
    fact('Every node', '+' + fmtN(p.full.gain), `${fmtN(p.full.crystals)} more crystals`);
    box.append(facts, boardMaps(p));
    box.append(h('p', { class: 'legend' }, h('i', { class: 'cell g1 on' }), 'stat', h('i', { class: 'cell g2 on sk' }), 'Passive +1', h('i', { class: 'cell g3 on sk' }), 'Active +1', h('i', { class: 'cell g4 on' }), 'core',
      h('i', { class: 'cell g1' }), 'not open', h('i', { class: 'cell g1 take' }), 'open it', h('i', { class: 'cell g1 on drop' }), 'close it'));
    const tb = h('tbody'), row = (k, v) => tb.append(h('tr', null, h('th', { text: k }), h('td', null, v)));
    if (p.best.take.length) row('Open', nodeChips(p.best.take, 8));
    if (p.best.drop.length) row('Close', nodeChips(p.best.drop, 8));
    if (p.buys.length) row('Best next', h('span', { class: 'chips' }, p.buys.slice(0, 5).map((x) => h('span', { class: 'chip', title: x.path.length > 1 ? `${x.path.length} nodes on the way` : '', text: `${x.node.label} · ${x.cost}c · +${fmtN(x.gain)}` }))));
    box.append(h('table', { class: 'grow-t' }, tb));
    if (pool && st.name) box.append(h('p', { class: 'legend' }, h('a', { href: `daevanion/?server=${encodeURIComponent(st.server)}&name=${encodeURIComponent(st.name.trim())}&board=${pool}&crystals=${p.best.budget}`, text: 'Open this route in the Daevanion Optimizer' }),
      h('span', { class: 'dim', text: ' · the same search, with priorities, caps and pins to change' })));
    return box;
  }
  function renderGrow(c) {
    const g = c.grow, tiles = clear($('growTiles')), body = clear($('growBody'));
    if (!g) { $('growNote').textContent = 'Look your character up at the top to read its Stigma and Daevanion boards.'; return; }
    const tile = (k, v, s) => tiles.append(h('div', { class: 'tile' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: v }), h('p', { class: 's', text: s })));
    const sg = g.stigma;
    tile('Stigma', '+' + fmtN(sg.cp), `+${fmtN(sg.best.gain)} at ${fmtN(st.pts)} points · +${fmtN(sg.full.gain)} all at 20`);
    if (g.stat) tile('Stat boards', '+' + fmtN(g.stat.cp), `+${fmtN(g.stat.best.gain)} at ${fmtN(g.stat.best.budget)} crystals · +${fmtN(g.stat.full.gain)} full`);
    if (g.ariel) tile('Ariel', '+' + fmtN(g.ariel.cp), `+${fmtN(g.ariel.best.gain)} at ${fmtN(g.ariel.best.budget)} crystals · +${fmtN(g.ariel.full.gain)} full`);
    if (g.marchutan) tile('Marchutan', '+' + fmtN(g.marchutan.cp), g.marchutan.spent ? `+${fmtN(g.marchutan.best.gain)} at ${fmtN(g.marchutan.best.budget)} crystals · +${fmtN(g.marchutan.full.gain)} full` : `not started · +${fmtN(g.marchutan.best.gain)} at ${fmtN(g.marchutan.best.budget)} crystals`);
    if (g.azphel) tile('Azphel', '+' + fmtN(g.azphel.cp), 'PvP stats add no Combat Power');
    // Stigma: one row a slot
    const sb = h('div', { class: 'grow-block' });
    sb.append(h('div', { class: 'grow-h' }, h('h3', { text: 'Stigma' }), h('label', { class: 'ctrl sm' }, 'Points you can hold', h('span', { class: 'inp' }, h('input', { type: 'number', id: 'f-pts', min: 0, step: 1, value: st.pts, inputmode: 'numeric',
      onchange: (e) => { st.pts = Math.max(0, Math.round(num(e.target.value))); save(); render(); } })))));
    for (const r of sg.rows) {
      const bar = h('span', { class: 'lvbar', role: 'img', 'aria-label': `level ${r.level} of 20` });
      for (let n = 1; n <= K.STIGMA_CAP; n++) bar.append(h('i', { class: (n <= r.level ? 'on' : n <= r.to ? 'to' : '') + (n % 5 === 0 ? ' perk' : '') }));
      sb.append(h('div', { class: 'grow-row' + (r.gain ? '' : ' done') }, h('span', { class: 'pc', text: r.name || 'Empty slot' }), bar,
        h('span', { class: 'lv', text: r.level < K.STIGMA_CAP ? `${r.level} → ${K.STIGMA_CAP}` : String(r.level) }),
        h('span', { class: 'cpv', text: r.gain ? '+' + fmtN(r.gain) : 'max', title: 'Combat Power from here to level 20' }),
        h('span', { class: 'cost', text: r.pts ? `${r.pts} points` : '' })));
    }
    const shards = Math.min(K.SHARDS_FOR_KINAH, sg.full.pts);
    sb.append(h('p', { class: 'legend' }, h('i', { class: 'pip on' }), 'held', h('i', { class: 'pip to' }), `next ${sg.best.pts} points`, h('i', { class: 'pip perk' }), 'perk level',
      h('span', { class: 'dim', text: ` · ${fmtN(sg.spent)} points spent · ${shards} shards sell for Kinah: ${fmtK(shards * K.SHARD_KINAH)}` })));
    body.append(sb);
    if (g.stat) body.append(boardBlock('Daevanion: Nezekan, Zikel, Vaizel, Triniel', g.stat, 'f-crystals', 'crystals', 'stat'));
    if (g.ariel) body.append(boardBlock('Daevanion: Ariel', g.ariel, 'f-arielCrystals', 'arielCrystals', 'ariel'));
    if (g.marchutan) body.append(boardBlock('Daevanion: Marchutan', g.marchutan, 'f-marchutanCrystals', 'marchutanCrystals', 'marchutan'));
    $('growNote').textContent = 'Read from NC’s lookup. Combat Power per skill level is what Aion 2 Maps’ Build Analyzer shows for every character. '
      + 'A node’s stats are priced for the average character at your Combat Power; Boss Damage Tolerance is read on one character. On Marchutan, Weapon Damage Tolerance and HP increase are guesses, and Endurance and Restoration count as 0. The best route is the Daevanion Optimizer’s search at its default settings, so both pages show the same board: a search, not a proof, and it chases Combat Power only (it will close a damage node for a skill level). It prices every skill as if its skill points were spent to level 10, so the route does not change when they are; the Combat Power shown is what the route adds at today’s levels. A reset costs 500 Kinah a node.';
  }

  /* ---------- below item level 86 ---------- */
  function renderUp(c) {
    const M = c.M, m = st.metric, body = clear($('upTbl').tBodies[0]), val = (r) => (m === 'cp' ? r.cp / K.CP_UNIT : r.gain), move = moveCost(86);
    clear($('upTbl').tHead).append(h('tr', null, h('th', { text: 'Piece' }), h('th', { text: 'Today' }), h('th', { class: 'r', text: 'On an 86 piece' }), h('th', { class: 'r', text: 'Transfer' }), h('th', { class: 'r', text: M.short })));
    let n = 0, gain = 0, cost = 0, est = false;
    for (const sl of K.SLOTS) {
      const g = st.gear[sl.key], src = g.off ? g.real : { ilvl: g.ilvl, enh: g.enh, amp: g.amp };
      if (!src || !(src.ilvl < 86)) continue;
      const sw = K.swap(A, c.s, c.p, { slot: sl.key, ilvl: src.ilvl, enh: src.enh, amp: src.amp }, 86, c.prices, src.enh + src.amp); if (!sw) continue;
      const same = sw.rows[0];
      n++; gain += val(same); cost += move; est = est || sw.est;
      body.append(h('tr', null, h('td', { class: 'nw' }, h('b', { text: sl.name }), g.name ? h('span', { class: 'sub', text: g.name }) : null),
        h('td', { text: `${src.ilvl}, ${levelText(src.enh, src.amp)}` }),
        h('td', { class: 'r' }, h('b', { text: fmtU(m, val(same)) }), h('span', { class: 'sub', text: 'kept at ' + same.label })),
        h('td', { class: 'r' }, fmtK(move), h('span', { class: 'sub', text: K.transferStones(86) + ' stones' })), h('td', { class: 'r', text: val(same) > 0 ? fmtR(move / val(same) / 100) : '—' })));
    }
    if (n > 1) body.append(h('tr', { class: 'best' }, h('td', { text: 'All of them' }), h('td'), h('td', { class: 'r' }, h('b', { text: fmtU(m, gain) })), h('td', { class: 'r', text: fmtK(cost) }), h('td', { class: 'r', text: gain > 0 ? fmtK(cost / gain / 100) : '—' })));
    if (!n) body.append(h('tr', null, h('td', { colspan: 5, class: 'dim', text: 'Every piece read is item level 86 or higher.' })));
    $('upNote').textContent = `The worn piece Transferred onto an item level 86 piece in the same slot: Enhance, Amplify and lines come along, so the only bill is ${K.transferStones(86)} Transfer Stones (${fmtK(move)} at your worth for a stone). The 86 piece itself is not priced, so add what it costs you. `
      + (est ? 'Pieces below item level 62, pieces that are not Unique, and bracelets are estimates: their stats are worked out from the levels that were read.' : '');
  }

  /* ---------- Season 2 drops: the worn piece moved onto an Afflicted Bakarma (98) or Ancient Spirit (110) piece ---------- */
  const DROP98 = { weapon: 1, necklace: 1, earrings: 1, ring: 1 }; // NC's notes: weapons and accessories
  function renderDrops(c) {
    const M = c.M, m = st.metric, body = clear($('dropTbl').tBodies[0]), val = (r) => (m === 'cp' ? r.cp / K.CP_UNIT : r.gain);
    clear($('dropTbl').tHead).append(h('tr', null, h('th', { text: 'Piece' }), h('th', { text: 'Today' }), h('th', { text: 'Onto' }), h('th', { class: 'r', text: 'Adds' }), h('th', { class: 'r', text: 'Transfer' }), h('th', { class: 'r', text: M.short })));
    let n = 0;
    for (const tr of c.tracks) {
      const pc = tr.piece, pool = tr.slot.pool, g = st.gear[pc.slot]; if (pool === 'bracelet') continue;
      const sl = c.sync[pc.slot], held = sl && sl[0] && sl[0].mine ? sl[0].mine.reduce((a, ln) => a + (ln.key ? ln.gain : 0), 0) : 0;
      for (const [ilvl, name] of [[98, 'Afflicted Bakarma'], [110, 'Ancient Spirit']]) {
        if (pc.ilvl >= ilvl || (ilvl === 98 && !DROP98[pool]) || K.isHeroic(pc.ilvl)) continue;
        const sw = K.swap(A, c.s, c.p, pc, ilvl, c.prices, pc.enh + pc.amp); if (!sw) continue;
        const same = sw.rows[0], lines = held * (K.tierOf(ilvl) / K.tierOf(pc.ilvl) - 1), gain = val(same) + lines, move = moveCost(ilvl), hero = K.isHeroic(ilvl);
        n++;
        body.append(h('tr', null, h('td', { class: 'nw' }, h('b', { text: tr.slot.name }), g.name ? h('span', { class: 'sub', text: g.name }) : null),
          h('td', { class: 'nw', text: `${pc.ilvl}, ${levelText(pc.enh, pc.amp)}` }),
          h('td', { class: 'nw' }, h('b', { text: `${name} ${ilvl}` }), h('span', { class: 'sub', text: (hero ? 'Heroic' : 'Unique') + ', kept at ' + same.label })),
          h('td', { class: 'r' }, h('b', { text: fmtU(m, gain) }), lines > 0 ? h('span', { class: 'sub', text: `${fmtU(m, lines)} of it from your lines` }) : null),
          h('td', { class: 'r' }, fmtK(move), h('span', { class: 'sub', text: `${K.transferStones(ilvl)} ${hero ? 'Heroic stone' : 'stones'}` })),
          h('td', { class: 'r', text: gain > 0 ? fmtR(move / gain / 100) : '—' })));
      }
    }
    if (!n) body.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'Nothing charted sits below these.' })));
    $('dropNote').textContent = `Season 2 added two dropped sets. Afflicted Bakarma (item level 98, Unique: weapons and accessories) takes an ordinary Transfer. Ancient Spirit (item level 110, Heroic) takes a Superior Transfer for 1 Transfer Stone (Heroic), worth ${fmtK(st.prices.transferH)} to you: an Amplify level becomes an Enhance level (Amplify 2 lands as +17), and the piece can then go to +20 and Amplify again. Only the Breastplate and Pauldrons drop so far; the rest of the set comes with later Expeditions. The piece itself is not priced. A Heroic piece also holds a fifth line and a fifth Manastone slot, which are not counted here, and your lines are counted at the top of the new item level's range, which takes Soul Binding the piece back up.`;
  }

  /* ---------- Soul Fuse, Arcana, Wings, Titles: Combat Power only, nothing here has a Kinah price ---------- */
  const effCp = (list) => (list || []).reduce((a, e) => a + K.effectCp(e).cp, 0);
  function renderFuse(c) {
    const head = clear($('fuseTbl').tHead), body = clear($('fuseTbl').tBodies[0]);
    head.append(h('tr', null, h('th', { text: 'Piece' }), h('th', { class: 'r', text: 'Soul Binding' }), h('th', { class: 'r', text: 'Bound to 100%' }), h('th', { text: 'Fuse line' }), h('th', { class: 'r', text: 'A line on average' }), h('th', { class: 'r', text: 'Best line' })));
    let all = 0, n = 0, bound = 0, short = 0;
    for (const tr of c.tracks) {
      const g = st.gear[tr.piece.slot]; if (g.fused == null || tr.piece.ilvl < 54) continue;
      const row = h('tr', { class: g.fused ? '' : 'in' }, h('td', { class: 'nw' }, h('b', { text: tr.slot.name })), h('td', { class: 'r', text: g.rate != null ? trim(g.rate, 1) + '%' : '—' }));
      // Bind: every stat line the piece holds climbs to the top of its range
      const bg = K.bindGain(tr.slot.pool, tr.piece.ilvl, g.lines, g.rate);
      if (bg.cp > 0) { bound += bg.cp; short++; }
      row.append(h('td', { class: 'r' }, bg.cp > 0 ? h('b', { text: (bg.est ? 'about +' : '+') + fmtN(bg.cp) }) : h('span', { class: 'dim', text: g.rate != null && g.rate < 100 ? '+0' : '—' }),
        bg.lines.length ? h('span', { class: 'sub', text: bg.lines.map((l) => `${l.name.replace(/ \[.*/, '')} ${trim(l.value, 2)}${l.pct ? '%' : ''} to ${trim(l.top, 2)}${l.pct ? '%' : ''}`).join(', ') }) : null));
      if (g.fused) row.append(h('td', { class: 'dim', text: 'has it' }), h('td'), h('td'));
      else {
        const fz = fuseOdds(c, tr), avg = fz.avg, top = fz.top;
        all += avg; n++;
        row.append(h('td', null, h('b', { class: 'do-roll', text: g.rate >= 100 ? 'ready' : 'missing' }), g.rate < 100 ? h('span', { class: 'sub', text: 'needs 100%' }) : null),
          h('td', { class: 'r' }, h('b', { text: '+' + fmtN(avg) })), h('td', { class: 'r' }, '+' + fmtN(top.gain * K.CP_UNIT), h('span', { class: 'sub', text: top.label })));
      }
      body.append(row);
    }
    if (!body.firstChild) body.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'Look up a character to see each piece’s Soul Binding Rate and Fuse line.' })));
    const bindNote = short ? `Binding ${short} piece${short === 1 ? '' : 's'} to 100% adds +${fmtN(bound)}: a line comes in below the top of its range and each Bind raises it, so the gain is every stat line climbing to its top (+1 skill lines do not move). Ten Binds from 0% cost 2.13M Kinah and 408 Soul Codex on a Unique piece; the Sync tab prices what each piece still owes, as an estimate. Heroic tops are estimates. ` : '';
    $('fuseNote').textContent = bindNote + (n ? `${n} piece${n === 1 ? '' : 's'} without a Fuse line: +${fmtN(all)} on average if each takes what lands. One Fuse is 2 Philosopher’s Stones: Revelation and 1,000,000 Kinah, at 100% Soul Binding. The line is taken to roll from the slot’s Sync list, which is a guess, and it does not carry over on a transfer.` : '');
  }
  function renderArcana() {
    const head = clear($('arcTbl').tHead), body = clear($('arcTbl').tBodies[0]), byName = {};
    for (const k of st.skills || []) byName[k.name] = k;
    head.append(h('tr', null, h('th', { text: 'Card' }), h('th', { text: 'Level' }), h('th', { text: 'Pantheon' }), h('th', { class: 'r', text: 'To the cap' }), h('th', { text: 'Set' }), h('th', { text: 'Skill lines' })));
    for (const x of st.coll.arcana) {
      const key = x.stat ? x.stat.id.toLowerCase() : '', per = K.CPL[key] || 0, pts = x.stat ? x.stat.value + x.stat.extra : 0, left = x.cap - x.level;
      const lines = h('span', { class: 'chips' });
      for (const k of x.skills) { const sk = byName[k.name], cp = sk ? K.skillCp(sk.kind, sk.level) - K.skillCp(sk.kind, sk.level - k.level) : 0;
        lines.append(h('span', { class: 'chip' + (cp >= 500 ? ' sm-strong' : cp < 150 ? ' sm-weak' : ''), title: sk ? `${k.name} is level ${sk.level}` : 'This skill is not on the character', text: `${k.name} +${k.level} · ${cp ? '+' + fmtN(cp) : '0'}` })); }
      for (let i = x.skills.length; i < x.lineCap; i++) lines.append(h('span', { class: 'chip sm-weak', text: 'empty' }));
      body.append(h('tr', null, h('td', { class: 'nw' }, h('b', { text: x.name }), h('span', { class: 'sub', text: x.grade })), h('td', { text: `${x.level} of ${x.cap}` }),
        h('td', null, x.stat ? `${x.stat.name.replace(/ \[.*/, '')} ${trim(pts)}` : '—', h('span', { class: 'sub', text: '+' + fmtN(pts * per) })),
        h('td', { class: 'r' }, left > 0 ? h('b', { text: '+' + fmtN(left * per) }) : h('span', { class: 'dim', text: 'at cap' }), left > 0 ? h('span', { class: 'sub', text: `${left} level${left === 1 ? '' : 's'}` }) : null),
        h('td', null, x.set ? x.set.name : '—', x.set ? h('span', { class: 'sub', text: `${x.set.count} worn` }) : null), h('td', null, lines)));
    }
    if (!body.firstChild) body.append(h('tr', null, h('td', { colspan: 6, class: 'dim', text: 'Look up a character to read its Arcana.' })));
    $('arcNote').textContent = st.coll.arcana.length ? `A card level is one more Pantheon point. A skill line’s figure is what those levels add at the skill’s level today. Sets pay at 2 and 4 cards: Primal Vigor +60 then +150 PvE Attack (about +${fmtN(60 * K.CPL.pveAtk)} and +${fmtN(150 * K.CPL.pveAtk)}).` : '';
  }
  function renderWings() {
    const box = clear($('wingBox')), owned = st.coll.wings, worn = st.coll.wing;
    const rows = COLL.WINGS.map((w) => ({ name: w[0], own: effCp(w[1]), equip: w[2] ? effCp(w[2]) : null, w })).sort((x, y) => y.own - x.own);
    let have = 0, lack = 0;
    for (const r of rows) {
      const on = !!owned[r.name]; if (on) have += r.own; else lack += r.own;
      box.append(h('button', { class: 'bp tick' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', title: `Owned: ${r.w[1].join(', ')}` + (r.w[2] ? `. Worn: ${r.w[2].join(', ')}` : ''),
        onclick: () => { if (on) delete owned[r.name]; else owned[r.name] = 1; save(); render(); } }, h('b', { text: r.name.replace(/ Wings$/, '') + (r.name === worn ? ' · worn' : '') }), h('span', { text: '+' + fmtN(r.own) })));
    }
    const wornRow = rows.find((r) => r.name === worn), best = rows.filter((r) => r.equip != null).sort((x, y) => y.equip - x.equip)[0];
    $('wingNote').textContent = `Tick the pairs you own. Owned: +${fmtN(have)}. Still to collect: +${fmtN(lack)}. `
      + (best ? `Best pair to wear: ${best.name} (+${fmtN(best.equip)})` + (wornRow && wornRow.equip != null && best.name !== worn ? `, +${fmtN(best.equip - wornRow.equip)} over ${worn}.` : '.') : '');
  }
  /* Pets and the Pantheon: NC lists neither. Both are read off the character's stat totals (K.hiddenStats). */
  function renderPets() {
    const box = clear($('petBox')), hid = st.coll.hid;
    if (!hid) { $('petNote').textContent = 'Look up a character to count its level-3 pets.'; return; }
    let have = 0, left = 0, n = 0;
    for (const p of K.PETS) {
      const got = K.petCount(p, hid), per = K.petCp(p), miss = p.total - got; have += got * per; left += miss * per; n += got;
      box.append(h('div', { class: 'fact' }, h('span', { class: 'k', text: `${p.fam} · ${p.stat}` }), h('b', { text: `${got} of ${p.total}` }),
        h('span', { class: 's', text: `+${fmtN(per)} a pet` + (miss ? ` · +${fmtN(miss * per)} left` : ' · all at level 3') })));
    }
    $('petNote').textContent = `${n} of 200 pets at level 3: +${fmtN(have)}, with +${fmtN(left)} still to collect. A level-3 pet gives 1 ${K.PETS.map((p) => p.stat).join(', 1 ').replace(/, 1 (\w+)$/, ' or 1 $1')}, plus a little ${K.PETS.map((p) => p.flat.map((f) => f[2]).join(' and ')).join(', ')}. Counted from the points nothing else on the character explains; pets below level 3 are not counted.`;
  }
  function renderPantheon() {
    const box = clear($('panBox')), hid = st.coll.hid;
    if (!hid) { $('panNote').textContent = 'Look up a character to read its Pantheon points.'; return; }
    let all = 0;
    const rows = K.PANTHEON.map(([k, name]) => ({ name, pts: hid[k] || 0, per: K.CPL[k] || 0 })).sort((x, y) => y.per - x.per);
    for (const r of rows) { all += r.pts * r.per;
      box.append(h('div', { class: 'fact' }, h('span', { class: 'k', text: r.name }), h('b', { text: trim(r.pts, 1) }), h('span', { class: 's', text: `+${fmtN(r.pts * r.per)} · +${trim(r.per, 1)} a point` }))); }
    $('panNote').textContent = `Colossus, statues and artworks: +${fmtN(all)}. These are the Pantheon points left once gear, boards, Arcana and titles are taken out of your totals, sorted by what a point is worth.`;
  }
  const TITLE_KIND = { Attack: 'Offensive', Defense: 'Defensive', Etc: 'Other' };
  function renderTitles() {
    const box = clear($('titleBox')), lack = st.coll.lack, T = st.coll.titles, sum = clear($('titleSum'));
    if (T) for (const t of T.worn) sum.append(h('div', { class: 'fact' }, h('span', { class: 'k', text: `${TITLE_KIND[t.kind] || t.kind} · worn` }), h('b', { text: '+' + fmtN(effCp(t.equip)) }), h('span', { class: 'sub', text: t.name })));
    let missing = 0, missCp = 0; const top = [];
    for (const kind of ['Offensive', 'Defensive', 'Other']) {
      const list = COLL.TITLES.filter((t) => t[2] === kind).map((t) => ({ t, cp: K.effectCp(t[3]).cp })).sort((x, y) => y.cp - x.cp);
      const nc = T && T.worn.find((w) => TITLE_KIND[w.kind] === kind), off = list.filter((x) => lack[x.t[0]]);
      missing += off.length; for (const x of off) { missCp += x.cp; top.push(x); }
      const grid = h('div', { class: 'ticks' });
      for (const x of list) { const on = !lack[x.t[0]];
        grid.append(h('button', { class: 'bp tick' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', title: x.t[3], onclick: () => { if (on) lack[x.t[0]] = 1; else delete lack[x.t[0]]; save(); render(); } },
          h('b', { text: x.t[1] }), h('span', { text: '+' + fmtN(x.cp) }))); }
      const setAll = (v) => h('button', { class: 'btn sm', type: 'button', onclick: (e) => { e.preventDefault(); for (const x of list) { if (v) delete lack[x.t[0]]; else lack[x.t[0]] = 1; } save(); render(); } }, v ? 'All' : 'None');
      const det = h('details', { class: 'more', open: st.openTitles === kind ? '' : null }, h('summary', null, `${kind}: ${list.length - off.length} of ${list.length} ticked` + (nc ? ` · NC says ${nc.owned} owned` : '') + (off.length ? ` · +${fmtN(off.reduce((a, x) => a + x.cp, 0))} missing` : '')), h('p', { class: 'ticks-ctl' }, setAll(true), setAll(false)), grid);
      det.addEventListener('toggle', () => { if (det.open) st.openTitles = kind; else if (st.openTitles === kind) st.openTitles = ''; });
      box.append(det);
    }
    top.sort((x, y) => y.cp - x.cp);
    $('titleNote').textContent = `Every title starts ticked as owned: untick the ones you have not earned. ${missing ? `${missing} unticked, worth +${fmtN(missCp)} for owning them` + (top.length ? `; the biggest: ${top.slice(0, 5).map((x) => `${x.t[1]} +${fmtN(x.cp)}`).join(', ')}.` : '.') : 'Nothing unticked yet.'} The list is an Elyos character’s; stats with no weight (regen, potions, PvP) count 0.`;
  }

  /* ---------- Manastones ---------- */
  const STONE_UNIT = { 'damage boost': 1, 'weapon damage boost': 1, 'critical damage boost': 1, 'front attack damage boost': 1, 'back attack damage boost': 1 };
  const STONE_LABEL = { atk: 'Attack', critHit: 'Critical Hit', acc: 'Accuracy', eva: 'Evasion', db: 'Damage Boost', wdb: 'Weapon Damage Boost', critDmg: 'Critical Damage Boost', posDb: 'Front or Back Damage Boost' };
  /* every line one slot can roll on a stone grade: [{ text, cp, p }], the leftovers lumped as one */
  function stoneOuts(kind, val) {
    const S = K.STONES[kind], out = []; let left = 1;
    for (const L of K.STONE_LINES) { if (L.dmg && !S.dmg) continue; L[S.v].forEach((v, i) => { const p = L.p * S.tiers[i]; left -= p; out.push({ text: `${STONE_LABEL[L.k]} +${L.dmg ? trim(v) + '%' : v}`, cp: Math.round(val(L.k, v)), p }); }); }
    out.push({ text: 'anything', cp: Math.round(val('other', 1)), p: left, any: true });
    return out;
  }
  /* the likeliest set of `slots` lines worth at least `bar`: what a roll to keep usually looks like */
  function stoneExample(kind, slots, bar, val) {
    const outs = stoneOuts(kind, val); let best = null;
    (function walk(i, left, sum, p, pick) {
      if (!left) { if (sum >= bar && (!best || p > best.p)) best = { p, pick: pick.slice() }; return; }
      for (let j = i; j < outs.length; j++) { let run = 0; for (let k = pick.length - 1; k >= 0 && pick[k] === outs[j]; k--) run++; pick.push(outs[j]); walk(j, left - 1, sum + outs[j].cp, p * outs[j].p * (slots - left + 1) / (run + 1), pick); pick.pop(); }
    })(0, slots, 0, 1, []);
    return best ? best.pick.sort((x, y) => y.cp - x.cp) : null;
  }
  function renderStones(c) {
    const dmgView = st.metric === 'dmg', rows = Object.values(c.stoneView).sort((x, y) => (y.best ? y.best.net : -1) - (x.best ? x.best.net : -1));
    const fv = (x) => (dmgView ? trim(x / DMG_PT, 2) + '%' : fmtN(x)), unit = dmgView ? DMG_PT : 1, per = dmgView ? ' per 1%' : ' per CP', what = dmgView ? 'damage' : 'CP';
    const val = dmgView ? (rows[0] && rows[0].val) : K.stoneVal;
    // one colour scale for the whole tab: a line is judged against the best ordinary line a Superior stone rolls
    const ref = val ? Math.max(...K.STONE_LINES.filter((L) => !L.dmg).map((L) => val(L.k, L.v[2]))) : 1;
    const cls = (cp) => (cp >= 0.45 * ref ? 'sv-want' : cp >= 0.18 * ref ? 'sv-ok' : 'sv-dead');
    // what each line gives
    const lh = clear($('stLines').tHead), lb = clear($('stLines').tBodies[0]);
    if (val) {
      const T = K.STONES.superior.tiers, pc = (x) => trim(x * 100, 2) + '%', oneIn = (p) => `1 slot in ${fmtN(1 / p)}`;
      lh.append(h('tr', null, h('th', { rowspan: 2, text: 'Line' }), h('th', { colspan: 3, class: 'c', text: 'Intermediate' }), h('th', { colspan: 3, class: 'c', text: 'Superior' })),
        h('tr', null, ...[0, 1].flatMap(() => ['Basic', 'High', 'Top'].map((t, i) => h('th', { class: 'c', text: `${t} ${pc(T[i])}` })))));
      const cell = (L, v) => { const cp = val(L.k, v); return h('td', { class: 'c' }, h('span', { class: 'sv ' + cls(cp) }, h('b', { text: '+' + fv(cp) }), h('i', { text: L.dmg ? `+${trim(v)}%` : `+${v}` }))); };
      let seenPos = 0;
      for (const L of K.STONE_LINES) {
        if (L.k === 'posDb' && seenPos++) continue;
        lb.append(h('tr', null, h('td', null, h('b', { text: STONE_LABEL[L.k] }), h('span', { class: 'sub', text: oneIn(L.k === 'posDb' ? 2 * L.p : L.p) })),
          ...(L.vi ? L.vi.map((v) => cell(L, v)) : [h('td', { colspan: 3, class: 'c dim', text: 'cannot roll' })]), ...L.v.map((v) => cell(L, v))));
      }
      const o = val('other', 1), dead = () => h('td', { colspan: 3, class: 'c' }, h('span', { class: 'sv sv-dead' }, h('b', { text: '+' + fv(o) }), h('i', { text: 'any value' })));
      lb.append(h('tr', null, h('td', null, h('b', { text: 'HP, MP, Defense, Block, resists' }), h('span', { class: 'sub', text: 'about 6 slots in 10' })), dead(), dead()));
      $('stLegend').textContent = `Big number: ${what} the line adds. Small: what the stone shows.`;
    } else { lb.append(h('tr', null, h('td', { class: 'dim', text: 'Look up a character to see what each line adds.' }))); $('stLegend').textContent = ''; }
    // your pieces
    const cards = clear($('stCards')), need = {}; let cost = 0, gain = 0, n = 0;
    for (const a of rows) {
      const b = a.best, g = st.gear[a.sl.key], held = h('div', { class: 'chips' });
      for (const x of g.stones) { const cp = K.stoneSetCp([x], a.val || undefined), u = STONE_UNIT[x.name.toLowerCase()]; held.append(h('span', { class: 'chip ' + cls(cp) }, `${x.name} +${trim(u ? x.value / 100 : x.value)}${u ? '%' : ''} `, h('b', { text: '+' + fv(cp) }))); }
      for (let i = g.stones.length; i < a.slots; i++) held.append(h('span', { class: 'chip sv-dead', text: 'empty' }));
      const tops = ['intermediate', 'superior'].map((k) => { const r = a.kinds[k].rules; return r.length ? r[r.length - 1] : null; });
      const max = Math.max(a.held, ...tops.map((t) => (t ? t.value : 0)), b ? b.rule.value : 0) || 1, pos = (x) => Math.max(0, Math.min(100, x / max * 100)) + '%';
      const bar = h('div', { class: 'st-bar', title: tops.map((t, i) => `${i ? 'Superior' : 'Intermediate'} tops out near +${t ? fv(t.value) : fv(a.held)}${t ? ` (${fmtN(t.tries)} stones, ${fmtK(t.kinah)})` : ''}`).join('; ') }, h('span', { class: 'now', style: `width:${pos(a.held)}` }));
      if (b) bar.append(h('span', { class: 'aim', style: `left:${pos(b.rule.bar)}` }));
      const card = h('div', { class: 'st-card' + (b ? ' roll' : '') }, h('div', { class: 'st-top' }, h('b', { text: a.sl.name }), h('span', { class: b ? 'do-roll' : 'do-keep', text: b ? 'Roll' : 'Keep' })), held, bar,
        h('div', { class: 'st-ends' }, h('span', { text: `Now +${fv(a.held)}` }), h('b', { text: b ? `Keep at +${fv(b.rule.bar)} or more` : 'Nothing pays at your price' })));
      if (b) { cost += b.rule.kinah; gain += b.rule.gain; n++; const nk = stoneName(a.type, b.kind); need[nk] = (need[nk] || 0) + Math.max(1, b.rule.tries);
        const ex = stoneExample(b.kind, a.slots, b.rule.bar, a.val || K.stoneVal), eg = h('div', { class: 'chips' }, h('span', { class: 'dim', text: 'Looks like' }));
        for (const x of ex || []) eg.append(h('span', { class: 'chip ' + (x.any ? 'sv-dead' : cls(x.cp)), text: x.text }));
        card.append(eg, h('div', { class: 'st-buy' }, h('span', null, h('b', { text: `about ${fmtN(Math.max(1, b.rule.tries))}` }), ` ${stoneName(a.type, b.kind)}${b.rule.tries >= 1.5 ? 's' : ''}`), h('span', { text: fmtK(b.rule.kinah) }), h('b', { class: 'gain', text: '+' + fv(b.rule.gain) })));
      }
      cards.append(card);
    }
    if (!rows.length) cards.append(h('p', { class: 'dim', text: 'Look up a character to read its stones.' }));
    const tiles = clear($('stTiles')), tile = (k, v, s) => tiles.append(h('div', { class: 'tile' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: v }), h('p', { class: 's', text: s })));
    if (n) { tile(`Roll ${n} of ${rows.length} pieces`, '+' + fv(gain), dmgView ? 'damage, on average' : 'Combat Power, on average'); tile('Kinah', fmtK(cost), fmtK(cost / gain * unit) + per);
      tile('Stones to buy', fmtN(Object.values(need).reduce((x, y) => x + y, 0)), Object.keys(need).map((k) => `${fmtN(need[k])} ${k.replace('stone', 'stones')}`).join(', ')); }
    else if (rows.length) tile('Stones', 'Keep all', 'No roll pays at your price');
    const pb = clear($('stPrices'));
    for (const t in K.STONE_PRICE) for (const k in K.STONE_PRICE[t]) { const key = stoneKey(t, k);
      pb.append(h('label', { class: 'mat' }, h('span', { text: K.STONE_PRICE[t][k][0] }), h('input', { type: 'text', inputmode: 'numeric', placeholder: fmtN(marketStone(t, k)), value: st.stonePrice[key] != null ? fmtN(st.stonePrice[key]) : null,
        onchange: (e) => { if (e.target.value === '') delete st.stonePrice[key]; else st.stonePrice[key] = Math.max(0, num(e.target.value)); save(); render(); } })));
    }
    const sv = serverInfo(st.server);
    $('stNote').textContent = `One stone rerolls every slot on the piece, so judge the whole set: add up the lines and keep the roll once it reaches the mark on the bar. ${dmgView ? 'On damage only Attack, Critical Hit and the Damage Boost lines count. ' : ''}Prices: ${sv && sv.stones ? sv.name + '’s lowest listings' : 'Nezekan, 15 Dec 2026'}. Your price: ${fmtR(c.lam)} Kinah per ${dmgView ? '1% damage' : 'Combat Power'}. Hover a bar for where each stone tops out. Intermediate values are read from worn stones; its tier odds are assumed.`;
  }

  /* ---------- Runes, Amulet, Belt: Combat Power at each Enhance level, counted from today ---------- */
  function renderExtra() {
    const head = clear($('xTbl').tHead), body = clear($('xTbl').tBodies[0]);
    const tr = h('tr', null, h('th', { text: 'Piece' }), h('th', { text: 'Now' }));
    for (let n = 1; n <= 10; n++) tr.append(h('th', { class: 'r', text: '+' + n }));
    head.append(tr);
    let est = false, all = 0;
    for (const x of st.extra) {
      const t = K.extraTrack(x); if (!t) continue;
      est = est || t.est; all += t.left;
      const row = h('tr', null, h('td', { class: 'nw' }, h('b', { text: { rune: 'Rune', amulet: 'Amulet', belt: 'Belt' }[t.kind] }), h('span', { class: 'sub', text: t.name })), h('td', { text: '+' + t.level }));
      for (let n = 1; n <= 10; n++) {
        const sp = t.steps.find((y) => y.to === n);
        if (!sp) { row.append(h('td', { class: 'r dim', text: n > t.cap ? '' : '·' })); continue; }
        row.append(h('td', { class: 'r' + (sp.p < 0.3 ? ' risk' : ''), title: sp.add.map((a) => `${a.name} +${trim(a.v)}${a.pct ? '%' : ''}`).join(', ') + (t.breaks ? `. Reaching +${n} from today with no fail: ${sp.chain >= 0.001 ? trim(sp.chain * 100, 1) + '%' : '1 in ' + fmtN(1 / sp.chain)}` : '') },
          h('b', { text: '+' + fmtN(sp.cum) }), h('span', { class: 'sub', text: fmtPct(sp.p) })));
      }
      body.append(row);
    }
    if (!body.firstChild) body.append(h('tr', null, h('td', { colspan: 12, class: 'dim', text: 'Look up a character to read its Runes, Amulet and Belt.' })));
    $('xNote').textContent = body.firstChild && st.extra.length ? `Combat Power from today, and the chance of that one step. ${fmtN(all)} in all at +10. A failed Rune step destroys the Rune; Belt and Amulet steps never fail. Scrolls are not traded, so no Kinah.`
      + (est ? ' An item this page has no table for runs a straight line to its top level.' : '') : '';
  }

  /* ---------- gold pieces and Transfer ---------- */
  /* what a rule settles on: the weakest line worth stopping at, as a chip */
  function settleOn(rule) {
    if (!rule.need) return h('span', { class: 'dim', text: 'any lines' });
    const ls = ruleLines(rule);
    return [rule.need > 1 ? ['', '', 'two', 'three', 'four'][rule.need] + ' lines at ' : null, chips(ls.slice(0, 1), 1), ls.length > 1 ? h('span', { class: 'dim', text: ' or better' }) : null];
  }
  function goldRows(o, plan, row) {
    const pc = plan.track.piece, end = o.end && o.end.road ? o.end : null, on = end && !end.road.keep ? 'the crafted piece' : 'the worn piece';
    row(`Buy ${trim(o.pieces, 1)} item level 36 piece${o.pieces > 1.05 ? 's' : ''}`, o.rule.need ? `${trim(o.rule.p * 100, o.rule.p < 0.01 ? 2 : 1)}% pass, 9 in 10 by ${fmtN(K.triesBy(o.rule.p, 0.9))}` : 'the first one', '', fmtK(o.buy));
    row('Enhance it to +15', `${fmtK(o.same)} on item level ${end ? end.ilvl : pc.ilvl}`, '', fmtK(o.hone));
    const craftRow = () => { if (end) row(`${end.road.keep ? 'Transfer craft the worn piece to' : 'Craft'} ${K.RUNGS[end.rung]}`, `item level ${end.ilvl}`, '', fmtK(end.road.cost)); };
    if (!end || !end.road.keep) craftRow(); // a kept road: the bought piece lands on the worn piece first, then the craft carries it up
    row('Transfer onto ' + (end && end.rung >= 6 && end.road.via != null ? 'the Wise piece it is crafted from' : on), `${o.stones} Transfer Stone${o.stones > 1 ? 's' : ''}`, '', fmtK(o.stoneCost));
    if (end && end.road.keep) craftRow();
    if (o.bind > 0) row('Bind its lines to 100%', 'more than the worn piece still owes', '', fmtK(o.bind));
    if (o.level > 15) row(`${o.label} on ${end ? 'the crafted piece' : on}`, 'after the Transfer', '', fmtK(o.amp));
    for (const s of o.after || []) row(`Sync a leftover line to ${ruleLines(s.rule).length ? topText(ruleLines(s.rule)[0]) : 'anything'} or better`, `${trim(s.rule.syncs, 1)} Syncs`, '', fmtK(s.rule.kinah));
    if (o.fifth && o.fifth.kinah > 0) row(`Sync its fifth line to ${ruleLines(o.fifth).length ? topText(ruleLines(o.fifth)[0]) : 'anything'} or better`, `${trim(o.fifth.syncs, 1)} Syncs`, '', fmtK(o.fifth.kinah));
    row('Lines', `held +${fmtN(plan.held * K.CP_UNIT)}, new +${fmtN(plan.held * K.CP_UNIT + o.lineCp)}`, fmtU('cp', o.lineCp / K.CP_UNIT), '');
    row('Levels' + (end ? ' and item level' : ''), `${levelText(pc.enh, pc.amp)} → ${end ? end.ilvl + ', ' : ''}${o.label}`, fmtU('cp', o.levelCp / K.CP_UNIT), '');
  }
  let goldOpen = '';
  function renderGold(c) {
    const head = clear($('goldTbl').tHead), body = clear($('goldTbl').tBodies[0]), lam = st.metric === 'cp' ? c.lam : st.lam.cp, net = (o) => o.cp / 100 * lam - o.cost;
    head.append(h('tr', null, h('th', { text: 'Piece' }), h('th', { text: 'Do' }), h('th', { text: 'Settle on' }), h('th', { class: 'r', text: 'Pieces' }), h('th', { class: 'r', text: 'Take to' }),
      h('th', { class: 'r', text: 'Kinah' }), h('th', { class: 'r', text: 'Combat Power' }), h('th', { class: 'r', text: 'Worn piece instead' })));
    const rows = [];
    for (const key in c.gold) rows.push(goldPick(c, key));
    rows.sort((x, y) => y.buy - x.buy || y.net - x.net);
    let n = 0, cost = 0, cp = 0;
    for (const r of rows) {
      const tr = r.gp.track, pc = tr.piece, o = r.o, open = goldOpen === r.key;
      const name = h('td', { class: 'nw' }, h('b', { text: tr.slot.name }), h('span', { class: 'sub', text: `${pc.ilvl}, ${levelText(pc.enh, pc.amp)} · lines +${fmtN(r.gp.held * K.CP_UNIT)}` }));
      const worn = h('td', { class: 'r' }, r.w ? [`+${fmtN(r.w.cp)} for ${fmtK(r.w.cost)}`, h('span', { class: 'sub', text: fmtK(r.w.cost / r.w.cp) + ' per CP' })] : h('span', { class: 'dim', text: 'nothing pays' }));
      if (!o || o.cost / o.cp * 100 > 4 * lam) { body.append(h('tr', null, name, h('td', null, h('b', { class: 'do-keep', text: 'Skip' })), h('td', { colspan: 5, class: 'dim', text: o ? `Worn lines are too good: pays only past ${fmtK(o.cost / o.cp)} per CP.` : 'No gold piece beats what is worn.' }), worn)); continue; }
      if (r.buy) { n++; cost += o.cost; cp += o.cp; }
      const toggle = () => { goldOpen = open ? '' : r.key; render(); };
      body.append(h('tr', { class: r.buy ? 'in' : null, tabindex: 0, 'aria-expanded': open ? 'true' : 'false', onclick: toggle, onkeydown: (e) => { if (e.key === 'Enter') toggle(); } },
        name, h('td', { class: 'nw' }, h('b', { class: r.buy ? 'do-roll' : 'do-keep', text: r.buy ? 'Buy' : 'Skip' }), r.buy ? null : h('span', { class: 'sub', text: net(o) > 0 ? 'worn piece first' : `buy past ${fmtK(o.cost / o.cp * 100)}` })), h('td', null, settleOn(o.rule)),
        h('td', { class: 'r' }, h('b', { text: 'about ' + fmtN(Math.max(1, o.pieces)) }), o.rule.need ? h('span', { class: 'sub', text: `9 in 10 by ${fmtN(K.triesBy(o.rule.p, 0.9))}` }) : null),
        h('td', { class: 'r' }, h('b', { text: goldTo(o) }), h('span', { class: 'sub', text: `Enhance ${fmtK(o.hone)}, not ${fmtK(o.same)}` })),
        h('td', { class: 'r' }, fmtK(o.cost), h('span', { class: 'sub', text: fmtK(o.cost / o.cp) + ' per CP' })), h('td', { class: 'r' }, h('b', { text: '+' + fmtN(o.cp) }), h('span', { class: 'sub', text: `lines ${fmtU('cp', o.lineCp / K.CP_UNIT)}, levels ${fmtU('cp', o.levelCp / K.CP_UNIT)}` })),
        worn));
      if (open) { const tb = h('tbody'); goldRows(o, r.gp, (a, b2, cc, d) => tb.append(h('tr', null, h('td', { text: a }), h('td', { class: 'r dim', text: b2 }), h('td', { class: 'r', text: cc }), h('td', { class: 'r', text: d }))));
        body.append(h('tr', { class: 'gold-more' }, h('td', { colspan: 8 }, h('div', { class: 'step-more' }, h('table', null, tb))))); }
    }
    if (n > 1) body.append(h('tr', { class: 'best' }, h('td', { text: `Buy for ${n} slots` }), h('td'), h('td'), h('td'), h('td'), h('td', { class: 'r' }, fmtK(cost), h('span', { class: 'sub', text: fmtK(cost / cp) + ' per CP' })), h('td', { class: 'r' }, h('b', { text: '+' + fmtN(cp) })), h('td')));
    if (!rows.length) body.append(h('tr', null, h('td', { colspan: 8, class: 'dim', text: 'Look up a character to read its lines: a gold piece replaces them, so the page has to know what is held.' })));
    $('goldNote').textContent = `Buy when the row says so at your price (${fmtK(lam / 100)} Kinah per Combat Power): the gold piece then leaves more behind than the best Enhance and Sync on the worn piece. Keep buying until a piece passes “Settle on”, Enhance that one to +15, Transfer it, then Amplify on the worn piece. Its lines and levels replace the worn piece’s; Manastones stay. A Transfer Stone counts ${fmtK(st.prices.transfer)}. Assumed: a line reads at the worn piece’s item level after the Transfer, and lines count at the top of their range. The target at the top also weighs landing it on a crafted piece and Syncing its leftover lines. Pick a row for the bill.`;
  }

  /* ---------- crafting ---------- */
  /* Heroic recipe amounts: listed for some slots (K.HERO_REAL), guesses for the rest; three small fields a rung. */
  function heroBox(pool, cr) {
    if (!cr.rungs.some((x) => x.rung >= 6)) return null;
    const names = ['Wrathful Curse', 'Fearsome Mind', 'Robust Balaur part'], wrap = h('div', { class: 'ctrl-row' });
    for (const r of [6, 7]) {
      const d = K.HERO_CRAFT[pool][r - 6], q = (st.heroQty[pool] || {})[r] || [];
      wrap.append(h('span', { class: 'dim', text: r === 6 ? 'Noble (118):' : 'Splendent Noble (126):' }));
      names.forEach((nm, i) => wrap.append(h('label', { class: 'ctrl' }, nm, h('input', { type: 'text', inputmode: 'numeric', size: 3, placeholder: String(d[i]), value: q[i] != null ? String(q[i]) : null,
        onchange: (e) => { const all = (st.heroQty[pool] = st.heroQty[pool] || {}), row = (all[r] = all[r] || [null, null, null]); row[i] = e.target.value === '' ? null : Math.max(0, num(e.target.value)); save(); render(); } }))));
    }
    const real = !!K.HERO_REAL[pool];
    return h('details', { class: 'more' }, h('summary', { text: real ? 'Heroic recipe amounts' : 'Heroic recipe amounts (guesses: type the real ones)' }), wrap,
      h('p', { class: 'note', text: real ? 'These are the amounts MetaBot lists for this slot. Type over one if your craft window differs.' : 'No source lists this slot’s Heroic recipe yet, so the amounts are scaled from its Wise recipe the way the listed slots scale. Type what the craft window shows; a blank keeps the guess.' }));
  }
  function renderCraft(c) {
    const M = c.M, m = st.metric, box = clear($('craftCards'));
    const ws = clear($('f-wtype')); for (const k in K.WEAPONS) ws.append(h('option', { value: k }, K.WEAPONS[k][0])); ws.value = st.wtype;
    for (const tr of c.tracks) {
      const key = tr.piece.slot, cr = c.craft[key]; if (!cr) continue;
      const g = st.gear[key], b = cr.best, dl = h('dl'), row = (k, v) => dl.append(h('dt', { text: k }), h('dd', { text: v }));
      const flag = h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: cr.crafted, onchange: (e) => { st.gear[key].crafted = e.target.checked; save(); render(); } }), ' worn piece is crafted');
      let to, verdict = null, more = null;
      if (!b) to = h('p', { class: 'to hold', text: cr.opts.length ? 'No rung adds anything' : 'Already the top rung' });
      else {
        const units = b.gain * 100, rate = b.cost / units;
        to = h('p', { class: 'to' }, h('b', { text: String(b.ilvl) }), ' ', h('span', { class: 'rung', text: K.RUNGS[b.rung] + ', to ' + b.row.label }));
        row('Materials', fmtK(b.mats) + (b.road.guess ? ' (estimate)' : '')); row(b.stones ? `Transfer (${b.stones} stone${b.stones > 1 ? 's' : ''})` : 'Levels and lines', b.stones ? fmtK(b.move) : 'carried by the Transfer craft'); if (b.scale > 0) row(`Held lines at item level ${b.ilvl}`, fmtU(m, b.scale)); if (b.hone > 0) row('Enhance and Amplify', fmtK(b.hone));
        if (b.extra > 0 && b.line) row(`Sync ${b.extra > 1 ? b.extra + ' extra lines' : 'the extra line'}`, `${fmtK(b.lineCost)} (${fmtU(m, b.lineGain)})`);
        row('Whole road', fmtK(b.cost)); row('Adds', fmtU(m, b.gain)); row(M.short, fmtR(rate));
        verdict = h('p', { class: 'verdict' + (rate <= c.lam ? ' yes' : '') , text: rate <= c.lam ? 'Worth it at your price' : `Craft once your other steps cost more than ${fmtR(rate)} ${M.per}` });
        const tb = h('tbody');
        for (const bo of cr.same) {
          tb.append(h('tr', { class: bo === b ? 'best' : null }, h('td', { text: `${bo.ilvl} to ${bo.row.label}` }), h('td', { class: 'r', text: fmtK(bo.mats) }), h('td', { class: 'r', text: fmtK(bo.cost) }), h('td', { class: 'r', text: fmtU(m, bo.gain) }), h('td', { class: 'r', text: bo.gain > 0 ? fmtR(bo.cost / bo.gain / 100) : '—' })));
        }
        const bill = h('ul', { class: 'bill' });
        for (const s of b.road.steps) bill.append(h('li', null, h('b', { text: `${s.ilvl} ${s.name}: ${fmtK(s.cost)}` }), s.expected < s.cost ? ' (free one time in four) ' : ' ', s.rung >= 6 ? 'the ' + (s.rung === 6 ? 'Wise' : 'Noble') + ' piece, ' : s.one ? 'the worn piece, ' : '', s.bill.map((x) => `${x.qty} ${x.name}${x.guess ? ' (guess)' : ''}`).join(', ')));
        more = h('details', { class: 'more' }, h('summary', { text: 'Every rung, and the bill' }),
          h('div', { class: 'tbl-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', { text: 'Rung' }), h('th', { class: 'r', text: 'Materials' }), h('th', { class: 'r', text: 'Whole road' }), h('th', { class: 'r', text: M.gainHead }), h('th', { class: 'r', text: M.short }))), tb)), bill);
      }
      box.append(h('article', { class: 'card craft' + (b && b.cost / b.gain / 100 <= c.lam ? ' go' : '') },
        h('div', { class: 'card-top' }, h('h3', { text: tr.slot.name }), h('span', { class: 'nm', text: `now ${tr.piece.ilvl}, ${levelText(tr.piece.enh, tr.piece.amp)}` })),
        to, b ? dl : null, verdict, flag, more, heroBox(tr.slot.pool, cr)));
    }
    const mb = clear($('matGrid'));
    for (const k in K.MATS) {
      if (k.slice(0, 5) === 'base_' && K.WEAPONS[k.slice(5)] && k.slice(5) !== st.wtype) continue;
      mb.append(h('label', { class: 'mat' }, h('span', { text: K.MATS[k][0] }), h('input', { type: 'text', inputmode: 'numeric', placeholder: fmtN(serverMats()[k] > 0 ? serverMats()[k] : K.MATS[k][1]), value: st.mats[k] != null ? fmtN(st.mats[k]) : null,
        onchange: (e) => { if (e.target.value === '') delete st.mats[k]; else st.mats[k] = Math.max(0, num(e.target.value)); save(); render(); } })));
    }
    $('craftNote').textContent = `Each card shows the rung with the lowest cost for what it adds. A crafted worn piece continues by Transfer craft: one craft, Artisan’s piece included, takes a Splendent piece straight to the Splendent rung of a higher tier (86 to 102 for the Wise recipe alone), its Enhance and Amplify levels and its lines ride up, and there is no Transfer Stone and nothing to Sync. A dropped piece is Transferred onto the new one instead, so its levels and lines come along for ${K.transferStones(102)} Transfer Stones (${fmtK(moveCost(102))} at your worth for a stone) and nothing is Enhanced again; the crafted piece's fifth line arrives at random and gets a Sync plan. A base rung is crafted from an Artisan’s piece, so nothing below it is billed; great success (25%) is taken to hand over the Splendent rung for nothing, and a craft is taken never to fail. Season 2: the two Heroic rungs, Noble (118) and Splendent Noble (126), are Transfer crafts made from the Wise piece, so the road to them is the Wise rung, a Transfer onto it, and then the craft carries levels and lines up (Amplify 5 lands as +20). Their recipes are MetaBot’s for weapons, breastplate and pauldrons and guesses you can type over for the other slots, and a Heroic piece’s chances past +15 are the Asian release’s.`;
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
        const grade = g.gradeName || g.grade; // the list's `grade` calls Heroic gear Epic; the piece's own gradeName is right
        const ok = K.ILVLS.indexOf(g.ilvl) >= 0 && g.capEnh === K.enhMax(g.ilvl) && (grade === 'Unique' || grade === 'Heroic') && (grade === 'Heroic') === K.isHeroic(g.ilvl);
        const stn = { stones: cleanStones(g.stones), stoneSlots: g.stoneSlots || 0 };
        if (!ok) { st.gear[sl.key] = { ilvl: 86, enh: 0, amp: 0, cap: 5, name: g.name, stones: stn.stones, stoneSlots: stn.stoneSlots, lines: null, real: g.ilvl > 0 ? { ilvl: g.ilvl, enh: Math.min(20, g.enh || 0), amp: g.amp || 0 } : null, off: `${g.gradeName || g.grade}, item level ${g.ilvl}: not charted. The costs here are read for Unique and Heroic gear at item level 62 and up.` }; skipped.push(g.name); continue; }
        const pc = K.piece(sl.key, { ilvl: g.ilvl, enh: g.enh, amp: g.amp, cap: g.capAmp });
        st.gear[sl.key] = { ilvl: pc.ilvl, enh: pc.enh, amp: pc.amp, cap: pc.cap, name: g.name, off: '', crafted: null, rate: g.rate, fused: (g.lines || []).some((l) => l.added), stones: stn.stones, stoneSlots: stn.stoneSlots, skills: cleanSkills(g.skills),
          lines: cleanLines((g.lines || []).map((l) => ({ name: l.name, value: parseFloat(l.value), pct: /%/.test(String(l.value)), fuse: !!l.added }))) };
      }
      st.extra = cleanExtra(d.gear.filter((g) => K.XPOS[g.pos]).sort((x, y) => y.pos - x.pos).map((g) => ({ pos: g.pos, id: g.id, name: g.name, level: g.enh, cap: g.capEnh, main: g.main, top: g.top || g.main })));
      { // keep the ticks when the same character is read again
        const same = st.cur === st.server + ':' + name.toLowerCase(), old = st.coll;
        st.coll = cleanColl({ arcana: d.arcana, titles: d.titles, wing: d.wing, wings: same ? old.wings : {}, lack: same ? old.lack : {}, hid: K.hiddenStats(d) });
        if (st.coll.wing) st.coll.wings[st.coll.wing] = 1;
      }
      st.name = name; st.cls = d.character.className || ''; st.sheet = sheetFor(st.cls); st.critBuff = critBuffOf(st.sheet);
      { // `x`: the levels gear and Arcana lines add to the skill, for the boards' "maxed skill points" (growSearch)
        const ex = window.A2DV ? window.A2DV.extraLevels(d.gear, d.arcana) : {};
        st.skills = Array.isArray(d.skills) ? d.skills.map((k) => Object.assign({}, k, { x: ex[k.name] || 0 })) : null;
      }
      st.boards = Array.isArray(d.boards) && d.boards.some((b) => b.nodes) ? d.boards : null;
      if (d.character.cp > 0) { st.cp = Math.round(d.character.cp); st.target = 0; }
      const wt = { Cleric: 'mace', Ranger: 'bow', Gladiator: 'greatsword', Templar: 'longsword', Assassin: 'dagger', Sorcerer: 'spellbook', Spiritmaster: 'orb', Chanter: 'staff' }[d.character.className];
      if (wt) st.wtype = wt;
      st.tab = '';
      st.who = `${d.character.name}, ${d.character.className}, ${fmtN(d.character.cp)} Combat Power on ${d.character.serverName}.`;
      note.textContent = 'Read ' + st.who + (skipped.length ? ` Not charted: ${skipped.join(', ')}.` : '') + ' Saved in this browser.';
      saveChar(); save(); fillRail(); render();
    } catch (e) {
      note.textContent = (e && e.message ? e.message : 'The lookup failed.') + ' You can set each piece by hand below.';
    }
    looking = false; $('lookupBtn').disabled = false;
  }

  /* ---------- wiring ---------- */
  let C = null, sumsKey = ''; // the sums behind the last render, and the inputs they were worked out from
  /* The sums take far longer than the drawing, and a new target, an opened row or another tab changes none of them:
     they are worked out again only when something they read has changed. These fields are only read when drawing. */
  const VIEW_ONLY = { target: 1, open: 1, syncSel: 1, tab: 1, pool: 1, tier: 1, saves: 1, cur: 1, name: 1, who: 1, openTitles: 1 };
  let marketRev = 0;
  function sums() {
    const key = marketRev + '|' + JSON.stringify(st, function (k, v) { return this === st && VIEW_ONLY[k] ? undefined : v; }) + '|' + JSON.stringify(sheetValues(st.sheet));
    if (!C || key !== sumsKey) { C = ctx(); sumsKey = key; }
    return C;
  }
  /* each section's drawing, by the tab that shows it: a hidden tab is drawn when it is opened, not on every change */
  const DRAW = { target: [renderTarget], grow: [renderGrow], hone: [renderPlan, renderPiece, renderLadder], sync: [renderSyncPieces, renderSync], gold: [renderGold], craft: [renderUp, renderDrops, renderCraft],
    stones: [renderStones], other: [renderExtra, renderFuse, renderArcana, renderWings, renderTitles, renderPets, renderPantheon], about: [] };
  const stale = {};
  function draw(t) { if (!stale[t] || !C) return; stale[t] = false; for (const fn of DRAW[t]) fn(C); }
  function render() {
    clearTimeout(lateT); lateT = 0;
    syncRail();
    sums();
    for (const t in DRAW) stale[t] = true;
    draw('target'); // the masthead's figure is the target's
    if (tabNow) draw(tabNow);
  }
  /* typing: the figure is kept at once and the page follows when the keys rest, so a long sum never eats a keystroke */
  let lateT = 0;
  function renderSoon() { clearTimeout(lateT); lateT = setTimeout(render, 140); }
  /* ---------- tabs: one feature on screen at a time. Every section keeps its id, so old #links still land. ---------- */
  const TABS = { target: ['target'], hone: ['plan', 'piece', 'ladder'], sync: ['syncs'], stones: ['stones'], gold: ['gold'], craft: ['upgrade', 'craft'],
    grow: ['grow'], other: ['extra', 'fuse', 'arcana', 'wings', 'titles', 'pets', 'pantheon'], about: ['how', 'sources'] };
  const TAB_KEY = 'aion2-kpd-tab';
  let tabNow = '';
  const tabOf = (id) => { const el = id && $(id), sec = el && el.closest('main section'); return sec ? Object.keys(TABS).find((t) => TABS[t].indexOf(sec.id) >= 0) || '' : ''; };
  function showTab(t) {
    if (!TABS[t]) t = 'target';
    tabNow = t;
    draw(t);
    document.querySelectorAll('main.layout section[id]').forEach((sec) => { const mine = Object.keys(TABS).find((k) => TABS[k].indexOf(sec.id) >= 0); if (mine) sec.hidden = mine !== t; });
    document.querySelectorAll('#tabs a').forEach((a) => { const on = a.dataset.tab === t; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    // the tab bar stays put above the sections (it sticks under the site's bar); the first section showing drops its rule
    document.querySelectorAll('main.layout section.first').forEach((sec) => sec.classList.remove('first')); $(TABS[t][0]).classList.add('first');
    try { localStorage.setItem(TAB_KEY, t); } catch (e) { /* storage can be unavailable */ }
  }
  /* open the tab that holds `id`, then bring it into view */
  function reveal(id, smooth) {
    const el = $(id), t = tabOf(id); if (!el) return;
    if (t && t !== tabNow) showTab(t);
    el.scrollIntoView({ behavior: smooth === false ? 'auto' : 'smooth' });
  }
  function wireTabs() {
    $('tabs').addEventListener('click', (e) => {
      const a = e.target.closest('a[data-tab]'); if (!a) return; e.preventDefault(); showTab(a.dataset.tab); history.replaceState(null, '', a.getAttribute('href'));
      // scrolled down another tab: start the new one from its top, just under the bar
      const sec = $(TABS[tabNow][0]), gap = sec.getBoundingClientRect().top - $('tabs').getBoundingClientRect().bottom; if (gap < 0) window.scrollBy(0, gap - 8);
    });
    // on a phone the rail comes first: keep its long groups shut so the plan is a short scroll away
    if (window.matchMedia('(max-width: 940px)').matches) document.querySelectorAll('.rail details.grp').forEach((d, i) => { if (i > 0) d.open = false; });
    const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); if (tabOf(id)) { reveal(id, false); return true; } return false; };
    window.addEventListener('hashchange', fromHash);
    let saved = ''; try { saved = localStorage.getItem(TAB_KEY) || ''; } catch (e) { /* storage can be unavailable */ }
    if (!fromHash()) showTab(saved);
  }
  function bindNum(id, set) {
    $(id).addEventListener('input', (e) => { set(e.target.value === '' ? null : Math.max(0, num(e.target.value))); save(); renderSoon(); });
  }
  function wire() {
    $('saved').addEventListener('change', (e) => { if (!e.target.value) return; keep(); loadChar(e.target.value); save(); fillRail(); render(); $('lookupNote').textContent = st.who ? 'Last read: ' + st.who : 'Set by hand.'; });
    $('saveBtn').addEventListener('click', () => { if (saveChar()) { save(); fillRail(); } else { $('sheetNote').textContent = 'Type a character name under "Read your gear" first, then press Save.'; $('f-name').focus(); } });
    $('delBtn').addEventListener('click', () => { st.saves = st.saves.filter((x) => x.id !== st.cur); st.cur = ''; save(); fillRail(); });
    for (const id of ['f-lam', 'f-amp', 'f-ampH', 'f-sync', 'f-codex', 'f-transfer', 'f-transferH', 'f-gold', 'f-cp', 'f-target']) $(id).addEventListener('blur', () => { if (lateT) render(); else syncRail(); });
    $('f-server').addEventListener('change', (e) => { st.server = e.target.value; save(); render(); });
    $('f-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') lookup(); });
    $('f-name').addEventListener('input', (e) => { st.name = e.target.value.slice(0, 24); save(); });
    $('lookupBtn').addEventListener('click', lookup);
    for (const b of $('metricSeg').querySelectorAll('button')) b.addEventListener('click', () => { st.metric = b.dataset.m === 'dmg' ? 'dmg' : 'cp'; save(); render(); });
    bindNum('f-cp', (v) => { st.cp = Math.round(v || 0); });
    bindNum('f-target', (v) => { st.target = Math.round(v || 0); st.open = ''; });
    bindNum('f-skillCp', (v) => { st.skillCp = v || 0; });
    $('f-wtype').addEventListener('change', (e) => { st.wtype = e.target.value; save(); render(); });
    bindNum('f-lam', (v) => { if (v > 0) st.lam[st.metric] = v * METRIC[st.metric].div; });
    // a drag fires faster than the sums run: the figure follows at once and the page is drawn once a frame
    let lamRaf = 0;
    $('f-lamRange').addEventListener('input', (e) => { st.lam[st.metric] = posToLam(num(e.target.value), METRIC[st.metric]); $('f-lam').value = fmtN(st.lam[st.metric] / METRIC[st.metric].div); save();
      if (!lamRaf) lamRaf = requestAnimationFrame(() => { lamRaf = 0; render(); }); });
    bindNum('f-amp', (v) => { st.prices.amp = v; });
    $('f-amp').addEventListener('blur', syncRail);
    bindNum('f-enh', (v) => { st.prices.enh = v || 0; });
    bindNum('f-sync', (v) => { st.prices.sync = v || 0; });
    bindNum('f-codex', (v) => { st.prices.codex = v || 0; });
    bindNum('f-transfer', (v) => { st.prices.transfer = v || 0; });
    bindNum('f-transferH', (v) => { st.prices.transferH = v || 0; });
    bindNum('f-ampH', (v) => { st.prices.ampH = v; });
    bindNum('f-gold', (v) => { st.prices.gold = v; });
    bindNum('f-critBuff', (v) => { st.critBuff = v || 0; });
    bindNum('f-skill', (v) => { st.skill = v || 0; });
    bindNum('f-held', (v) => { st.held = v || 0; });
    $('f-tier').addEventListener('change', (e) => { st.tier = Number(e.target.value); save(); render(); });
  }

  /* The market prices move most sums, so the first drawing waits for them (they are a small file from this site)
     and the sums run once, not twice. If they are slow or missing, the page starts on the built-in prices. */
  fillRail(); wire(); syncRail(); wireTabs();
  if (st.who) $('lookupNote').textContent = 'Last read: ' + st.who;
  let started = false;
  const start = () => { if (started) return false; started = true; render(); return true; };
  const slow = setTimeout(start, 800);
  fetch('prices.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (d && d.servers) { market = d; marketRev++; fillServers(); fillRail(); if (!start()) render(); }
  }).catch(() => { /* the page works on the built-in price */ }).then(() => { clearTimeout(slow); start(); });
})();
