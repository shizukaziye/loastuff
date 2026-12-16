/**
 * tools/lib/cut-engine.js — moved to model/cut-engine.js (2026-12-16) so the
 * browser can load it too (the Grader's epic-selector advice). Re-exported here so
 * the study tools' require("./lib/cut-engine.js") keeps working.
 */
"use strict";
module.exports = require("../../model/cut-engine.js");
