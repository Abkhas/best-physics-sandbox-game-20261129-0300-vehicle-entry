// physics.js — matter.js vehicle, tracks, stress and snap model for RIDGE RUNNER.
// World units: 1 m = 10 px. The vehicle is a matter.js car: a chassis body,
// two wheel bodies, an axle constraint and a spring constraint per wheel.
// A part carries a live load (green -> amber -> red); when load passes its
// breaking strength the part SNAPS, is named, and a fix hint is given.
(function (global) {
  'use strict';
  var U = global.RidgeUtil;
  var P = global.RidgeParts;

  var PX_PER_M = 10;
  var GRAVITY_Y = 1; // matter default

  // ---- tracks -------------------------------------------------------------
  // profile: [xM, yPx] control points, y negative = uphill. gaps: [x0m, x1m].
  // lip: {x, risePx} a launch lip just before a gap. drop: {x, depthPx} the
  // far side of a gap sits lower. seesaw: {x} a pinned plank. ramp: {x, hPx}.
  var TRACKS = [
    {
      id: 0, name: 'GREENHILLS', sub: 'Learn the ropes', budget: 400, par: 8, lengthM: 420, flagM: 410,
      profile: [[0, 0], [60, 0], [90, -25], [120, 0], [150, 5], [180, -8], [210, 0], [240, 0], [270, -15], [300, 0], [330, 0], [360, 0], [390, -5], [420, 0]],
      gaps: [[258, 268]], lip: { x: 252, risePx: 10 }, drop: { x: 268, depthPx: 0 },
      trial: { reach: 'Reach the flag', budget: 'Under $400', noBreak: 'No part breaks' }
    },
    {
      id: 1, name: 'TORQUE PASS', sub: 'Torque test', budget: 450, par: 9, lengthM: 380, flagM: 370,
      profile: [[0, 0], [50, 0], [80, -60], [110, -120], [140, -90], [170, -140], [200, -100], [230, -60], [260, -110], [300, -40], [340, 0], [380, 0]],
      gaps: [], seesaw: { x: 275 },
      trial: { reach: 'Reach the flag', budget: 'Under $450', noBreak: 'No part breaks' }
    },
    {
      id: 2, name: 'SKY JUMP', sub: 'Landing test', budget: 450, par: 9, lengthM: 400, flagM: 390,
      profile: [[0, 0], [60, 0], [90, -10], [120, 0], [150, -20], [200, 0], [230, 60], [280, 60], [320, 30], [360, 0], [400, 0]],
      gaps: [[196, 206]], lip: { x: 190, risePx: 18 }, drop: { x: 206, depthPx: 60 }, ramp: { x: 118, hPx: 26 },
      trial: { reach: 'Reach the flag', budget: 'Under $450', noBreak: 'No part breaks' }
    },
    {
      id: 3, name: 'SANDBOX', sub: 'Free build + stunts', budget: 600, par: 10, lengthM: 520, flagM: 500,
      profile: [[0, 0], [520, 0]],
      gaps: [], ramp: { x: 150, hPx: 30 }, barrier: { x: 320, hPx: 90 },
      trial: { reach: 'Hit the barrier', budget: 'Under $600', noBreak: 'No part breaks' }
    }
  ];

  function surfY(track, xM) {
    var pts = track.profile, x = xM;
    if (x <= pts[0][0]) return pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (x >= a[0] && x <= b[0]) {
        var t = (x - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * U.smooth(t);
      }
    }
    return pts[pts.length - 1][1];
  }

  function inGap(track, xM) {
    for (var i = 0; i < (track.gaps || []).length; i++) {
      if (xM >= track.gaps[i][0] && xM <= track.gaps[i][1]) return true;
    }
    return false;
  }

  // ---- vehicle ------------------------------------------------------------
  function buildVehicle(engine, spec, startX, startY) {
    var M = global.Matter;
    var ch = P.CHASSIS[spec.chassis], wh = P.WHEELS[spec.wheel], en = P.ENGINES[spec.engine], sp = P.SPRINGS[spec.spring];
    var massScale = 0.02;
    var chassis = M.Bodies.rectangle(startX, startY, 132, 30, {
      density: ch.mass * massScale / 100, friction: 0.4, frictionAir: 0.008,
      chamfer: { radius: 6 }, label: 'chassis'
    });
    // Wheels sit under the chassis, 44 px either side of centre.
    var wy = startY + 26;
    var wheelF = M.Bodies.circle(startX + 44, wy, wh.radius, {
      density: wh.mass * massScale / 100, friction: 0.9 * wh.grip, frictionAir: 0.005,
      restitution: 0.1, label: 'wheelF'
    });
    var wheelR = M.Bodies.circle(startX - 44, wy, wh.radius, {
      density: wh.mass * massScale / 100, friction: 0.9 * wh.grip, frictionAir: 0.005,
      restitution: 0.1, label: 'wheelR'
    });
    // Cargo crates ride on the chassis.
    var crates = [];
    for (var ci = 0; ci < (spec.cargo || 0); ci++) {
      var crate = M.Bodies.rectangle(startX - 20 + ci * 42, startY - 30, 36, 26, {
        density: P.CARGO.mass * massScale / 100, friction: 0.5, label: 'cargo' + ci
      });
      crates.push(crate);
    }
    var axleF = M.Constraint.create({
      bodyA: chassis, pointA: { x: 44, y: 12 }, bodyB: wheelF, pointB: { x: 0, y: 0 },
      stiffness: 1, length: 14, label: 'axleF'
    });
    var axleR = M.Constraint.create({
      bodyA: chassis, pointA: { x: -44, y: 12 }, bodyB: wheelR, pointB: { x: 0, y: 0 },
      stiffness: 1, length: 14, label: 'axleR'
    });
    var springF = M.Constraint.create({
      bodyA: chassis, pointA: { x: 44, y: -8 }, bodyB: wheelF, pointB: { x: 0, y: 0 },
      stiffness: 0.15, damping: 0.8, length: 34, label: 'springF'
    });
    var springR = M.Constraint.create({
      bodyA: chassis, pointA: { x: -44, y: -8 }, bodyB: wheelR, pointB: { x: 0, y: 0 },
      stiffness: 0.15, damping: 0.8, length: 34, label: 'springR'
    });
    var cargoWelds = crates.map(function (crate, i) {
      return M.Constraint.create({
        bodyA: chassis, pointA: { x: -20 + i * 42, y: -14 }, bodyB: crate, pointB: { x: 0, y: 12 },
        stiffness: 0.9, length: 4, label: 'cargoWeld' + i
      });
    });
    var parts = {
      chassis: chassis, wheelF: wheelF, wheelR: wheelR, crates: crates,
      axleF: axleF, axleR: axleR, springF: springF, springR: springR, cargoWelds: cargoWelds
    };
    M.Composite.add(engine.world, [chassis, wheelF, wheelR].concat(crates, [axleF, axleR, springF, springR], cargoWelds));
    return parts;
  }

  // ---- world --------------------------------------------------------------
  function createWorld(track, spec, seed) {
    var M = global.Matter;
    var engine = M.Engine.create({ gravity: { x: 0, y: GRAVITY_Y } });
    var rnd = U.mulberry32(seed || 7);
    var bodies = [];
    // Ground segments every 4 m, skipping gaps; the far side of a gap with a
    // drop sits lower.
    var stepM = 4;
    for (var x = 0; x < track.lengthM; x += stepM) {
      if (inGap(track, x + stepM / 2)) continue;
      var y0 = surfY(track, x), y1 = surfY(track, x + stepM);
      if (track.drop && x >= track.drop.x) { y0 += track.drop.depthPx; y1 += track.drop.depthPx; }
      var cx = (x + stepM / 2) * PX_PER_M, cy = (y0 + y1) / 2 + 60;
      var len = Math.hypot(stepM * PX_PER_M, y1 - y0);
      var ang = Math.atan2(y1 - y0, stepM * PX_PER_M);
      var seg = M.Bodies.rectangle(cx, cy, len + 2, 120, {
        isStatic: true, angle: ang, friction: 0.85, label: 'ground'
      });
      bodies.push(seg);
    }
    // Start pad (flat, grippy) and a backstop so the vehicle cannot roll off.
    bodies.push(M.Bodies.rectangle(-40, -40, 80, 400, { isStatic: true, label: 'backstop' }));
    // Lip: a short upward wedge before a gap.
    if (track.lip) {
      var lx = track.lip.x * PX_PER_M;
      bodies.push(M.Bodies.rectangle(lx, surfY(track, track.lip.x) - 4, 60, 10, {
        isStatic: true, angle: -0.22, friction: 0.9, label: 'lip'
      }));
    }
    if (track.ramp) {
      var rx = track.ramp.x * PX_PER_M;
      bodies.push(M.Bodies.rectangle(rx, surfY(track, track.ramp.x) - track.ramp.hPx / 2, 120, 12, {
        isStatic: true, angle: -0.35, friction: 0.9, label: 'ramp'
      }));
    }
    // Seesaw: a plank pinned at its centre.
    var seesaw = null;
    if (track.seesaw) {
      var sx = track.seesaw.x * PX_PER_M, sy = surfY(track, track.seesaw.x);
      seesaw = M.Bodies.rectangle(sx, sy - 8, 150, 10, { density: 0.01, friction: 0.8, label: 'seesaw' });
      var pin = M.Constraint.create({
        pointA: { x: sx, y: sy }, bodyB: seesaw, pointB: { x: 0, y: 0 },
        stiffness: 1, length: 0, label: 'seesawPin'
      });
      bodies.push(seesaw, pin);
    }
    // Crash barrier (sandbox): a tall static wall.
    if (track.barrier) {
      var bx = track.barrier.x * PX_PER_M;
      bodies.push(M.Bodies.rectangle(bx, surfY(track, track.barrier.x) - track.barrier.hPx / 2, 16, track.barrier.hPx, {
        isStatic: true, friction: 0.6, label: 'barrier'
      }));
    }
    M.Composite.add(engine.world, bodies);
    // Scenery (seeded): clouds, bushes, rocks, distant hills.
    var scenery = { clouds: [], bushes: [], rocks: [] };
    for (var i = 0; i < 14; i++) {
      scenery.clouds.push({ x: rnd() * track.lengthM * PX_PER_M, y: 40 + rnd() * 120, s: 0.7 + rnd() * 0.9 });
    }
    for (var b = 0; b < 26; b++) {
      var bxm = rnd() * track.lengthM;
      if (inGap(track, bxm)) continue;
      scenery.bushes.push({ x: bxm * PX_PER_M, y: surfY(track, bxm), s: 0.7 + rnd() * 0.8, kind: (rnd() * 3) | 0 });
    }
    for (var r = 0; r < 20; r++) {
      var rxm = rnd() * track.lengthM;
      if (inGap(track, rxm)) continue;
      scenery.rocks.push({ x: rxm * PX_PER_M, y: surfY(track, rxm), s: 0.5 + rnd() * 1.1 });
    }
    // Vehicle at the start line.
    var startX = 30 * PX_PER_M, startY = surfY(track, 30) - 60;
    var parts = buildVehicle(engine, spec, startX, startY);
    var state = {
      engine: engine, track: track, spec: spec, parts: parts, scenery: scenery,
      time: 0, fuel: 100, damage: 0, distanceM: 0, maxSpeedKmh: 0,
      result: null, resultAt: 0, breaks: [], airborne: 0,
      loads: { axleFront: 0, axleRear: 0, springFront: 0, springRear: 0, chassis: 0, wheelFront: 0, wheelRear: 0, engine: 0, cargo: 0 },
      peakLoads: { axleFront: 0, axleRear: 0, springFront: 0, springRear: 0, chassis: 0, wheelFront: 0, wheelRear: 0, engine: 0, cargo: 0 },
      snapped: {}, shock: { wheelF: 0, wheelR: 0, chassis: 0 },
      wheelSpin: 0, shake: 0, flash: 0, dust: [], debris: [], floating: []
    };
    // Collision shocks: a hard hit loads the parts near it.
    M.Events.on(engine, 'collisionStart', function (ev) {
      for (var i = 0; i < ev.pairs.length; i++) {
        var pair = ev.pairs[i], a = pair.bodyA, b = pair.bodyB;
        var veh = [parts.chassis, parts.wheelF, parts.wheelR].concat(parts.crates);
        var hitVeh = veh.indexOf(a) >= 0 ? a : (veh.indexOf(b) >= 0 ? b : null);
        if (!hitVeh) continue;
        var other = hitVeh === a ? b : a;
        if (other.label === 'ground' || other.label === 'barrier' || other.label === 'lip' || other.label === 'ramp' || other.label === 'seesaw') {
          var rel = Math.abs(a.velocity.x - b.velocity.x) + Math.abs(a.velocity.y - b.velocity.y);
          var depth = pair.collision ? pair.collision.depth || 0 : 0;
          var shock = rel * 0.25 * (1 + depth * 0.12);
          if (hitVeh === parts.wheelF) state.shock.wheelF = Math.max(state.shock.wheelF, shock);
          else if (hitVeh === parts.wheelR) state.shock.wheelR = Math.max(state.shock.wheelR, shock);
          else state.shock.chassis = Math.max(state.shock.chassis, shock);
        }
      }
    });
    return state;
  }

  function constraintStretch(c) {
    if (!c.bodyA || !c.bodyB) return 0;
    // Rotate each attach point by its body's angle (matter.js stores the
    // points body-local; ignoring rotation inflates stretch when the
    // chassis pitches, and false-snaps the springs on every landing).
    function wp(body, pt) {
      var a = body.angle, x = pt ? pt.x : 0, y = pt ? pt.y : 0;
      return { x: body.position.x + x * Math.cos(a) - y * Math.sin(a), y: body.position.y + x * Math.sin(a) + y * Math.cos(a) };
    }
    var A = wp(c.bodyA, c.pointA), B = wp(c.bodyB, c.pointB);
    var d = Math.hypot(B.x - A.x, B.y - A.y);
    return (d - c.length) / Math.max(c.length, 1);
  }

  function snapPart(state, key, label, hint) {
    var M = global.Matter;
    if (state.snapped[key]) return;
    state.snapped[key] = true;
    var peak = Math.round(state.peakLoads[key] || 100);
    state.breaks.push({ part: key, label: label, peakLoad: peak, time: state.time, hint: hint });
    var p = state.parts;
    // Detach the part so the break is visible in the world.
    if (key === 'axleRear') { M.Composite.remove(state.engine.world, p.axleR); M.Composite.remove(state.engine.world, p.springR); }
    if (key === 'axleFront') { M.Composite.remove(state.engine.world, p.axleF); M.Composite.remove(state.engine.world, p.springF); }
    if (key === 'springRear') { M.Composite.remove(state.engine.world, p.springR); }
    if (key === 'springFront') { M.Composite.remove(state.engine.world, p.springF); }
    if (key === 'wheelRear') { M.Composite.remove(state.engine.world, p.axleR); M.Composite.remove(state.engine.world, p.springR); }
    if (key === 'wheelFront') { M.Composite.remove(state.engine.world, p.axleF); M.Composite.remove(state.engine.world, p.springF); }
    if (key === 'cargo' && p.crates.length) {
      var crate = p.crates[p.crates.length - 1];
      p.crates.pop();
      var weld = p.cargoWelds.pop();
      if (weld) M.Composite.remove(state.engine.world, weld);
      M.Body.setVelocity(crate, { x: p.chassis.velocity.x + 2, y: -3 });
      M.Body.setAngularVelocity(crate, 0.4);
    }
    if (key === 'engine') { state.engineDead = true; }
    if (key === 'chassis') { state.chassisCracked = true; }
    // Effects: debris + dust + shake + flash at the break point.
    var at = partAnchor(state, key);
    state.shake = 6; state.flash = 2;
    for (var i = 0; i < 14; i++) {
      state.debris.push({ x: at.x, y: at.y, vx: (Math.random() - 0.5) * 9, vy: -2 - Math.random() * 5, r: 2 + Math.random() * 4, life: 1 });
    }
    state.floating.push({ text: label + ' SNAPPED', x: at.x, y: at.y - 70 - state.floating.length * 32, life: 1.4, color: '#e5484d' });
  }

  function partAnchor(state, key) {
    var p = state.parts;
    if (key === 'axleRear' || key === 'springRear' || key === 'wheelRear') return { x: p.wheelR.position.x, y: p.wheelR.position.y };
    if (key === 'axleFront' || key === 'springFront' || key === 'wheelFront') return { x: p.wheelF.position.x, y: p.wheelF.position.y };
    if (key === 'cargo' && p.crates.length) return { x: p.crates[0].position.x, y: p.crates[0].position.y };
    return { x: p.chassis.position.x, y: p.chassis.position.y };
  }

  function stepWorld(state, input, dt) {
    var M = global.Matter;
    if (state.result) { M.Engine.update(state.engine, dt * 1000); return; }
    state.time += dt;
    var spec = state.spec, p = state.parts;
    var ch = P.CHASSIS[spec.chassis], wh = P.WHEELS[spec.wheel], en = P.ENGINES[spec.engine], sp = P.SPRINGS[spec.spring];
    var speedKmh = Math.abs(p.chassis.velocity.x) * 21.6; // px/step -> km/h (10 px/m, 60 steps/s)
    state.maxSpeedKmh = Math.max(state.maxSpeedKmh, speedKmh);
    state.distanceM = Math.max(0, (p.chassis.position.x / PX_PER_M) - 30);
    // Drive: set the wheel angular velocity DIRECTLY to the target each step.
    // (A lerped approach loses to ground friction — the friction impulse zeroes
    // the wheel spin faster than a 0.09/step lerp restores it, and the car
    // crawls at ~5 km/h. Direct set holds the spin and the car cruises.)
    var targetW = 0;
    if (input.throttle > 0 && state.fuel > 0 && !state.engineDead) {
      targetW = 0.075 * en.power * input.throttle;
      state.fuel = Math.max(0, state.fuel - dt * (1.2 + en.power * 0.6) * input.throttle);
      if (!state.snapped.wheelRear) M.Body.setAngularVelocity(p.wheelR, targetW);
      if (!state.snapped.wheelFront) M.Body.setAngularVelocity(p.wheelF, targetW * 0.7);
    }
    if (input.brake > 0) {
      M.Body.setAngularVelocity(p.wheelR, p.wheelR.angularVelocity * 0.85);
      M.Body.setAngularVelocity(p.wheelF, p.wheelF.angularVelocity * 0.85);
      M.Body.setVelocity(p.chassis, { x: p.chassis.velocity.x * (1 - 0.08 * input.brake), y: p.chassis.velocity.y });
    }
    // Angular damper: keep the chassis from tumbling on landings (the
    // vehicle pitches, it never cartwheels — a flip is a reset, not a snap
    // cascade). Without this, one hard landing spins the chassis and every
    // constraint stretches to 2x and snaps at once.
    M.Body.setAngularVelocity(p.chassis, p.chassis.angularVelocity * 0.92);
    // Airborne tracking (for landing shocks).
    var grounded = state.shock.wheelF > 0.2 || state.shock.wheelR > 0.2;
    if (!grounded) state.airborne += dt; else state.airborne = 0;
    // Per-part loads: base from speed + slope, plus shocks.
    var slope = Math.abs(p.chassis.angle);
    var base = 6 + speedKmh * 0.32 + slope * 26 + (input.throttle > 0 ? 5 : 0);
    var L = state.loads;
    L.axleRear = U.clamp(base + state.shock.wheelR * 18 + (state.airborne > 0.4 ? 8 : 0), 0, 220);
    L.axleFront = U.clamp(base * 0.85 + state.shock.wheelF * 18, 0, 220);
    L.springRear = U.clamp(base * 0.9 + Math.abs(constraintStretch(p.springR)) * 70 + state.shock.wheelR * 8, 0, 220);
    L.springFront = U.clamp(base * 0.8 + Math.abs(constraintStretch(p.springF)) * 70 + state.shock.wheelF * 8, 0, 220);
    L.chassis = U.clamp(base * 0.7 + state.shock.chassis * 14 + Math.abs(p.chassis.angularVelocity) * 50, 0, 220);
    L.wheelRear = U.clamp(base * 0.8 + state.shock.wheelR * 12, 0, 220);
    L.wheelFront = U.clamp(base * 0.7 + state.shock.wheelF * 12, 0, 220);
    L.engine = U.clamp((input.throttle > 0 ? 22 + speedKmh * 0.3 : 4) + (state.engineDead ? 0 : 0), 0, 220);
    L.cargo = U.clamp(base * 0.6 + state.shock.chassis * 8, 0, 220);
    Object.keys(L).forEach(function (k) { state.peakLoads[k] = Math.max(state.peakLoads[k], L[k]); });
    // Decay shocks.
    state.shock.wheelF *= 0.90; state.shock.wheelR *= 0.90; state.shock.chassis *= 0.90;
    state.shake *= 0.88; if (state.flash > 0) state.flash--;
    // Snap checks (only while driving). Axles are chassis material, so they
    // break at the CHASSIS strength (steel 160), not the wheel's (large 90).
    if (!state.snapped.axleRear && L.axleRear >= ch.strength) snapPart(state, 'axleRear', 'AXLE 3', P.FIX_HINTS.axleRear);
    if (!state.snapped.axleFront && L.axleFront >= ch.strength) snapPart(state, 'axleFront', 'AXLE 1', P.FIX_HINTS.axleFront);
    if (!state.snapped.springRear && L.springRear >= sp.strength) snapPart(state, 'springRear', 'SPRING R', P.FIX_HINTS.springRear);
    if (!state.snapped.springFront && L.springFront >= sp.strength) snapPart(state, 'springFront', 'SPRING F', P.FIX_HINTS.springFront);
    if (!state.snapped.chassis && L.chassis >= ch.strength) snapPart(state, 'chassis', 'CHASSIS', P.FIX_HINTS.chassis);
    if (!state.snapped.wheelRear && L.wheelRear >= wh.strength * 1.25) snapPart(state, 'wheelRear', 'WHEEL R', P.FIX_HINTS.wheelRear);
    if (!state.snapped.wheelFront && L.wheelFront >= wh.strength * 1.25) snapPart(state, 'wheelFront', 'WHEEL F', P.FIX_HINTS.wheelFront);
    if (!state.snapped.engine && L.engine >= en.strength) snapPart(state, 'engine', 'ENGINE', P.FIX_HINTS.engine);
    if (p.crates.length && !state.snapped.cargo && L.cargo >= P.CARGO.strength) snapPart(state, 'cargo', 'CARGO', P.FIX_HINTS.cargo);
    // Damage from shocks.
    state.damage = U.clamp(state.damage + (state.shock.chassis * 0.9 + state.shock.wheelF * 0.4 + state.shock.wheelR * 0.4) * dt * 2, 0, 100);
    // Dust at the wheels when driving on ground.
    if (input.throttle > 0.3 && grounded && Math.random() < 0.5) {
      state.dust.push({ x: p.wheelR.position.x - 10, y: p.wheelR.position.y + 16, vx: -1 - Math.random() * 2, vy: -0.5 - Math.random(), r: 3 + Math.random() * 5, life: 0.8 });
    }
    // Effects update.
    state.dust = state.dust.filter(function (d) { d.x += d.vx; d.y += d.vy; d.life -= dt; return d.life > 0; });
    state.debris = state.debris.filter(function (d) { d.x += d.vx; d.y += d.vy; d.vy += 0.35; d.life -= dt * 1.4; return d.life > 0; });
    state.floating = state.floating.filter(function (f) { f.y -= 0.6; f.life -= dt; return f.life > 0; });
    state.wheelSpin += (p.wheelR.angularVelocity + p.wheelF.angularVelocity) * 0.5 * dt * 8;
    // End conditions.
    if (state.distanceM >= state.track.flagM) { state.result = 'REACHED'; state.resultAt = state.time; }
    else if (state.fuel <= 0 && speedKmh < 2) { state.result = 'OUT OF FUEL'; state.resultAt = state.time; }
    else if (state.damage >= 100) { state.result = 'WRECKED'; state.resultAt = state.time; }
    else if (state.breaks.length >= 2 && speedKmh < 2) { state.result = 'BROKEN'; state.resultAt = state.time; }
    else if (state.time > 120) { state.result = 'TIME UP'; state.resultAt = state.time; }
    M.Engine.update(state.engine, dt * 1000);
  }

  global.RidgePhysics = {
    PX_PER_M, TRACKS, surfY, inGap, createWorld, stepWorld, snapPart, partAnchor
  };
})(typeof window !== 'undefined' ? window : globalThis);
