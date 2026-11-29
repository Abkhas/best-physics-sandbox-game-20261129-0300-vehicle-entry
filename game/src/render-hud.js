// render-hud.js — HUD, trial card, break report, garage, title and end screens.
// Appended to the render module: drawn in screen space (not world space).
(function (global) {
  'use strict';
  var U = global.RidgeUtil;
  var P = global.RidgeParts;
  var R = global.RidgeRender;

  function speedKmh(world) {
    return Math.abs(world.parts.chassis.velocity.x) * 21.6; // px/step -> km/h
  }

  function drawHUD(ctx, world, ui) {
    var W = R.W;
    // Top bar.
    R.panel(ctx, 12, 10, W - 24, 54, '#2a1a12', 0.82);
    var spd = Math.round(speedKmh(world));
    R.text(ctx, 'SPEED ' + spd + ' km/h', 28, 38, 26, '#fff', 'left');
    R.text(ctx, 'FUEL ' + Math.round(world.fuel) + '%', 300, 38, 22, world.fuel < 25 ? '#ff9a4d' : '#fff', 'left');
    R.bar(ctx, 420, 26, 110, 16, world.fuel / 100, world.fuel < 25 ? '#e5484d' : '#3fae5a');
    R.text(ctx, 'DAMAGE ' + Math.round(world.damage) + '%', 556, 38, 22, world.damage > 70 ? '#ff6b6b' : '#fff', 'left');
    R.bar(ctx, 706, 26, 110, 16, world.damage / 100, U.loadColor(world.damage));
    R.text(ctx, 'DIST ' + Math.round(world.distanceM) + ' m', 846, 38, 22, '#fff', 'left');
    R.text(ctx, 'TIME ' + U.fmtTime(world.time), 1050, 38, 22, '#fff', 'left');
    // Live decision banner — the largest text on the sheet.
    var worst = 0, worstKey = null;
    Object.keys(world.loads).forEach(function (k) {
      if (world.loads[k] > worst) { worst = world.loads[k]; worstKey = k; }
    });
    var banner, bcol;
    var worstBreak = null;
    world.breaks.forEach(function (b) { if (!worstBreak || b.peakLoad > worstBreak.peakLoad) worstBreak = b; });
    if (worstBreak) { banner = 'REINFORCE — ' + worstBreak.label + ' SNAPPED'; bcol = '#ff6b6b'; }
    else if (worst >= 80) { banner = 'EASE OFF — ' + worstKey.toUpperCase().replace('AXLE', 'AXLE ') + ' CRITICAL'; bcol = '#ffb84d'; }
    else if (worst >= 55) { banner = 'WATCH IT — ' + worstKey.toUpperCase() + ' ' + Math.round(worst) + '%'; bcol = '#ffd23e'; }
    else { banner = 'FLOOR IT'; bcol = '#7ee787'; }
    R.text(ctx, banner, W / 2, 92, 30, bcol, 'center');
    // Part load meters (left edge).
    var rows = [
      ['AXLE F', world.loads.axleFront], ['AXLE R', world.loads.axleRear],
      ['SPRING F', world.loads.springFront], ['SPRING R', world.loads.springRear],
      ['CHASSIS', world.loads.chassis], ['ENGINE', world.loads.engine]
    ];
    // In the garage the budget panel + DRIVE button sit at y=74-138, so the
    // loads panel drops below them.
    var top = ui.screen === 'garage' ? 150 : 118;
    R.panel(ctx, 12, top, 218, 24 + rows.length * 30, '#2a1a12', 0.8);
    R.text(ctx, 'PART LOADS', 24, top + 16, 16, '#ffd23e', 'left');
    rows.forEach(function (row, i) {
      var y = top + 34 + i * 30;
      R.text(ctx, row[0], 24, y, 15, '#fff', 'left');
      R.bar(ctx, 118, y - 8, 92, 15, row[1] / 100, U.loadColor(row[1]));
      R.text(ctx, Math.round(row[1]) + '%', 216, y, 14, U.loadColor(row[1]), 'right');
    });
    // Off-screen goal marker: the flag is ahead, point at it with the distance.
    var remaining = Math.max(0, Math.round(world.track.flagM - world.distanceM));
    if (world.result !== 'REACHED' && remaining > 0) {
      var flagY = ui.screen === 'garage' ? 352 : 330;
      R.panel(ctx, W - 208, flagY, 196, 44, '#2a1a12', 0.85);
      R.text(ctx, 'FLAG ' + remaining + ' m →', W - 110, flagY + 23, 20, '#ffd23e', 'center');
    }
    drawTrialCard(ctx, world, ui);
  }

  function drawTrialCard(ctx, world, ui) {
    var W = R.W, track = world.track;
    var x = W - 300, y = ui.screen === 'garage' ? 150 : 118, w = 288, h = 190;
    R.panel(ctx, x, y, w, h, '#2a1a12', 0.85);
    R.text(ctx, track.name + ' — TRIAL CARD', x + 14, y + 22, 18, '#ffd23e', 'left');
    var reached = world.result === 'REACHED';
    var underBudget = P.totals(world.spec).cost <= track.budget;
    var noBreak = world.breaks.length === 0;
    var items = [
      [track.trial.reach, reached],
      [track.trial.budget, underBudget],
      [track.trial.noBreak, noBreak]
    ];
    items.forEach(function (it, i) {
      var iy = y + 54 + i * 28;
      R.text(ctx, (it[1] ? '✓ ' : '✗ ') + it[0], x + 14, iy, 17, it[1] ? '#7ee787' : '#ff9a9a', 'left');
    });
    // Stars: 3 if reached + no break + under budget; 2 if reached; 1 if driving.
    var stars = reached ? (noBreak && underBudget ? 3 : 2) : (world.distanceM > 50 ? 1 : 0);
    var starStr = '';
    for (var s = 0; s < 3; s++) starStr += s < stars ? '★' : '☆';
    R.text(ctx, starStr + '  ' + stars + '/3 STARS', x + 14, y + 144, 22, '#ffd23e', 'left');
    var tot = P.totals(world.spec);
    R.text(ctx, 'PAR ' + track.par + ' PARTS · USED ' + tot.parts + ' · $' + tot.cost + ' / $' + track.budget, x + 14, y + 172, 14, '#fff', 'left');
  }

  function drawBreakReport(ctx, world, compact) {
    var W = R.W, H = R.H;
    if (!compact) {
      ctx.save();
      ctx.fillStyle = 'rgba(20,12,6,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    var w = 760, h = 150 + world.breaks.length * 56, x = (W - w) / 2;
    var y = compact ? H - h - 24 : 150;
    R.panel(ctx, x, y, w, h, '#2a1a12', 0.96);
    R.text(ctx, 'BREAK REPORT — ' + world.breaks.length + (world.breaks.length === 1 ? ' PART FAILED' : ' PARTS FAILED'), x + 24, y + 34, 26, '#ff6b6b', 'left');
    world.breaks.forEach(function (b, i) {
      var by = y + 76 + i * 56;
      R.text(ctx, b.label + ' · ' + b.peakLoad + '% · t+' + b.time.toFixed(1) + 's', x + 24, by, 20, '#fff', 'left');
      R.text(ctx, 'Fix: ' + b.hint, x + 24, by + 24, 16, '#ffd23e', 'left');
    });
    var fy = y + h - 26;
    if (!compact) R.text(ctx, '[R] REINFORCE IN GARAGE      [T] RETRY THE TRACK', x + w / 2, fy, 18, '#fff', 'center');
  }

  function drawGarage(ctx, ui) {
    var W = R.W, H = R.H;
    // Bottom toolbar: part categories.
    var cats = [
      ['CHASSIS', ['wood', 'steel', 'aluminium'], 'chassis'],
      ['WHEEL', ['small', 'large', 'spiked'], 'wheel'],
      ['ENGINE', ['weak', 'strong'], 'engine'],
      ['SPRING', ['soft', 'stiff'], 'spring'],
      ['CARGO', ['0', '1', '2'], 'cargo'],
      ['ARMOUR', ['0', '1', '2'], 'armour']
    ];
    var bw = 196, bh = 118, gap = 12, x0 = (W - (cats.length * bw + (cats.length - 1) * gap)) / 2, y0 = H - bh - 16;
    cats.forEach(function (cat, i) {
      var x = x0 + i * (bw + gap);
      R.panel(ctx, x, y0, bw, bh, '#2a1a12', 0.92);
      R.text(ctx, cat[0], x + 12, y0 + 20, 17, '#ffd23e', 'left');
      cat[1].forEach(function (opt, j) {
        var oy = y0 + 46 + j * 26;
        var sel = String(ui.spec[cat[2]]) === opt;
        var label = opt;
        if (cat[2] === 'chassis') label = P.CHASSIS[opt].label + ' $' + P.CHASSIS[opt].cost;
        if (cat[2] === 'wheel') label = P.WHEELS[opt].label + ' $' + P.WHEELS[opt].cost;
        if (cat[2] === 'engine') label = P.ENGINES[opt].label + ' $' + P.ENGINES[opt].cost;
        if (cat[2] === 'spring') label = P.SPRINGS[opt].label + ' $' + P.SPRINGS[opt].cost;
        if (cat[2] === 'cargo') label = (opt === '0' ? 'NONE' : opt + ' CRATE' + (opt === '2' ? 'S' : '')) + (opt === '0' ? '' : ' $' + (P.CARGO.cost * +opt));
        if (cat[2] === 'armour') label = (opt === '0' ? 'NONE' : opt + ' PLATE' + (opt === '2' ? 'S' : '')) + (opt === '0' ? '' : ' $' + (P.ARMOUR.cost * +opt));
        R.text(ctx, (sel ? '▶ ' : '   ') + label, x + 12, oy, 15, sel ? '#7ee787' : '#fff', 'left');
      });
    });
    // Build summary + budget + DRIVE button (below the HUD top bar).
    var tot = P.totals(ui.spec);
    R.panel(ctx, 12, 74, 420, 64, '#2a1a12', 0.85);
    R.text(ctx, 'BUDGET $' + tot.cost + ' / $' + ui.track.budget + '   ·   ' + tot.parts + ' PARTS   ·   ' + tot.mass + ' kg', 24, 98, 20, tot.cost > ui.track.budget ? '#ff6b6b' : '#fff', 'left');
    R.text(ctx, 'Click a part to fit it · 1/2/3 pick a track · ENTER to drive', 24, 122, 15, '#ffd23e', 'left');
    R.panel(ctx, W - 232, 74, 220, 64, tot.cost > ui.track.budget ? '#5c1a1a' : '#1f6b34', 0.95);
    R.text(ctx, tot.cost > ui.track.budget ? 'OVER BUDGET' : '▶  DRIVE  [ENTER]', W - 122, 106, 22, '#fff', 'center');
    // Track picker.
    R.panel(ctx, 12, H - 200, 420, 44, '#2a1a12', 0.85);
    R.text(ctx, 'TRACK: [1] GREENHILLS  [2] TORQUE PASS  [3] SKY JUMP  [4] SANDBOX', 24, H - 178, 15, '#fff', 'left');
  }

  function drawTitle(ctx, ui) {
    var W = R.W, H = R.H;
    ctx.save();
    ctx.fillStyle = 'rgba(20,12,6,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    R.text(ctx, 'RIDGE RUNNER', W / 2, 210, 84, '#ffd23e', 'center');
    R.text(ctx, 'BUILD IT. DRIVE IT. DON’T BREAK IT.', W / 2, 290, 34, '#fff', 'center');
    R.text(ctx, 'Fit parts on a budget, then drive the test track to the flag.', W / 2, 340, 22, '#ffe9b0', 'center');
    R.text(ctx, 'A part that takes too much load SNAPS — the break report names it and tells you the fix.', W / 2, 372, 22, '#ffe9b0', 'center');
    R.text(ctx, '↑ / W throttle    ↓ / S brake    R restart    1–4 pick a track', W / 2, 450, 22, '#fff', 'center');
    R.text(ctx, 'CLICK OR PRESS ENTER TO BUILD', W / 2, 540, 30, '#7ee787', 'center');
  }

  function drawEnd(ctx, world, ui) {
    var W = R.W, H = R.H;
    ctx.save();
    ctx.fillStyle = 'rgba(20,12,6,0.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    var title, col;
    if (world.result === 'REACHED') { title = 'FLAG REACHED!'; col = '#7ee787'; }
    else if (world.result === 'BROKEN') { title = 'BROKEN DOWN'; col = '#ff6b6b'; }
    else if (world.result === 'WRECKED') { title = 'WRECKED'; col = '#ff6b6b'; }
    else if (world.result === 'OUT OF FUEL') { title = 'OUT OF FUEL'; col = '#ffb84d'; }
    else { title = world.result || 'DONE'; col = '#fff'; }
    R.text(ctx, title, W / 2, 260, 64, col, 'center');
    var tot = P.totals(world.spec);
    R.text(ctx, 'Distance ' + Math.round(world.distanceM) + ' m   ·   Time ' + U.fmtTime(world.time) + '   ·   Top speed ' + Math.round(world.maxSpeedKmh) + ' km/h', W / 2, 330, 24, '#fff', 'center');
    R.text(ctx, tot.parts + ' parts · $' + tot.cost + ' · ' + world.breaks.length + ' part' + (world.breaks.length === 1 ? '' : 's') + ' broken', W / 2, 366, 22, '#fff', 'center');
    if (world.result === 'REACHED') {
      var stars = world.breaks.length === 0 && tot.cost <= world.track.budget ? 3 : 2;
      var ss = '';
      for (var s = 0; s < 3; s++) ss += s < stars ? '★' : '☆';
      R.text(ctx, ss + '  ' + stars + '/3 STARS', W / 2, 420, 34, '#ffd23e', 'center');
    }
    R.text(ctx, '[R] BUILD AGAIN      [T] RETRY      [ENTER] NEXT TRACK', W / 2, 500, 22, '#fff', 'center');
  }

  global.RidgeRenderHUD = { drawHUD, drawTrialCard, drawBreakReport, drawGarage, drawTitle, drawEnd, speedKmh };
})(typeof window !== 'undefined' ? window : globalThis);
