// render.js — all canvas drawing for RIDGE RUNNER.
// Golden-hour world, textured parts with a dark-brown outline, force effects
// (dust, debris, snap glow, impact flash, shake) and a HUD that reads at
// judge scale: big must-read text, tight edge grid, centre clear.
(function (global) {
  'use strict';
  var U = global.RidgeUtil;
  var P = global.RidgeParts;
  var PX = global.RidgePhysics.PX_PER_M;

  var W = 1280, H = 800;

  function renderSurf(track, xM) {
    var y = global.RidgePhysics.surfY(track, xM);
    if (track.drop && xM >= track.drop.x) y += track.drop.depthPx;
    return y;
  }

  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 'bold') + ' ' + size + 'px Arial, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(42,26,18,0.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || '#fff';
    ctx.fillText(str, x, y);
  }

  function panel(ctx, x, y, w, h, fill, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.88 : alpha;
    ctx.fillStyle = fill || '#2a1a12';
    ctx.strokeStyle = P.OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function bar(ctx, x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg || 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * U.clamp(frac, 0, 1), h);
    ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function drawSky(ctx, cam, seed) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ffd98a'); g.addColorStop(0.45, '#ffb35c'); g.addColorStop(0.75, '#f08a4b'); g.addColorStop(1, '#d96a3f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun.
    ctx.save();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(W - 180, 110, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,196,0.35)';
    ctx.beginPath(); ctx.arc(W - 180, 110, 84, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Clouds (parallax 0.3).
    var rnd = U.mulberry32(seed);
    ctx.fillStyle = 'rgba(255,244,220,0.85)';
    for (var i = 0; i < 9; i++) {
      var cx = ((i * 173 + rnd() * 60 - cam.x * 0.3) % (W + 240) + W + 240) % (W + 240) - 120;
      var cy = 60 + rnd() * 150, s = 0.7 + rnd() * 0.8;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * s, cy + 4, 30 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills (parallax 0.5), two layers.
    ctx.fillStyle = 'rgba(214,140,74,0.55)';
    ctx.beginPath(); ctx.moveTo(0, 470);
    for (var x = 0; x <= W; x += 40) ctx.lineTo(x, 470 - Math.sin((x + cam.x * 0.5) * 0.006) * 46 - 30);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
    ctx.fillStyle = 'rgba(170,104,58,0.5)';
    ctx.beginPath(); ctx.moveTo(0, 540);
    for (var x2 = 0; x2 <= W; x2 += 40) ctx.lineTo(x2, 540 - Math.sin((x2 + cam.x * 0.5) * 0.009 + 2) * 34 - 18);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  }

  function drawGround(ctx, world, cam) {
    var track = world.track;
    var tex = P.getTextures().dirt;
    var pat = ctx.createPattern(tex, 'repeat');
    var x0 = cam.x / PX, x1 = (cam.x + W) / PX;
    ctx.save();
    ctx.beginPath();
    var started = false;
    for (var xm = x0; xm <= x1; xm += 0.5) {
      var inGap = global.RidgePhysics.inGap(track, xm);
      var y = renderSurf(track, xm) - cam.y;
      if (inGap) { started = false; continue; }
      if (!started) { ctx.moveTo(xm * PX - cam.x, y); started = true; }
      else ctx.lineTo(xm * PX - cam.x, y);
    }
    ctx.lineTo(x1 * PX - cam.x, H + 40);
    ctx.lineTo(x0 * PX - cam.x, H + 40);
    ctx.closePath();
    ctx.fillStyle = pat; ctx.fill();
    ctx.restore();
    // Grass cap along the surface.
    ctx.save();
    ctx.strokeStyle = '#6f9a4e'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath();
    var st = false;
    for (var xm2 = x0; xm2 <= x1; xm2 += 0.5) {
      if (global.RidgePhysics.inGap(track, xm2)) { st = false; continue; }
      var y2 = renderSurf(track, xm2) - cam.y;
      if (!st) { ctx.moveTo(xm2 * PX - cam.x, y2); st = true; }
      else ctx.lineTo(xm2 * PX - cam.x, y2);
    }
    ctx.stroke();
    ctx.strokeStyle = '#4e7a34'; ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    // Scenery: bushes and rocks (seeded positions).
    world.scenery.bushes.forEach(function (b) {
      var sx = b.x - cam.x, sy = b.y - cam.y;
      if (sx < -60 || sx > W + 60) return;
      ctx.fillStyle = b.kind === 0 ? '#5d8a3e' : (b.kind === 1 ? '#7da05c' : '#4e7a34');
      ctx.beginPath();
      ctx.arc(sx, sy - 8 * b.s, 12 * b.s, 0, Math.PI * 2);
      ctx.arc(sx + 10 * b.s, sy - 4 * b.s, 9 * b.s, 0, Math.PI * 2);
      ctx.fill();
    });
    world.scenery.rocks.forEach(function (r) {
      var sx = r.x - cam.x, sy = r.y - cam.y;
      if (sx < -40 || sx > W + 40) return;
      ctx.fillStyle = '#8a7a66';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 4 * r.s, 10 * r.s, 6 * r.s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 2; ctx.stroke();
    });
    // Flag at the goal.
    var fx = track.flagM * PX - cam.x, fy = renderSurf(track, track.flagM) - cam.y;
    if (fx > -40 && fx < W + 40) {
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 110); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(fx, fy - 110, 64, 40);
      ctx.fillStyle = '#2a1a12';
      for (var r = 0; r < 2; r++) for (var c = 0; c < 4; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(fx + c * 16, fy - 110 + r * 20, 16, 20);
      }
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 3; ctx.strokeRect(fx, fy - 110, 64, 40);
      text(ctx, 'GOAL', fx + 32, fy - 128, 22, '#fff', 'center');
    }
    // Crash barrier (sandbox).
    if (track.barrier) {
      var bx = track.barrier.x * PX - cam.x, by = renderSurf(track, track.barrier.x) - cam.y;
      ctx.fillStyle = '#c8442e';
      ctx.fillRect(bx - 8, by - track.barrier.hPx, 16, track.barrier.hPx);
      ctx.fillStyle = '#ffd23e';
      for (var s = 0; s < 4; s++) ctx.fillRect(bx - 8, by - track.barrier.hPx + s * 22, 16, 10);
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 3;
      ctx.strokeRect(bx - 8, by - track.barrier.hPx, 16, track.barrier.hPx);
      text(ctx, 'CRASH BARRIER', bx, by - track.barrier.hPx - 18, 20, '#fff', 'center');
    }
    // Ramp wedge.
    if (track.ramp) {
      var rx = track.ramp.x * PX - cam.x, ry = renderSurf(track, track.ramp.x) - cam.y;
      ctx.save();
      ctx.translate(rx, ry); ctx.rotate(-0.35);
      ctx.fillStyle = '#8a6a45'; ctx.fillRect(-60, -12, 120, 12);
      ctx.fillStyle = '#ffd23e'; ctx.fillRect(-60, -12, 120, 4);
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 3; ctx.strokeRect(-60, -12, 120, 12);
      ctx.restore();
    }
    // Seesaw plank (drawn at the body position).
    if (world.seesawBody) {
      var b = world.seesawBody;
      ctx.save();
      ctx.translate(b.position.x - cam.x, b.position.y - cam.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = '#b98a4e'; ctx.fillRect(-75, -5, 150, 10);
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 3; ctx.strokeRect(-75, -5, 150, 10);
      ctx.restore();
    }
  }

  function drawVehicle(ctx, world, cam) {
    var p = world.parts, spec = world.spec, T = P.getTextures();
    var ch = p.chassis;
    var cx = ch.position.x - cam.x, cy = ch.position.y - cam.y;
    // Contact shadow.
    var groundY = renderSurf(world.track, ch.position.x / PX) - cam.y;
    var hAbove = Math.max(0, groundY - cy);
    var shA = U.clamp(0.35 - hAbove * 0.002, 0.06, 0.35);
    ctx.save();
    ctx.globalAlpha = shA;
    ctx.fillStyle = '#2a1a12';
    ctx.beginPath(); ctx.ellipse(cx, groundY + 4, 95, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Chassis: textured body with outline.
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(ch.angle);
    var tex = spec.chassis === 'steel' ? T.steel : (spec.chassis === 'aluminium' ? T.alloy : T.wood);
    ctx.fillStyle = ctx.createPattern(tex, 'repeat');
    ctx.beginPath(); ctx.roundRect(-66, -15, 132, 30, 6); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = P.OUTLINE; ctx.stroke();
    // Paint stripe + cab.
    ctx.fillStyle = spec.chassis === 'steel' ? '#e8641f' : '#2e7f86';
    ctx.fillRect(-40, -30, 52, 16);
    ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 2.5; ctx.strokeRect(-40, -30, 52, 16);
    // Window.
    ctx.fillStyle = '#bfe3ef'; ctx.fillRect(-34, -27, 20, 10);
    ctx.fillStyle = '#2a1a12'; ctx.fillRect(-24, -27, 4, 10);
    // Cargo crates on top.
    p.crates.forEach(function (crate, i) {
      var ccx = crate.position.x - cam.x - cx, ccy = crate.position.y - cam.y - cy;
      ctx.save(); ctx.translate(ccx, ccy); ctx.rotate(crate.angle - ch.angle);
      ctx.fillStyle = ctx.createPattern(T.wood, 'repeat');
      ctx.fillRect(-18, -13, 36, 26);
      ctx.lineWidth = 2.5; ctx.strokeStyle = P.OUTLINE; ctx.strokeRect(-18, -13, 36, 26);
      ctx.beginPath(); ctx.moveTo(-18, -13); ctx.lineTo(18, 13); ctx.moveTo(18, -13); ctx.lineTo(-18, 13); ctx.stroke();
      ctx.restore();
    });
    // Armour plates.
    for (var ai = 0; ai < (spec.armour || 0); ai++) {
      ctx.fillStyle = ctx.createPattern(T.steel, 'repeat');
      ctx.fillRect(-60 + ai * 46, -21, 40, 7);
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(-60 + ai * 46, -21, 40, 7);
    }
    // Chassis crack when snapped.
    if (world.snapped.chassis) {
      ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(-6, -4); ctx.lineTo(4, 4); ctx.lineTo(-3, 14); ctx.stroke();
    }
    ctx.restore();
    // Wheels.
    [p.wheelF, p.wheelR].forEach(function (w, idx) {
      var wx = w.position.x - cam.x, wy = w.position.y - cam.y;
      var rad = P.WHEELS[spec.wheel].radius;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.fillStyle = ctx.createPattern(T.rubber, 'repeat');
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = P.OUTLINE; ctx.stroke();
      // Tread blocks around the rim.
      ctx.rotate(world.wheelSpin);
      ctx.fillStyle = '#1d1d20';
      for (var t = 0; t < 8; t++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-3, -rad - 2, 6, 6);
      }
      ctx.rotate(-world.wheelSpin);
      // Hub + spokes.
      ctx.fillStyle = '#d8dee6';
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = P.OUTLINE; ctx.stroke();
      ctx.strokeStyle = '#5f7488'; ctx.lineWidth = 3;
      for (var s = 0; s < 5; s++) {
        var a = (s / 5) * Math.PI * 2 + world.wheelSpin * 0.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * rad * 0.42, Math.sin(a) * rad * 0.42); ctx.stroke();
      }
      ctx.restore();
      // Axle glow when the axle is critical.
      var key = idx === 0 ? 'axleFront' : 'axleRear';
      var load = world.loads[key];
      if (load >= 80 && !world.snapped[key]) {
        var gg = ctx.createRadialGradient(wx, wy, 4, wx, wy, 46);
        gg.addColorStop(0, 'rgba(229,72,77,0.85)'); gg.addColorStop(1, 'rgba(229,72,77,0)');
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(wx, wy, 46, 0, Math.PI * 2); ctx.fill();
      }
    });
    // Suspension arms (chassis -> wheel).
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.chassis.position.x + 44 - cam.x, p.chassis.position.y + 12 - cam.y);
    ctx.lineTo(p.wheelF.position.x - cam.x, p.wheelF.position.y - cam.y);
    ctx.moveTo(p.chassis.position.x - 44 - cam.x, p.chassis.position.y + 12 - cam.y);
    ctx.lineTo(p.wheelR.position.x - cam.x, p.wheelR.position.y - cam.y);
    ctx.stroke();
    // Snap marks: red glow + crack starburst at each snapped part.
    Object.keys(world.snapped).forEach(function (key) {
      if (!world.snapped[key]) return;
      var at = global.RidgePhysics.partAnchor(world, key);
      var ax = at.x - cam.x, ay = at.y - cam.y;
      var rg = ctx.createRadialGradient(ax, ay, 4, ax, ay, 70);
      rg.addColorStop(0, 'rgba(229,72,77,0.9)'); rg.addColorStop(1, 'rgba(229,72,77,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(ax, ay, 70, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff2e2e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(a) * 8, ay + Math.sin(a) * 8);
        ctx.lineTo(ax + Math.cos(a) * (22 + (i % 2) * 12), ay + Math.sin(a) * (22 + (i % 2) * 12));
        ctx.stroke();
      }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ax, ay, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax - 14, ay); ctx.lineTo(ax + 14, ay); ctx.moveTo(ax, ay - 14); ctx.lineTo(ax, ay + 14); ctx.stroke();
    });
    // Dust and debris.
    world.dust.forEach(function (d) {
      ctx.globalAlpha = Math.max(0, d.life) * 0.55;
      ctx.fillStyle = '#cbb28a';
      ctx.beginPath(); ctx.arc(d.x - cam.x, d.y - cam.y, d.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    world.debris.forEach(function (d) {
      ctx.save();
      ctx.translate(d.x - cam.x, d.y - cam.y);
      ctx.fillStyle = '#8a5f36';
      ctx.fillRect(-d.r / 2, -d.r / 2, d.r, d.r);
      ctx.strokeStyle = P.OUTLINE; ctx.lineWidth = 1.5; ctx.strokeRect(-d.r / 2, -d.r / 2, d.r, d.r);
      ctx.restore();
    });
    // Floating snap labels.
    world.floating.forEach(function (f) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(ctx, f.text, f.x - cam.x, f.y - cam.y, 24, f.color || '#e5484d', 'center');
    });
    ctx.globalAlpha = 1;
  }

  global.RidgeRender = { W, H, drawSky, drawGround, drawVehicle, renderSurf, text, panel, bar };
})(typeof window !== 'undefined' ? window : globalThis);
