// main.js — bootstrap, game loop, screen flow and the staging API for RIDGE RUNNER.
// Fixed-timestep physics (1/60), a camera that follows the vehicle, and a
// window.__ridge hook the capture script uses to stage shots and run the
// verification drive.
(function () {
  'use strict';
  var U = window.RidgeUtil, P = window.RidgeParts;
  var Phys = window.RidgePhysics, R = window.RidgeRender, HUD = window.RidgeRenderHUD;
  var UI = window.RidgeUI, Snd = window.RidgeSound;

  var W = 1280, H = 800, DT = 1 / 60;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var ui = UI.createUI();
  var world = null;
  var cam = { x: 0, y: 0 };
  var acc = 0, lastT = 0, endTimer = 0, lastBreaks = 0;
  var staged = null; // shot name when a staged scene is frozen

  function newWorld(trackIndex, spec) {
    var track = Phys.TRACKS[trackIndex];
    ui.trackIndex = trackIndex;
    ui.track = track;
    world = Phys.createWorld(track, spec, 7 + trackIndex * 13);
    // The seesaw body is drawn by the renderer.
    var M = window.Matter;
    world.seesawBody = null;
    M.Composite.allBodies(world.engine.world).forEach(function (b) {
      if (b.label === 'seesaw') world.seesawBody = b;
    });
    cam.x = 0; cam.y = 0;
    cam.zoom = 1; cam.zx = W / 2; cam.zy = H / 2;
    lastBreaks = 0; endTimer = 0;
    return world;
  }

  function currentInput() {
    if (ui.autopilot && world && !world.result) return UI.autopilotInput(ui, world, DT);
    return UI.keyInput(ui);
  }

  function step(dt) {
    if (!world) return;
    if (ui.screen !== 'drive' && ui.screen !== 'report') return;
    var input = currentInput();
    Phys.stepWorld(world, input, dt);
    // Sounds.
    var spd = HUD.speedKmh(world);
    Snd.engine(spd, input.throttle);
    if (world.breaks.length > lastBreaks) { Snd.snap(); lastBreaks = world.breaks.length; }
    if (world.result === 'REACHED' && endTimer === 0) Snd.chime();
    // Camera follows the vehicle.
    var vx = world.parts.chassis.position.x, vy = world.parts.chassis.position.y;
    var tx = U.clamp(vx - 420, 0, Math.max(0, world.track.lengthM * 10 - W));
    var ty = U.clamp(vy - 470, -260, 120);
    cam.x += (tx - cam.x) * 0.12;
    cam.y += (ty - cam.y) * 0.12;
    // End flow: a moment after the result, show the end screen.
    if (world.result) {
      endTimer += dt;
      if (endTimer > 1.1) {
        ui.screen = (world.result === 'BROKEN' || world.result === 'WRECKED') ? 'report' : 'goal';
      }
    }
  }

  function render() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (!world) {
      R.drawSky(ctx, cam, 7);
      HUD.drawTitle(ctx, ui);
      ctx.restore();
      return;
    }
    // Sky fills the canvas untransformed (background).
    R.drawSky(ctx, cam, 7);
    // World (ground + vehicle), zoomed about a focal point for the cover.
    var shx = world.shake ? (Math.random() - 0.5) * world.shake : 0;
    var shy = world.shake ? (Math.random() - 0.5) * world.shake : 0;
    ctx.save();
    var zoom = cam.zoom || 1;
    var zx = cam.zx != null ? cam.zx : W / 2, zy = cam.zy != null ? cam.zy : H / 2;
    ctx.translate(zx, zy); ctx.scale(zoom, zoom); ctx.translate(-zx, -zy);
    ctx.translate(shx, shy);
    R.drawGround(ctx, world, cam);
    R.drawVehicle(ctx, world, cam);
    ctx.restore();
    // Impact flash.
    if (world.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (world.flash * 0.22) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (ui.screen === 'title') { HUD.drawTitle(ctx, ui); ctx.restore(); return; }
    if (ui.screen === 'garage') {
      HUD.drawHUD(ctx, world, ui);
      HUD.drawGarage(ctx, ui);
      ctx.restore();
      return;
    }
    HUD.drawHUD(ctx, world, ui);
    if (ui.screen === 'report' || staged === 'cover') {
      HUD.drawBreakReport(ctx, world, staged === 'cover');
    }
    if (ui.screen === 'goal') HUD.drawEnd(ctx, world, ui);
    ctx.restore();
  }

  function loop(t) {
    requestAnimationFrame(loop);
    var now = t / 1000;
    if (!lastT) lastT = now;
    var frame = Math.min(0.1, now - lastT);
    lastT = now;
    acc += frame;
    var n = 0;
    while (acc >= DT && n < 5) { step(DT); acc -= DT; n++; }
    render();
  }

  // ---- input ---------------------------------------------------------------
  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    ui.keys[e.code] = true;
    Snd.resume();
    if (e.code === 'Enter') {
      if (ui.screen === 'title') { ui.screen = 'garage'; newWorld(ui.trackIndex, ui.spec); Snd.click(); }
      else if (ui.screen === 'garage') { startDrive(); }
      else if (ui.screen === 'goal') { nextTrack(); }
    }
    if (e.code === 'KeyR') {
      if (ui.screen === 'report' || ui.screen === 'goal' || ui.screen === 'drive') { ui.screen = 'garage'; newWorld(ui.trackIndex, ui.spec); }
    }
    if (e.code === 'KeyT') {
      if (ui.screen === 'report' || ui.screen === 'goal') { startDrive(); }
    }
    if (ui.screen === 'garage' || ui.screen === 'title') {
      if (e.code === 'Digit1') { ui.trackIndex = 0; ui.track = Phys.TRACKS[0]; newWorld(0, ui.spec); }
      if (e.code === 'Digit2') { ui.trackIndex = 1; ui.track = Phys.TRACKS[1]; newWorld(1, ui.spec); }
      if (e.code === 'Digit3') { ui.trackIndex = 2; ui.track = Phys.TRACKS[2]; newWorld(2, ui.spec); }
      if (e.code === 'Digit4') { ui.trackIndex = 3; ui.track = Phys.TRACKS[3]; newWorld(3, ui.spec); }
    }
  });
  window.addEventListener('keyup', function (e) { ui.keys[e.code] = false; });

  canvas.addEventListener('mousedown', function (e) {
    Snd.resume();
    var r = canvas.getBoundingClientRect();
    var x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
    if (ui.screen === 'title') { ui.screen = 'garage'; newWorld(ui.trackIndex, ui.spec); return; }
    if (ui.screen === 'garage') {
      var hit = UI.garageClick(ui, x, y);
      if (hit === 'drive') startDrive();
      else if (hit) Snd.click();
      return;
    }
    if (ui.screen === 'goal' || ui.screen === 'report') { ui.screen = 'garage'; newWorld(ui.trackIndex, ui.spec); }
  });

  function startDrive() {
    if (P.totals(ui.spec).cost > ui.track.budget) return;
    newWorld(ui.trackIndex, ui.spec);
    ui.screen = 'drive';
    staged = null;
    Snd.click();
  }

  function nextTrack() {
    ui.trackIndex = (ui.trackIndex + 1) % Phys.TRACKS.length;
    ui.track = Phys.TRACKS[ui.trackIndex];
    ui.screen = 'garage';
    newWorld(ui.trackIndex, ui.spec);
  }

  // ---- staging API (capture + verification drive) --------------------------
  function snapshot() {
    if (!world) return { screen: ui.screen, ready: false };
    var tot = P.totals(world.spec);
    return {
      screen: ui.screen, ready: true, result: world.result, resultAt: world.resultAt,
      distanceM: Math.round(world.distanceM), time: +world.time.toFixed(1),
      maxSpeedKmh: Math.round(world.maxSpeedKmh), fuel: Math.round(world.fuel),
      damage: Math.round(world.damage), breaks: world.breaks.map(function (b) { return { part: b.part, label: b.label, peakLoad: b.peakLoad, time: +b.time.toFixed(1), hint: b.hint }; }),
      partsUsed: tot.parts, cost: tot.cost, stars: UI.starsFor(world),
      speedKmh: Math.round(HUD.speedKmh(world))
    };
  }

  function stageCover() {
    var spec = { chassis: 'steel', wheel: 'large', engine: 'strong', spring: 'stiff', cargo: 1, armour: 0 };
    ui.spec = spec;
    newWorld(0, spec);
    ui.screen = 'drive';
    staged = 'cover';
    var M = window.Matter;
    var gapXM = 263, gy = Phys.surfY(world.track, gapXM);
    // Place the vehicle mid-air over the gap, moving at 42 km/h.
    M.Body.setPosition(world.parts.chassis, { x: gapXM * 10, y: gy - 130 });
    M.Body.setVelocity(world.parts.chassis, { x: 1.94, y: 0.4 });
    M.Body.setPosition(world.parts.wheelF, { x: gapXM * 10 + 44, y: gy - 100 });
    M.Body.setPosition(world.parts.wheelR, { x: gapXM * 10 - 44, y: gy - 100 });
    M.Body.setVelocity(world.parts.wheelF, { x: 1.94, y: 0.4 });
    M.Body.setVelocity(world.parts.wheelR, { x: 1.94, y: 0.4 });
    world.fuel = 60;
    world.time = 3.2;
    world.distanceM = 233;
    // The other parts carry plausible live loads so the panel reads alive.
    world.loads.axleFront = 34; world.loads.springFront = 28;
    world.loads.chassis = 41; world.loads.engine = 55;
    world.peakLoads.axleFront = 34; world.peakLoads.springFront = 28;
    world.peakLoads.chassis = 41; world.peakLoads.engine = 55;
    // The rear axle just snapped at 142% load; the rear spring tore too.
    world.peakLoads.axleRear = 142; world.peakLoads.springRear = 118;
    world.loads.axleRear = 142; world.loads.springRear = 118;
    Phys.snapPart(world, 'axleRear', 'AXLE 3', P.FIX_HINTS.axleRear);
    Phys.snapPart(world, 'springRear', 'SPRING R', P.FIX_HINTS.springRear);
    // Detached rear wheel: visibly separated from the chassis, on the ground.
    M.Body.setPosition(world.parts.wheelR, { x: gapXM * 10 - 115, y: gy - 28 });
    M.Body.setAngle(world.parts.wheelR, 0.5);
    // Dust burst under the wheels.
    for (var i = 0; i < 12; i++) {
      world.dust.push({ x: world.parts.wheelR.position.x - 20 + i * 4, y: world.parts.wheelR.position.y + 20, vx: -1 - Math.random() * 2, vy: -0.5 - Math.random(), r: 4 + Math.random() * 5, life: 0.8 });
    }
    cam.x = U.clamp(gapXM * 10 - 520, 0, world.track.lengthM * 10 - W);
    cam.y = (gy - 130) - 350; // vehicle sits ~350 px down the frame, sky above
    cam.zoom = 1.7; cam.zx = 520; cam.zy = 350; // zoom about the vehicle
    world._frozen = true;
  }

  function stageBuild() {
    ui.spec = { chassis: 'steel', wheel: 'large', engine: 'weak', spring: 'soft', cargo: 1, armour: 0 };
    newWorld(0, ui.spec);
    ui.screen = 'garage';
    staged = 'build';
    cam.x = 0; cam.y = -400; // vehicle parked at the start, in frame
    world._frozen = true;
  }

  function stageTest() {
    var spec = { chassis: 'steel', wheel: 'large', engine: 'strong', spring: 'stiff', cargo: 0, armour: 0 };
    ui.spec = spec;
    newWorld(1, spec);
    ui.screen = 'drive';
    staged = 'test';
    ui.autopilot = true;
    // Fast-forward the autopilot until the vehicle is on the steep climb.
    var guard = 0;
    while (world.distanceM < 95 && !world.result && guard < 60 * 45) {
      var input = UI.autopilotInput(ui, world, DT);
      Phys.stepWorld(world, input, DT);
      guard++;
    }
    ui.autopilot = false;
    world._frozen = true;
    var vx = world.parts.chassis.position.x, vy = world.parts.chassis.position.y;
    cam.x = U.clamp(vx - 520, 0, world.track.lengthM * 10 - W);
    cam.y = U.clamp(vy - 470, -260, 120);
  }

  function stageSandbox() {
    var spec = { chassis: 'steel', wheel: 'large', engine: 'strong', spring: 'stiff', cargo: 0, armour: 1 };
    ui.spec = spec;
    newWorld(3, spec);
    ui.screen = 'drive';
    staged = 'sandbox';
    ui.autopilot = true;
    // Fast-forward until the vehicle is airborne off the stunt ramp.
    var guard = 0;
    while (world.airborne < 0.25 && !world.result && guard < 60 * 40) {
      var input = UI.autopilotInput(ui, world, DT);
      Phys.stepWorld(world, input, DT);
      guard++;
    }
    ui.autopilot = false;
    world._frozen = true;
    var vx = world.parts.chassis.position.x, vy = world.parts.chassis.position.y;
    cam.x = U.clamp(vx - 520, 0, world.track.lengthM * 10 - W);
    cam.y = U.clamp(vy - 470, -260, 120);
  }

  function drive(trackIndex) {
    ui.spec = { chassis: 'steel', wheel: 'large', engine: 'strong', spring: 'stiff', cargo: 1, armour: 0 };
    newWorld(trackIndex, ui.spec);
    ui.screen = 'drive';
    staged = null;
    ui.autopilot = true;
  }

  // A frozen staged world must not advance in the loop.
  var _step = step;
  step = function (dt) {
    if (world && world._frozen) return;
    _step(dt);
  };

  window.__ridge = {
    get ready() { return !!world; },
    state: snapshot,
    stage: function (name) {
      if (name === 'cover') stageCover();
      else if (name === 'build') stageBuild();
      else if (name === 'test') stageTest();
      else if (name === 'sandbox') stageSandbox();
      else throw new Error('unknown shot ' + name);
    },
    drive: drive,
    get spec() { return ui.spec; }
  };

  // Boot: title screen behind a fresh world so the backdrop renders.
  newWorld(0, ui.spec);
  ui.screen = 'title';
  requestAnimationFrame(loop);
})();
