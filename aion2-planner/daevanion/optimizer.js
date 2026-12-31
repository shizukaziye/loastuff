/* Aion 2 Daevanion Optimizer: the search. Pure functions, no DOM; also runs under node (test.js).

   The board comes from the planner's model (kpd.js, `K.boardModel`): nodes with a crystal cost, the Combat Power of
   their stats, and their neighbours. This file answers one question: with B crystals, which nodes, all joined to
   the start, add the most Combat Power?

   That is a budgeted connected-subgraph problem and has no quick exact answer, so it is a search:
   1. `grow` spends crystals on the road with the most Combat Power a crystal (the planner's rule), and
   2. `search` then repeats one of two moves and keeps the result when it is no worse (or slightly worse early
      on, so it can climb out of a dead end):
      - swap one link of a spanning tree of the board and take the best set of that tree's branches for the
        crystals (`treeBest`: exact inside one tree, a knapsack), or start from a fresh random tree;
      - tear a piece out (a branch, or a few end nodes) and grow it back with a little noise in the choice.
      The best board seen is the answer. Checked offline against an exact solver on one character's boards
      (2026-12-21): Marchutan at 45 crystals lands on the proven best (+1,865.8) on every seed tried; Ariel at
      180 lands within 0.5% of it (+2,637 to +2,647 against +2,654.8).
   It is seeded, so the same board and budget always give the same answer. It is still a search, not a proof.

   Options: `keep` (nodes that are open stay open: no reset), `must` (node indexes to hold), `ban` (never open),
   `count` ({ skill name: how many of this pool's nodes of that skill to open, no more and no fewer }). */
