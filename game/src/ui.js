// ui.js — state machine, input, trial card and autopilot for RIDGE RUNNER.
// States: TITLE -> GARAGE -> DRIVE -> REPORT (after a break) / GOAL.
// The autopilot drives a fixed throttle schedule so staged captures and the
// verification drive are deterministic.
(function (global) {
  'use strict';
  var U = global.RidgeUtil;
  var P = global.RidgeParts;

  var SCREENS = { TITLE: 'title', GARAGE: 'garage', DRIVE: 'drive', REPORT: 'report', GOAL: 'goal' };

  function defaultSpec() {
    return { chassis: 'wood', wheel: 'large', engine: 'weak', spring: 'soft', cargo: 0, armour: 0 };
  }

  function createUI() {
    return {
      screen: SCREENS.TITLE,
      trackIndex: 0,
      track: global.RidgePhysics.TRACKS[0],
      spec: defaultSpec(),
      keys: {},
      mouse: { x: 0, y: 0, down: false, clicked: false },
      autopilot: false,
      autopilotPlan: null,
      message: null
    };
  }

  // Autopilot: hold a target speed, brake before the gap lip, floor it over it.
  function autopilotInput(ui, world, dt) {
    var input = { throttle: 0, brake: 0 };
    if (!world || world.result) return input;
    var speed = Math.abs(world.parts.chassis.velocity.x) * 21.6; // px/step -> km/h
    var xM = world.parts.chassis.position.x / 10;
    var track = world.track;
    var target = 34; // cruise speed (km/h) — fast enough to clear the gap lip, slow enough to land soft
    // Slow for climbs (steep uphill ahead).
    var ahead = global.RidgePhysics.surfY(track, xM + 20) - global.RidgePhysics.surfY(track, xM);
    if (ahead < -25) target = 26;
    // Brake before a gap lip; cross it at cruise speed (no boost — flooring
    // it to 60+ km/h launches the car and the landing snaps the springs).
    if (track.lip) {
      var dLip = track.lip.x - xM;
      if (dLip > 0 && dLip < 18) target = 30;
    }
    if (track.ramp) {
      var dRamp = track.ramp.x - xM;
      if (dRamp > -4 && dRamp < 8) { input.throttle = 1; return input; }
    }
    if (speed < target) input.throttle = 0.75;
    else if (speed > target + 4) input.brake = 1;
    else input.throttle = 0.35;
    return input;
  }

  function keyInput(ui) {
    var k = ui.keys;
    return {
      throttle: (k['ArrowUp'] || k['KeyW']) ? 1 : 0,
      brake: (k['ArrowDown'] || k['KeyS']) ? 1 : 0
    };
  }

  // Garage clicks: part buttons are laid out in render-hud.js drawGarage.
  // Recompute the same layout here to hit-test clicks.
  function garageClick(ui, x, y) {
    var W = 1280, H = 800;
    var cats = [
      ['CHASSIS', ['wood', 'steel', 'aluminium'], 'chassis'],
      ['WHEEL', ['small', 'large', 'spiked'], 'wheel'],
      ['ENGINE', ['weak', 'strong'], 'engine'],
      ['SPRING', ['soft', 'stiff'], 'spring'],
      ['CARGO', ['0', '1', '2'], 'cargo'],
      ['ARMOUR', ['0', '1', '2'], 'armour']
    ];
    var bw = 196, bh = 118, gap = 12;
    var x0 = (W - (cats.length * bw + (cats.length - 1) * gap)) / 2, y0 = H - bh - 16;
    for (var i = 0; i < cats.length; i++) {
      var bx = x0 + i * (bw + gap);
      if (x >= bx && x <= bx + bw && y >= y0 && y <= y0 + bh) {
        for (var j = 0; j < cats[i][1].length; j++) {
          var oy = y0 + 46 + j * 26;
          if (y >= oy - 13 && y <= oy + 13) {
            var key = cats[i][2], val = cats[i][1][j];
            if (key === 'cargo' || key === 'armour') ui.spec[key] = +val;
            else ui.spec[key] = val;
            return true;
          }
        }
      }
    }
    // DRIVE button (moved below the HUD top bar with the summary).
    if (x >= W - 232 && x <= W - 12 && y >= 74 && y <= 138) {
      if (P.totals(ui.spec).cost <= ui.track.budget) return 'drive';
    }
    return false;
  }

  function starsFor(world) {
    if (world.result !== 'REACHED') return world.distanceM > 50 ? 1 : 0;
    var tot = P.totals(world.spec);
    return (world.breaks.length === 0 && tot.cost <= world.track.budget) ? 3 : 2;
  }

  global.RidgeUI = { SCREENS, defaultSpec, createUI, autopilotInput, keyInput, garageClick, starsFor };
})(typeof window !== 'undefined' ? window : globalThis);
