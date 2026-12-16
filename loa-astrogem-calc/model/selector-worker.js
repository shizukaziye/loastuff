/**
 * model/selector-worker.js — runs the Grader's epic-selector advice (model/selector.js)
 * off the main thread. Each base cost needs a cold DP solve (~9 s on a desktop), so
 * the six options take ~30 s; the worker reports each option as it finishes.
 *
 *   postMessage({ id, gems, axis, baseline, gpd, rb, samples, expectSig })
 *   -> { id, partial: optionResult, done, total }     (one per option, 6 total)
 *   -> { id, ok: true, results: ranked[], grid }        (last)
 *   -> { id, ok: false, error }
 *
 * Solvers are cached by (axis, baseline, gpd, rb, cost) — two parameter sets' worth —
 * so nudging the baseline back, or re-opening the same character, is instant.
 * grader.js terminates and recreates this worker when a new request arrives while an
 * old one is still running (a worker cannot be interrupted mid-solve).
 *
 * Deploy note: the ?v= pins below MUST match index.html's for astrogem.js, nested.js
 * and dp.js (tools/lint-pins.js checks them, as it does for dp-worker.js), and
 * grader.js's own new Worker("model/selector-worker.js?v=N") pin must bump whenever
 * this file, cut-engine.js or selector.js changes.
 */
importScripts("astrogem.js?v=62", "nested.js?v=54", "dp.js?v=59", "cut-engine.js?v=1", "selector.js?v=1");

var cache = [];          // [{ key, solver }], most-recently-used last
var CACHE_MAX = 6;

function solverFor(m, cost) {
  var S = self.AstrogemSelector;
  var key = [m.axis, m.baseline, m.gpd, m.rb ? 1 : 0, cost, (self.Astrogem && self.Astrogem.MODEL_SIG) || 0].join("|");
  for (var i = 0; i < cache.length; i++) {
    if (cache[i].key === key) {
      var hit = cache.splice(i, 1)[0];
      cache.push(hit);
      return hit.solver;
    }
  }
  var solver = S.makeSolver(cost, m);
  S.warmSolver(solver, cost);
  cache.push({ key: key, solver: solver });
  while (cache.length > CACHE_MAX) cache.shift();
  return solver;
}

self.onmessage = function (e) {
  var m = e.data || {};
  try {
    var mySig = (self.Astrogem && self.Astrogem.MODEL_SIG) || null;
    if (m.expectSig && mySig && m.expectSig !== mySig) {
      self.postMessage({ ok: false, error: "model-skew", id: m.id });
      return;
    }
    var S = self.AstrogemSelector;
    var grid = S.buildGrid(m.gems, m.axis);
    var results = [], total = S.COSTS.length * S.TYPES.length;
    S.COSTS.forEach(function (cost) {
      var solver = solverFor(m, cost);
      S.TYPES.forEach(function (type) {
        var r = S.evaluateOption(grid, solver, type, cost, m.samples);
        results.push(r);
        self.postMessage({ id: m.id, partial: r, done: results.length, total: total });
      });
    });
    self.postMessage({ id: m.id, ok: true, results: S.rank(results), grid: S.gridSummary(grid) });
  } catch (err) {
    self.postMessage({ ok: false, error: String((err && err.message) || err), id: m.id });
  }
};
