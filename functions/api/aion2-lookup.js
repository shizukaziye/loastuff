/* /api/aion2-lookup: the Pages Function behind the KPD Chart's "Read your gear" (aion2-planner/).

   GET /api/aion2-lookup?server=1102&name=Limerent
     -> { ok, character: { name, className, cp, serverId, serverName }, gear: [ one entry per worn piece ],
          skills: [ { id, name, kind: active | passive | stigma, level, equip } ],
          icons: { skill name: icon file name on NC's asset host },
          boards: [ { id, name, open, total, nodes: [ { id, r, c, g: grade, t: type, o: open, e: [effects] } ] } ],
          stats: [ { id, name, value } ] (totals of the six attributes and ten Pantheon stats), pet: { name, level } }

   It asks NCSOFT's public character lookup (the same calls aion2.plaync.com's own page makes) and hands the page
   what it needs: each piece's item level, Enhance and Amplify levels, their caps, and its Soul Binding lines.
   NC's endpoints send no CORS headers, and the search host refuses a foreign Origin, so a browser cannot ask
   them itself. No keys, no cookies, nothing stored but a ten-minute cache of the answer. It sends no CORS
   headers of its own, so only pages on this site can read it.

   Pages builds everything under functions/ and deploys it with the site: a push to main is the deploy.

   One lookup is 1 search + 2 character calls + 1 call per worn piece (about 20) + 1 per Daevanion board (6) + 1 more
   for each of the Belt, Amulet and two Runes + 1 per Arcana card (5): under the 50-subrequest limit. */

const NC = 'https://aion2.plaync.com/api/character';
const SEARCH = 'https://api-search.plaync.com/aion2global/search/v2/character';
const REGIONS = { 1: 'nae', 2: 'naw', 3: 'eu', 4: 'la', 5: 'as' }; // the second digit of a server id
const UA = 'Mozilla/5.0 (compatible; loseii-kpd/1.0; +https://www.loseii.com/aion2-planner/)';
const TTL = 600;
const EXTRA_POS = new Set([17, 22, 23, 24]); // Belt, Amulet, Rune 1, Rune 2

function json(status, body, maxAge) {
  return new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });
}
async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
  if (!r.ok) throw Object.assign(new Error('upstream ' + r.status), { status: r.status });
  return r.json();
}
const strip = (s) => String(s || '').replace(/<[^>]*>/g, '');

