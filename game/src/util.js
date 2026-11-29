// util.js — small shared helpers for RIDGE RUNNER.
// Seeded RNG (mulberry32) so staged captures are deterministic: the same
// seed always draws the same scenery. Simulation randomness goes through
// here; visual/audio effects may use Math.random (never simulation).
(function (global) {
  'use strict';

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  // Load colour: green -> amber -> red as load 0..100 rises.
  function loadColor(load) {
    if (load < 55) return '#3fae5a';
    if (load < 80) return '#e8a13a';
    return '#e5484d';
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  // Round a number for display (1 decimal).
  function r1(v) { return Math.round(v * 10) / 10; }

  global.RidgeUtil = { mulberry32, clamp, lerp, smooth, loadColor, fmtTime, r1 };
})(typeof window !== 'undefined' ? window : globalThis);