(function (root) {
  'use strict';

  const BIG = 1e7;      // what a `must` node is worth to the search: more than any board
  const EPS = 0.01;     // a changed node costs this much, so two equal boards settle on the one with fewer resets

  function rng(seed) { // mulberry32
    let a = (seed >>> 0) || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* the board as flat arrays, and the search state on it */
  function prep(K, M, o) {
    o = o || {};
    const N = M.nodes.length, skills = Object.keys(M.lv0), groups = M.groups || [], names = skills.concat(groups.map((g) => g.name)), sidx = {};
    skills.forEach((k, i) => { sidx[k] = i; });
    const P = { K, M, N, cost: new Int16Array(N), stat: new Float64Array(N), sk: new Int16Array(N).fill(-1), start: new Uint8Array(N), was: new Uint8Array(N),
      ban: new Uint8Array(N), must: new Uint8Array(N), lock: new Uint8Array(N), nb: M.nodes.map((n) => n.nb), names, steps: [], cum: [] };
    for (const n of M.nodes) {
      P.cost[n.i] = n.cost; P.stat[n.i] = n.stat; P.start[n.i] = n.start ? 1 : 0; P.was[n.i] = n.was ? 1 : 0;
      if (n.skill) P.sk[n.i] = sidx[n.skill];
    }
    for (const i of o.ban || []) if (!P.start[i]) P.ban[i] = 1;
    for (const i of o.must || []) if (!P.ban[i]) P.must[i] = 1;
    // steps[s][k]: Combat Power of this pool's k-th node of skill s (k from 1); cum is the running total
    /* the page's capped stats (`M.groups`: { name, idx: [node], steps: [0, worth of the 1st open node, of the 2nd, ...] }):
       counted like a skill, by how many of the group's nodes are open; a node's `stat` is then only what the cap leaves out */
    groups.forEach((g, k) => { for (const i of g.idx) P.sk[i] = skills.length + k; });
    skills.forEach((k, s) => {
      let cnt = 0; for (let i = 0; i < N; i++) if (P.sk[i] === s && !P.ban[i]) cnt++;
      const st = [0], cu = [0], w = M.skillW && M.skillW[k] != null ? M.skillW[k] : 1; // the page's weight for this skill (0 = useless)
      for (let j = 1; j <= cnt; j++) { st.push(w * K.skillStep(M.kindOf[k], M.lv0[k] + j)); cu.push(cu[j - 1] + st[j]); }
      P.steps.push(st); P.cum.push(cu);
    });
    groups.forEach((g) => { const st = [0], cu = [0]; for (let j = 1; j <= g.idx.length; j++) { st.push(g.steps[j] || 0); cu.push(cu[j - 1] + st[j]); } P.steps.push(st); P.cum.push(cu); });
    // the board as it stands, less what is banned and what a ban cuts off from the start
    const open = new Uint8Array(N);
    for (let i = 0; i < N; i++) open[i] = P.was[i] && !P.ban[i] ? 1 : 0;
    P.now = joined(P, mk(P, open));
    if (o.keep) for (let i = 0; i < N; i++) if (P.now.open[i]) P.lock[i] = 1;
    for (let i = 0; i < N; i++) if (P.start[i]) P.lock[i] = 1;
    /* Locked skills (`o.count`): which of a skill's nodes fill the count is part of the search. At any moment the
       chosen ones are `must` and the skill's other nodes are `ban`, so a board can never hold more than the count;
       `ban0` and `must0` keep the pins as they were handed in. */
    P.ban0 = Uint8Array.from(P.ban); P.must0 = Uint8Array.from(P.must); P.locks = [];
    for (const k of Object.keys(o.count || {}).sort()) {
      const s = sidx[k], want = Math.round(Number(o.count[k]));
      if (s == null || !(want >= 0)) continue;
      const idx = []; let held = 0;
      for (let i = 0; i < N; i++) if (P.sk[i] === s && !P.start[i] && !P.ban0[i]) { idx.push(i); if (P.lock[i]) held++; }
      P.locks.push({ skill: k, s, want, held, idx }); // held: open and not to be closed (no reset), so the count cannot go under it
    }
    assign(P, P.now);
    return P;
  }
  /* choose the nodes that fill each locked skill's count, from board s: the ones that cannot be closed first, then
     the pinned ones, then the ones open in s, then the rest in board order. The others are banned. */
  function assign(P, s) {
    P.ban.set(P.ban0); P.must.set(P.must0);
    for (const L of P.locks) {
      const rank = (i) => (P.lock[i] ? 0 : P.must0[i] ? 1 : s.open[i] ? 2 : 3), T = Math.max(L.want, L.held);
      L.idx.slice().sort((a, b) => rank(a) - rank(b) || a - b).forEach((i, j) => { P.must[i] = j < T ? 1 : 0; P.ban[i] = j < T ? 0 : 1; });
    }
  }
  /* move one locked skill's count from a chosen node to one of its banned ones. Returns [dropped, taken], or null
     when no lock has a node to give and a node to take. */
  function reassign(P, rand) {
    const can = [];
    for (const L of P.locks) {
      const a = L.idx.filter((i) => P.must[i] && !P.lock[i] && !P.must0[i]), b = L.idx.filter((i) => P.ban[i]);
      if (a.length && b.length) can.push([a, b]);
    }
    if (!can.length) return null;
    const [a, b] = can[Math.floor(rand() * can.length)], x = a[Math.floor(rand() * a.length)], y = b[Math.floor(rand() * b.length)];
    P.must[x] = 0; P.ban[x] = 1; P.must[y] = 1; P.ban[y] = 0;
    return [x, y];
  }
  /* close what the bans do not allow (a locked skill's nodes over its count), and what then hangs loose */
  function fit(P, s) { for (let i = 0; i < P.N; i++) if (s.open[i] && P.ban[i]) del(P, s, i); return joined(P, s); }
  function mk(P, open) {
    const s = { open, cnt: new Int16Array(P.names.length), spent: 0 };
    for (let i = 0; i < P.N; i++) if (open[i] && !P.start[i]) { s.spent += P.cost[i]; if (P.sk[i] >= 0) s.cnt[P.sk[i]]++; }
    return s;
  }
  const copy = (s) => ({ open: Uint8Array.from(s.open), cnt: Int16Array.from(s.cnt), spent: s.spent });
  function add(P, s, i) { if (s.open[i]) return; s.open[i] = 1; s.spent += P.cost[i]; if (P.sk[i] >= 0) s.cnt[P.sk[i]]++; }
  function del(P, s, i) { if (!s.open[i]) return; s.open[i] = 0; s.spent -= P.cost[i]; if (P.sk[i] >= 0) s.cnt[P.sk[i]]--; }
  /* close every open node that no longer reaches a start through open nodes */
  function joined(P, s) {
    const seen = new Uint8Array(P.N), st = [];
    for (let i = 0; i < P.N; i++) if (P.start[i] && s.open[i]) { seen[i] = 1; st.push(i); }
    while (st.length) for (const v of P.nb[st.pop()]) if (s.open[v] && !seen[v]) { seen[v] = 1; st.push(v); }
    for (let i = 0; i < P.N; i++) if (s.open[i] && !seen[i]) del(P, s, i);
    return s;
  }
  /* Combat Power of a board (stats, and each skill's levels at their own price) */
  function cp(P, s) {
    let t = 0;
    for (let i = 0; i < P.N; i++) if (s.open[i]) t += P.stat[i];
    for (let k = 0; k < P.names.length; k++) t += P.cum[k][Math.min(s.cnt[k], P.cum[k].length - 1)];
    return t;
  }
  /* what the search climbs: Combat Power, plus the `must` nodes held, less a whisker for every node changed */
  function score(P, s) {
    let t = cp(P, s);
    for (let i = 0; i < P.N; i++) { if (P.must[i] && s.open[i]) t += BIG; if (s.open[i] !== P.now.open[i]) t -= EPS; }
    return t;
  }
  /* what opening node i adds; a skill node counts the best average over the levels still to come, so a cheap level
     on the way to a dear one is not passed over */
  function skillAvg(P, s) {
    const out = new Float64Array(P.names.length);
    for (let k = 0; k < out.length; k++) {
      const st = P.steps[k]; let best = 0, sum = 0;
      for (let j = s.cnt[k] + 1; j < st.length; j++) { sum += st[j]; best = Math.max(best, sum / (j - s.cnt[k])); }
      out[k] = best;
    }
    return out;
  }
  /* the cheapest road from what is open to every closed node within `limit` crystals; on a tie, the road that adds
     more. Costs are whole numbers and every step costs at least 1, so the nodes are settled bucket by bucket. */
  function reach(P, s, limit) {
    const N = P.N, cost = new Int16Array(N).fill(32767), gain = new Float64Array(N), prev = new Int32Array(N).fill(-1), avg = skillAvg(P, s);
    const g = (i) => (P.sk[i] >= 0 ? avg[P.sk[i]] : 0) + P.stat[i] + (P.must[i] ? BIG : 0);
    const buckets = []; for (let c = 0; c <= limit; c++) buckets.push([]);
    const relax = (u, base, gbase) => {
      for (const v of P.nb[u]) {
        if (s.open[v] || P.ban[v]) continue;
        const c = base + P.cost[v]; if (c > limit) continue;
        const gg = gbase + g(v);
        if (c < cost[v] || (c === cost[v] && gg > gain[v])) { if (c < cost[v]) buckets[c].push(v); cost[v] = c; gain[v] = gg; prev[v] = u; }
      }
    };
    for (let i = 0; i < N; i++) if (s.open[i]) relax(i, 0, 0);
    const list = [];
    for (let c = 1; c <= limit; c++) for (const u of buckets[c]) { if (cost[u] !== c) continue; list.push(u); relax(u, c, gain[u]); }
    return { cost, gain, prev, list };
  }
  /* spend up to B crystals, always on the road with the most Combat Power a crystal. `rand` and `noise` blur the
     choice (the search uses that); without them this is the plain greedy rule. */
  function grow(P, s, B, rand, noise) {
    for (;;) {
      const left = B - s.spent; if (left < 1) break;
      const R = reach(P, s, left); let best = -1, bestV = 0;
      for (const i of R.list) {
        if (R.gain[i] <= 0) continue;
        const v = R.gain[i] / R.cost[i] * (rand ? 1 + noise * (rand() - 0.5) : 1);
        if (v > bestV) { bestV = v; best = i; }
      }
      if (best < 0) break;
      for (let v = best; v >= 0 && !s.open[v]; v = R.prev[v]) add(P, s, v);
    }
    return s;
  }
  const loss = (P, s, i) => (P.sk[i] >= 0 ? P.steps[P.sk[i]][Math.min(s.cnt[P.sk[i]], P.steps[P.sk[i]].length - 1)] : 0) + P.stat[i] + (P.must[i] ? BIG : 0);
  /* tear a piece out: one node and whatever hung off it, or a few end nodes (the weakest a crystal first) */
  function tear(P, s, rand, maxCut) {
    const openIdx = []; for (let i = 0; i < P.N; i++) if (s.open[i] && !P.lock[i]) openIdx.push(i);
    if (!openIdx.length) return false;
    if (rand() < 0.5) {
      for (let tries = 0; tries < 6; tries++) {
        const t = copy(s); del(P, t, openIdx[Math.floor(rand() * openIdx.length)]); joined(P, t);
        let ok = s.spent - t.spent <= maxCut;
        if (ok) for (let i = 0; i < P.N; i++) if (P.lock[i] && !t.open[i] && s.open[i]) { ok = false; break; }
        if (ok) { s.open.set(t.open); s.cnt.set(t.cnt); s.spent = t.spent; return true; }
      }
    }
    const n = 1 + Math.floor(rand() * 6); let any = false;
    for (let k = 0; k < n; k++) {
      let pick = -1, pv = Infinity;
      for (const i of openIdx) {
        if (!s.open[i]) continue;
        let deg = 0; for (const v of P.nb[i]) if (s.open[v]) deg++;
        if (deg !== 1) continue; // an end node: closing it cuts nothing off
        const v = loss(P, s, i) / P.cost[i] * (0.4 + 1.2 * rand());
        if (v < pv) { pv = v; pick = i; }
      }
      if (pick < 0) break;
      del(P, s, pick); any = true;
    }
    return any;
  }

  /* ---------- spanning trees ----------
     Any board is a tree hanging off the start, so the best board lies inside some spanning tree of the graph, and
     inside one tree the best board for B crystals is exact: a knapsack over the tree, leaves first (`treeBest`).
     The boards are close to trees already (Marchutan: 152 nodes, 178 links), so the search walks from tree to tree
     by swapping one link (`swapLink`). A tree is kept as neighbour lists, `T[v]`. */
  /* a spanning tree that holds board s (breadth first from the starts), grown at random through the rest */
  function treeOf(P, s, rand) {
    const N = P.N, seen = new Uint8Array(N), T = []; for (let i = 0; i < N; i++) T.push([]);
    const q = []; for (let i = 0; i < N; i++) if (P.start[i]) { seen[i] = 1; q.push(i); }
    const link = (u, v) => { seen[v] = 1; T[u].push(v); T[v].push(u); q.push(v); };
    for (let h = 0; h < q.length; h++) for (const v of P.nb[q[h]]) if (!seen[v] && s.open[v] && !P.ban[v]) link(q[h], v);
    const fr = []; for (const u of q) for (const v of P.nb[u]) if (!seen[v] && !P.ban[v]) fr.push(u, v);
    while (fr.length) {
      const k = 2 * Math.floor(rand() * (fr.length / 2)), u = fr[k], v = fr[k + 1];
      fr[k] = fr[fr.length - 2]; fr[k + 1] = fr[fr.length - 1]; fr.length -= 2;
      if (seen[v]) continue;
      link(u, v);
      for (const w of P.nb[v]) if (!seen[w] && !P.ban[w]) fr.push(v, w);
    }
    // the links left out: each one closes a loop, and is a swap waiting to happen
    const out = [];
    for (let u = 0; u < N; u++) if (seen[u]) for (const v of P.nb[u]) if (v > u && seen[v] && T[u].indexOf(v) < 0) out.push([u, v]);
    return { T, out };
  }
  /* put one left-out link in and take a random link of the loop it closes out. Returns the undo, or null. */
  function swapLink(P, tr, rand) {
    if (!tr.out.length) return null;
    const T = tr.T, x = Math.floor(rand() * tr.out.length), u = tr.out[x][0], v = tr.out[x][1];
    const prev = new Int32Array(P.N).fill(-2), q = [u]; prev[u] = -1;
    for (let h = 0; h < q.length && prev[v] === -2; h++) for (const w of T[q[h]]) if (prev[w] === -2) { prev[w] = q[h]; q.push(w); }
    if (prev[v] === -2) return null; // two starts' trees: this link would join them, leave it
    const path = []; for (let w = v; prev[w] >= 0; w = prev[w]) path.push([prev[w], w]);
    const cut = path[Math.floor(rand() * path.length)], a = cut[0], b = cut[1];
    T[a].splice(T[a].indexOf(b), 1); T[b].splice(T[b].indexOf(a), 1); T[u].push(v); T[v].push(u);
    tr.out[x] = a < b ? [a, b] : [b, a];
    return () => { T[u].splice(T[u].indexOf(v), 1); T[v].splice(T[v].indexOf(u), 1); T[a].push(b); T[b].push(a); tr.out[x] = [u, v]; };
  }
  /* The best board inside tree T for B crystals. Skill nodes are priced flat (their value around board s); the
     caller scores the result at the true price. A locked or `must` node is worth more than any board. */
  function treeBest(P, s, B, T) {
    const N = P.N, par = new Int32Array(N).fill(-2), ord = [], avg = skillAvg(P, s), val = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      if (P.start[i] || P.ban[i]) continue;
      val[i] = (P.sk[i] >= 0 ? (s.open[i] ? loss(P, s, i) - (P.must[i] ? BIG : 0) : avg[P.sk[i]] + P.stat[i]) : P.stat[i]) + (P.must[i] || P.lock[i] ? BIG : 0) + (P.now.open[i] ? EPS : -EPS);
    }
    for (let i = 0; i < N; i++) if (P.start[i]) { par[i] = -1; ord.push(i); }
    for (let h = 0; h < ord.length; h++) for (const v of T[ord[h]]) if (par[v] === -2) { par[v] = ord[h]; ord.push(v); }
    // f[v][c]: the most a branch rooted at v adds with at most c crystals, v included (-Infinity when c cannot pay v)
    const f = new Array(N), split = new Array(N), kids = new Array(N);
    for (const v of ord) kids[v] = [];
    for (const v of ord) if (par[v] >= 0) kids[par[v]].push(v);
    for (let x = ord.length - 1; x >= 0; x--) {
      const v = ord[x], c0 = P.start[v] ? 0 : P.cost[v];
      let cap = c0; for (const u of kids[v]) cap += f[u].length - 1;
      cap = Math.min(cap, B);
      let cur = new Float64Array(cap + 1).fill(-Infinity);
      for (let c = c0; c <= cap; c++) cur[c] = val[v];
      for (const u of kids[v]) {
        const fu = f[u], nx = Float64Array.from(cur), sp = new Int16Array(cap + 1);
        for (let c = c0 + 1; c <= cap; c++) {
          const kmax = Math.min(fu.length - 1, c - c0);
          for (let k = 1; k <= kmax; k++) { const t = cur[c - k] + fu[k]; if (t > nx[c]) { nx[c] = t; sp[c] = k; } }
        }
        cur = nx; split[u] = sp;
      }
      f[v] = cur;
    }
    // read the choice back, start by start: the starts share the crystals, so they are one more knapsack
    const roots = ord.filter((v) => par[v] === -1), open = new Uint8Array(N);
    let tot = new Float64Array(B + 1); const rs = [];
    for (const r of roots) {
      const fr = f[r], nx = Float64Array.from(tot), sp = new Int16Array(B + 1);
      for (let c = 0; c <= B; c++) for (let k = 0; k <= Math.min(c, fr.length - 1); k++) { const t = tot[c - k] + fr[k]; if (t > nx[c]) { nx[c] = t; sp[c] = k; } }
      tot = nx; rs.push(sp);
    }
    const todo = []; let c = B;
    for (let i = roots.length - 1; i >= 0; i--) { const k = rs[i][c]; todo.push([roots[i], k]); c -= k; }
    while (todo.length) {
      const [v, cv] = todo.pop(); open[v] = 1; let left = Math.min(cv, f[v].length - 1);
      for (let i = kids[v].length - 1; i >= 0; i--) { const u = kids[v][i], k = split[u][left]; if (k > 0) { todo.push([u, k]); left -= k; } }
    }
    return mk(P, open);
  }

  /* The search. Returns a stepper: `step(n)` runs n rounds and says whether the best board improved; `result()`
     reads the best so far. o: { keep, must, ban, seed, seeds: [open arrays to start from as well] } */
  function search(K, M, budget, o) {
    o = o || {};
    const P = prep(K, M, o), rand = rng(o.seed || 7);
    const B = o.keep ? Math.max(Math.round(budget) || 0, P.now.spent) : Math.max(0, Math.round(budget) || 0);
    const starts = [];
    const now = fit(P, copy(P.now)); // the board today, less a locked skill's nodes over its count
    if (now.spent <= B) starts.push(grow(P, now, B));
    if (!o.keep) {
      const none = new Uint8Array(P.N); for (let i = 0; i < P.N; i++) none[i] = P.start[i];
      starts.push(grow(P, mk(P, none), B));
    }
    for (const sd of o.seeds || []) { // a board found elsewhere (the planner's own search), if it fits the rules
      const open = Uint8Array.from(sd, (x) => (x ? 1 : 0)); let ok = true;
      for (let i = 0; i < P.N; i++) if ((open[i] && P.ban[i]) || (P.lock[i] && !open[i])) ok = false;
      const s = joined(P, mk(P, open));
      if (ok && s.spent <= B) starts.push(grow(P, s, B));
    }
    let best = starts[0], bestV = score(P, best);
    for (const s of starts) { const v = score(P, s); if (v > bestV) { best = s; bestV = v; } }
    best = copy(best);
    let cur = copy(best), curV = bestV, it = 0, stuck = 0;
    const base = cp(P, P.now), CYCLE = 400, T0 = Math.max(5, (cp(P, best) - base) * 0.02), maxCut = Math.max(8, Math.round(B / 3));
    let pol = 0, polSince = 0, polDone = false; // the polish pass: where it is, how long since it found anything
    let tree = null; // a spanning tree that holds `cur`, or null when `cur` came from somewhere else
    // which nodes fill the locked skills' counts, for `cur` and for `best` (P.must and P.ban hold `cur`'s between rounds)
    const snap = () => ({ must: Uint8Array.from(P.must), ban: Uint8Array.from(P.ban) }), setA = (a) => { P.must.set(a.must); P.ban.set(a.ban); };
    let curA = snap(), bestA = curA;
    /* A locked skill, every other cycle: count another of its nodes and walk on from there whatever it scores, so a
       different choice of nodes gets a cycle of its own to prove itself. The best board is kept as ever. */
    function shift() {
      const mv = reassign(P, rand); if (!mv) return;
      const t = copy(cur); del(P, t, mv[0]); joined(P, t);
      cur = treeBest(P, t, B, treeOf(P, t, rand).T); if (cur.spent < B) grow(P, cur, B);
      curV = score(P, cur); curA = snap();
      if (curV > bestV + 1e-9) { best = copy(cur); bestV = curV; bestA = curA; polDone = false; polSince = 0; }
    }
    function step(n) {
      let better = false;
      for (let k = 0; k < n; k++, it++) {
        const ph = it % CYCLE; if (ph === 0) { if (it && polish().better) better = true; cur = copy(best); curV = bestV; tree = null; if (P.locks.length) { setA(bestA); curA = bestA; if ((it / CYCLE) % 2 === 1) shift(); } }
        const mv = it % 8, temp = T0 * (1 - ph / CYCLE);
        let t, undo = null, viaTree = false, moved = null;
        if (mv === 1 && P.locks.length && (moved = reassign(P, rand))) { // a locked skill: count another of its nodes
          t = copy(cur); del(P, t, moved[0]); joined(P, t);
          t = treeBest(P, t, B, treeOf(P, t, rand).T);
        } else if (mv === 3 || mv === 5) { // tear a piece out, grow it back with noise
          t = copy(cur); if (!tear(P, t, rand, maxCut)) { if (stuck++ > 40) break; continue; }
          grow(P, t, B, rand, 0.25 + 0.75 * rand());
        } else if (mv === 7) { // a fresh tree through the board with pieces torn out (now and then, through nothing)
          t = copy(cur);
          if (rand() < 0.2) { for (let i = 0; i < P.N; i++) if (t.open[i] && !P.lock[i]) del(P, t, i); joined(P, t); }
          else for (let j = 1 + Math.floor(rand() * 3); j > 0; j--) tear(P, t, rand, maxCut);
          t = treeBest(P, t, B, treeOf(P, t, rand).T);
        } else { // swap one link of the tree and take the best board inside it
          if (!tree) tree = treeOf(P, cur, rand);
          undo = swapLink(P, tree, rand);
          t = treeBest(P, cur, B, tree.T); viaTree = true;
        }
        if (t.spent < B) { const before = t.spent; grow(P, t, B); if (t.spent !== before) viaTree = false; }
        const v = score(P, t);
        if (v > bestV + 1e-9) { best = copy(t); bestV = v; better = true; polDone = false; polSince = 0; if (moved) bestA = snap(); else bestA = curA; }
        if (v >= curV - temp * rand()) { cur = t; curV = v; if (!viaTree) tree = null; if (moved) curA = snap(); } else { if (undo) undo(); if (moved) setA(curA); }
      }
      return better;
    }
    /* The last pass, once the rounds are done: close each open node in turn (with whatever then hangs loose) and
       spend what that frees by the greedy rule; keep any board that scores higher, and go round again until a whole
       pass finds nothing. It is what takes out a weak node the walk left in for no reason (a 5 Combat Power Critical
       Hit Resist beside a skill that is joined another way). `ms` is how long to work; true once it has finished. */
    function polish(ms) {
      const t0 = Date.now(); let better = false;
      if (P.locks.length) setA(bestA);
      while (!polDone) {
        if (ms != null && Date.now() - t0 >= ms) { if (P.locks.length) setA(curA); return { done: false, better }; }
        const i = pol; pol = (pol + 1) % P.N;
        if (best.open[i] && !P.lock[i] && !P.must[i]) {
          const t = copy(best); del(P, t, i); joined(P, t);
          let ok = true; for (let j = 0; j < P.N; j++) if ((P.lock[j] || P.must[j]) && best.open[j] && !t.open[j]) { ok = false; break; }
          if (ok) { grow(P, t, B); const v = score(P, t); if (v > bestV + 1e-9) { best = t; bestV = v; better = true; polSince = 0; } }
        }
        if (++polSince > P.N) polDone = true;
      }
      if (P.locks.length) setA(curA);
      return { done: true, better };
    }
    function result() {
      const take = [], drop = [], missed = [];
      for (const n of M.nodes) {
        if (!n.was && best.open[n.i]) take.push(n);
        if (n.was && !best.open[n.i]) drop.push(n);
        if (P.must0[n.i] && !best.open[n.i]) missed.push(n);
      }
      const value = cp(P, best), was = M.now();
      // locks: what each locked skill was asked for and what the plan holds (`held`: open nodes that no reset keeps)
      const locks = P.locks.map((L) => ({ skill: L.skill, want: L.want, got: best.cnt[L.s], held: L.held, nodes: L.idx.length }));
      return { open: Array.from(best.open, Boolean), cp: value, base: M.value(was), gain: value - M.value(was), spent: best.spent, was: was.spent, budget: B, take, drop, missed, locks, rounds: it };
    }
    return { step, polish, result, P };
  }
  /* run the search to the end in one go (tests, and small boards) */
  function best(K, M, budget, o) { const S = search(K, M, budget, o); S.step((o && o.rounds) || 2000); S.polish(); return S.result(); }

  /* The order to open `take` in, from the board as it will stand after the closes: the road with the most Combat
     Power a crystal first, inside the plan only. Returns node indexes. */
  function order(K, M, plan) {
    const ban = []; M.nodes.forEach((n) => { if (!plan.open[n.i] && !n.start) ban.push(n.i); });
    const P = prep(K, M, { ban }), s = copy(P.now), out = [];
    for (;;) {
      const R = reach(P, s, 400); let pick = -1, pv = -1;
      for (const i of R.list) { const v = (R.gain[i] + 1e-6) / R.cost[i]; if (v > pv) { pv = v; pick = i; } }
      if (pick < 0) break;
      const path = []; for (let v = pick; v >= 0 && !s.open[v]; v = R.prev[v]) path.push(v);
      for (const v of path.reverse()) { add(P, s, v); out.push(v); }
    }
    return out;
  }

  /* ---------- the settings both pages start from ----------
     The Daevanion Optimizer page and the planner's Stigma and Daevanion section must land on the same board, so what
     the search is handed by default lives here: the rounds per pool, the seed, and "maxed skill points". */
  const ROUNDS = { marchutan: 2400, ariel: 3000, stat: 2400 }; // a round is about 1 ms on one board, 4 ms on the four stat boards
  const SEED = 7;
  const POINTS_CAP = 10; // skill points take a skill to level 10; the rest comes from boards, gear and Arcana
  /* skill name -> the levels gear and Arcana lines add (the lookup's `gear[].skills` and `arcana[].skills`) */
  function extraLevels(gear, arcana) {
    const extra = {};
    for (const g of (gear || []).concat(arcana || [])) for (const k of (g && g.skills) || []) extra[k.name] = (extra[k.name] || 0) + (k.level || 0);
    return extra;
  }
  /* Skill points: a skill's level less this pool's nodes (that is `M.lv0`), less what gear and Arcana lines add, is
     what skill points (and anything the lookup does not list) gave it. With `on`, a skill short of level 10 from
     points is priced as if it had them, so the plan does not change when the points are spent. `M.lv00` keeps the
     levels as they are today, for the real Combat Power; `M.short` is how many point levels each skill lacks.
     Returns true when a level was moved. */
  function skillPoints(M, extra, on) {
    let moved = false;
    M.lv00 = Object.assign({}, M.lv0); M.short = {};
    for (const k in M.lv0) {
      const pts = Math.max(0, M.lv0[k] - ((extra && extra[k]) || 0)); M.short[k] = Math.max(0, POINTS_CAP - pts);
      if (on && M.short[k]) { M.lv0[k] += M.short[k]; moved = true; }
    }
    return moved;
  }
  /* The search at those settings, in slices so a page stays alive: `tick(ms)` works for about `ms` and returns true
     once it has finished; `result()` is the best board so far. Slicing does not change the answer. */
  function runner(K, M, budget, pool, o) {
    const S = search(K, M, budget, Object.assign({ seed: SEED }, o)), total = ROUNDS[pool] || 2400;
    let stalled = false, done = false;
    function tick(ms) {
      const t0 = Date.now(); let better = false;
      while (!stalled && S.result().rounds < total && (ms == null || Date.now() - t0 < ms)) { const before = S.result().rounds; better = S.step(60) || better; if (S.result().rounds === before) stalled = true; }
      if (stalled || S.result().rounds >= total) { const p = S.polish(ms == null ? null : ms); better = p.better || better; done = p.done; }
      return { done, better };
    }
    return { tick, result: S.result, total, S };
  }

  const api = { search, best, order, prep, grow, reach, treeOf, swapLink, treeBest, cp, score, rng, ROUNDS, SEED, POINTS_CAP, extraLevels, skillPoints, runner };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.A2DV = api;
})(typeof window !== 'undefined' ? window : globalThis);