async function character(serverId, name) {
  const region = REGIONS[String(serverId)[1]];
  const q = `&serverId=${serverId}&region=${region}`;
  const found = await get(`${SEARCH}?keyword=${encodeURIComponent(name)}&serverId=${serverId}&page=1&size=40&region=${region}&localeInfo=en-US`);
  const hit = (found.list || []).find((c) => strip(c.name).toLowerCase() === name.toLowerCase());
  if (!hit) return null;
  const cid = hit.characterId; // arrives URL-encoded; pass it on as it is
  const [info, eq] = await Promise.all([
    get(`${NC}/info?lang=en-US&characterId=${cid}${q}`),
    get(`${NC}/equipment?lang=en-US&characterId=${cid}${q}`)
  ]);
  const worn = ((eq.equipment || {}).equipmentList || []).filter((e) => e.slotPos < 40); // 41-45 are arcana
  const gear = await Promise.all(worn.map(async (e) => {
    const enh = e.enchantLevel || 0, amp = e.exceedLevel || 0;
    const base = { pos: e.slotPos, slot: e.slotPosName, id: e.id, name: e.name, grade: e.grade, enh, amp };
    try {
      // enchantLevel must be Enhance + Amplify for the Amplify lines to come back
      const d = await get(`${NC}/equipment/item?id=${e.id}&enchantLevel=${enh + amp}&characterId=${cid}&slotPos=${e.slotPos}&lang=en-US${q}`);
      // Belt, Amulet and Runes: one more call for the stats at the top Enhance level, so the page can chart the climb
      let top = null;
      if (EXTRA_POS.has(e.slotPos) && d.maxEnchantLevel > enh) {
        try {
          const t = await get(`${NC}/equipment/item?id=${e.id}&enchantLevel=${d.maxEnchantLevel}&characterId=${cid}&slotPos=${e.slotPos}&lang=en-US${q}`);
          top = (t.mainStats || []).map((m) => ({ id: m.id, extra: m.extra }));
        } catch (err) { top = null; }
      }
      return Object.assign(base, { top,
        gradeName: d.gradeName || e.grade, ilvl: d.level, capEnh: d.maxEnchantLevel || 0, capAmp: d.maxExceedEnchantLevel || 0,
        rate: d.soulBindRate == null ? null : Number(d.soulBindRate),
        main: (d.mainStats || []).map((m) => ({ id: m.id, name: m.name, value: m.value, extra: m.extra, amp: !!m.exceed })),
        lines: (d.subStats || []).map((m) => ({ id: m.id, name: m.name, value: m.value, added: m.added ? 1 : 0 })),
        skills: (d.subSkills || []).map((m) => ({ id: m.id, name: m.name, level: m.level })),
        stoneSlots: d.magicStoneSlotCount || 0,
        stones: (d.magicStoneStat || []).map((m) => ({ id: m.id, name: m.name, value: m.value, grade: m.grade }))
      });
    } catch (err) { return Object.assign(base, { error: 'detail' }); }
  }));
  // Stigma arrives in the skill list under category "Dp"
  // the five Arcana cards (slots 41 to 45): level, Pantheon stat, set and skill lines. One call a card.
  const arcana = (await Promise.all(((eq.equipment || {}).equipmentList || []).filter((e) => e.slotPos >= 41 && e.slotPos <= 45).map(async (e) => {
    try {
      const d = await get(`${NC}/equipment/item?id=${e.id}&enchantLevel=${e.enchantLevel || 0}&characterId=${cid}&slotPos=${e.slotPos}&lang=en-US${q}`);
      const m = (d.mainStats || [])[0] || {};
      return { pos: e.slotPos, id: e.id, name: e.name, grade: d.gradeName || e.grade, ilvl: d.level, level: e.enchantLevel || 0, cap: d.maxEnchantLevel || 0,
        stat: { id: m.id, name: m.name, value: m.value, extra: m.extra }, lineCap: d.subSkillCountMax || 0,
        skills: (d.subSkills || []).map((k) => ({ id: k.id, name: k.name, level: k.level })),
        set: d.set ? { name: d.set.name, count: d.set.equippedCount || 0 } : null };
    } catch (err) { return null; }
  }))).filter(Boolean).sort((a, b) => a.pos - b.pos);
  // titles (the three worn, and how many are owned of each kind) and the pair of wings worn
  const tl = info.title || {};
  const titles = { owned: tl.ownedCount || 0, total: tl.totalCount || 0, worn: (tl.titleList || []).map((t) => ({ id: t.id, name: t.name, kind: t.equipCategory, owned: t.ownedCount, total: t.totalCount,
    equip: (t.equipStatList || []).map((x) => x.desc), own: (t.statList || []).map((x) => x.desc) })) };
  const wing = ((eq.petwing || {}).wing || {}).name || '';
  // the character's stat totals: the six primary attributes and the ten Pantheon stats, every source included.
  // The planner takes away what gear, boards, Arcana and titles show; what is left is pets and the Pantheon.
  const stats = (((info.stat || {}).statList) || []).filter((x) => x.type !== 'ItemLevel').map((x) => ({ id: x.type, name: x.name, value: Number(x.value) || 0 }));
  const pw = (eq.petwing || {}).pet, pet = pw && pw.name ? { name: pw.name, level: pw.level || 0 } : null;
  const skills = ((eq.skill || {}).skillList || []).filter((k) => k.acquired || k.skillLevel > 0)
    .map((k) => ({ id: k.id, name: k.name, kind: k.category === 'Dp' ? 'stigma' : k.category === 'Passive' ? 'passive' : 'active', level: k.skillLevel || 0, equip: k.equip ? 1 : 0 }));
  // every skill's icon file on NC's asset host (assets.playnccdn.com/static-aion2-gamedata/resources/), by skill name
  const icons = {};
  for (const k of (eq.skill || {}).skillList || []) { const m = /\/([\w.-]+\.png)$/.exec(k.icon || ''); if (m && k.name) icons[k.name] = m[1]; }
  // the six Daevanion boards, node by node (empty cells dropped). One call a board.
  const boards = await Promise.all((((info.daevanion || {}).boardList) || []).map(async (b) => {
    const base = { id: b.id, name: b.name, open: b.openNodeCount || 0, total: b.totalNodeCount || 0 };
    try {
      const d = await get(`${NC}/daevanion/detail?lang=en-US&characterId=${cid}&boardId=${b.id}${q}`);
      return Object.assign(base, { nodes: (d.nodeList || []).filter((n) => n.type !== 'None')
        .map((n) => ({ id: n.nodeId, r: n.row, c: n.col, g: n.grade, t: n.type, o: n.open ? 1 : 0, e: (n.effectList || []).map((x) => x.desc) })) });
    } catch (err) { return Object.assign(base, { error: 'detail' }); }
  }));
  const p = info.profile || {};
  return { ok: true, read: new Date().toISOString(), skills, icons, boards, arcana, titles, wing, stats, pet,
    character: { name: p.characterName || strip(hit.name), className: p.className || '', cp: p.combatPower || 0, level: p.characterLevel || 0, serverId: Number(serverId), serverName: p.serverName || hit.serverName || '' },
    gear };
}

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const server = url.searchParams.get('server') || '', name = (url.searchParams.get('name') || '').trim();
  if (!/^[12][1-5]\d{2}$/.test(server)) return json(400, { ok: false, error: 'Pick a server.' });
  if (!/^[\p{L}\p{N}]{1,24}$/u.test(name)) return json(400, { ok: false, error: 'That is not a character name.' });

  const store = typeof caches !== 'undefined' && caches.default;
  const key = new Request(`https://aion2-lookup.cache/character-v3/${server}/${encodeURIComponent(name.toLowerCase())}`);
  if (store) {
    const hit = await store.match(key);
    if (hit) return new Response(hit.body, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${TTL}` } });
  }
  try {
    const out = await character(server, name);
    if (!out) return json(404, { ok: false, error: `No character called ${name} on that server.` });
    if (store) waitUntil(store.put(key, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${TTL}` } })));
    return json(200, out, TTL);
  } catch (err) {
    return json(502, { ok: false, error: 'NCSOFT’s lookup did not answer. Try again in a minute.' });
  }
}
