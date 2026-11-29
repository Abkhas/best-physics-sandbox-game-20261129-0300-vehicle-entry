// parts.js — the part catalog and per-material canvas textures for RIDGE RUNNER.
// Every part has a cost, a mass and a breaking strength (load % that snaps it).
// Textures are drawn once into offscreen canvases; a flat colour fill is never
// used on a part — each material carries grain, rivets, tread or panel lines.
(function (global) {
  'use strict';
  var U = global.RidgeUtil;

  var OUTLINE = '#2a1a12'; // dark warm brown outline, never pure black

  var CHASSIS = {
    wood:      { id: 'wood',      name: 'Pine chassis',  cost: 40, mass: 60,  strength: 70,  label: 'WOOD' },
    steel:     { id: 'steel',     name: 'Steel chassis', cost: 90, mass: 110, strength: 160, label: 'STEEL' },
    aluminium: { id: 'aluminium', name: 'Alloy chassis', cost: 70, mass: 70,  strength: 100, label: 'ALLOY' }
  };
  var WHEELS = {
    small:  { id: 'small',  name: 'Small wheel',  cost: 25, mass: 18, strength: 60,  radius: 20, grip: 1.0, label: 'SMALL' },
    large:  { id: 'large',  name: 'Large wheel',  cost: 40, mass: 30, strength: 90,  radius: 28, grip: 1.1, label: 'LARGE' },
    spiked: { id: 'spiked', name: 'Spiked wheel', cost: 55, mass: 34, strength: 110, radius: 28, grip: 1.45, label: 'SPIKED' }
  };
  var ENGINES = {
    weak:   { id: 'weak',   name: 'Putt-putt engine', cost: 50,  mass: 30, strength: 80,  power: 0.9,  label: 'WEAK' },
    strong: { id: 'strong', name: 'Turbo engine',     cost: 110, mass: 55, strength: 130, power: 1.8,  label: 'TURBO' }
  };
  var SPRINGS = {
    soft:  { id: 'soft',  name: 'Soft springs',  cost: 20, mass: 8,  strength: 140, travel: 14, label: 'SOFT' },
    stiff: { id: 'stiff', name: 'Stiff springs', cost: 35, mass: 12, strength: 240, travel: 7,  label: 'STIFF' }
  };
  var CARGO = { id: 'cargo', name: 'Cargo crate', cost: 30, mass: 40, strength: 90, label: 'CARGO' };
  var ARMOUR = { id: 'armour', name: 'Armour plate', cost: 45, mass: 35, strength: 200, label: 'ARMOUR' };

  // Fix hints the break report gives for each snapped part (our own words).
  var FIX_HINTS = {
    axleFront: 'The front axle tore under braking — fit a steel chassis or a larger wheel.',
    axleRear: 'The rear axle gave way under drive torque — fit a steel axle or ease off on jumps.',
    springFront: 'The front spring bottomed out — fit stiff springs for this track.',
    springRear: 'The rear spring collapsed on landing — fit stiff springs or land flatter.',
    chassis: 'The chassis cracked at the middle — fit a steel chassis or drop a crate.',
    wheelFront: 'The front wheel split on impact — fit spiked wheels for rough ground.',
    wheelRear: 'The rear wheel split on impact — fit large wheels for rough ground.',
    engine: 'The engine seized from over-revving — ease off the throttle on landings.',
    cargo: 'A cargo crate broke loose — strap it down or carry less.'
  };

  function mkCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Wood grain with knots.
  function woodTexture(seed) {
    var rnd = U.mulberry32(seed), c = mkCanvas(128, 64), x = c.getContext('2d');
    x.fillStyle = '#b98a4e'; x.fillRect(0, 0, 128, 64);
    for (var i = 0; i < 9; i++) {
      x.strokeStyle = 'rgba(120,72,20,' + (0.25 + rnd() * 0.3) + ')';
      x.lineWidth = 1 + rnd() * 2;
      x.beginPath();
      var y = rnd() * 64;
      x.moveTo(0, y);
      for (var px = 0; px <= 128; px += 16) x.lineTo(px, y + Math.sin(px * 0.1 + i) * 3 + (rnd() - 0.5) * 3);
      x.stroke();
    }
    for (var k = 0; k < 3; k++) {
      var kx = 20 + rnd() * 90, ky = 10 + rnd() * 44;
      x.strokeStyle = 'rgba(90,55,15,0.7)'; x.lineWidth = 1.5;
      x.beginPath(); x.ellipse(kx, ky, 5 + rnd() * 3, 3 + rnd() * 2, 0, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.ellipse(kx, ky, 2, 1.5, 0, 0, Math.PI * 2); x.stroke();
    }
    return c;
  }

  // Brushed steel with rivets.
  function steelTexture(seed) {
    var rnd = U.mulberry32(seed), c = mkCanvas(128, 64), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#9fb2c4'); g.addColorStop(0.5, '#7d93a8'); g.addColorStop(1, '#5f7488');
    x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    for (var i = 0; i < 26; i++) {
      x.strokeStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.12) + ')';
      x.lineWidth = 1;
      var y = rnd() * 64;
      x.beginPath(); x.moveTo(0, y); x.lineTo(128, y + (rnd() - 0.5) * 4); x.stroke();
    }
    for (var r = 0; r < 6; r++) {
      var rx = 12 + (r % 3) * 52, ry = 12 + Math.floor(r / 3) * 40;
      x.fillStyle = '#3d4c5c'; x.beginPath(); x.arc(rx, ry, 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#c8d6e2'; x.beginPath(); x.arc(rx - 1, ry - 1, 1.5, 0, Math.PI * 2); x.fill();
    }
    return c;
  }

  // Painted panels with seams and a hazard stripe.
  function paintTexture(seed, base, stripe) {
    var rnd = U.mulberry32(seed), c = mkCanvas(128, 64), x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 128, 64);
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, 0, 128, 10);
    x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 54, 128, 10);
    x.strokeStyle = 'rgba(42,26,18,0.55)'; x.lineWidth = 2;
    x.strokeRect(4, 4, 120, 56);
    x.beginPath(); x.moveTo(64, 4); x.lineTo(64, 60); x.stroke();
    x.fillStyle = stripe;
    for (var i = 0; i < 4; i++) {
      x.save(); x.translate(96 + i * 8, 0); x.rotate(0.5); x.fillRect(-3, -10, 6, 84); x.restore();
    }
    for (var s = 0; s < 12; s++) {
      x.fillStyle = 'rgba(255,255,255,' + (rnd() * 0.08) + ')';
      x.fillRect(rnd() * 128, rnd() * 64, 2 + rnd() * 6, 1 + rnd() * 2);
    }
    return c;
  }

  // Rubber tread: dark with chevron blocks.
  function rubberTexture(seed) {
    var rnd = U.mulberry32(seed), c = mkCanvas(64, 64), x = c.getContext('2d');
    x.fillStyle = '#2b2b2e'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#3a3a3f';
    for (var i = 0; i < 8; i++) {
      var y = i * 8;
      x.save(); x.translate(0, y); x.rotate(0.35); x.fillRect(-6, 0, 76, 4); x.restore();
    }
    for (var s = 0; s < 20; s++) {
      x.fillStyle = 'rgba(255,255,255,' + (rnd() * 0.07) + ')';
      x.fillRect(rnd() * 64, rnd() * 64, 2, 2);
    }
    return c;
  }

  // Dirt speckle for terrain.
  function dirtTexture(seed) {
    var rnd = U.mulberry32(seed), c = mkCanvas(128, 128), x = c.getContext('2d');
    x.fillStyle = '#a97c50'; x.fillRect(0, 0, 128, 128);
    var shades = ['#96683f', '#b98d5e', '#8a5f36', '#c49a6b'];
    for (var i = 0; i < 260; i++) {
      x.fillStyle = shades[(rnd() * shades.length) | 0];
      x.globalAlpha = 0.25 + rnd() * 0.5;
      var r = 1 + rnd() * 3;
      x.beginPath(); x.arc(rnd() * 128, rnd() * 128, r, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    return c;
  }

  var textures = null;
  function getTextures() {
    if (textures) return textures;
    textures = {
      wood: woodTexture(11),
      steel: steelTexture(23),
      alloy: paintTexture(31, '#c7d2dc', '#ff7a1a'),
      paintOrange: paintTexture(47, '#e8641f', '#2a1a12'),
      paintTeal: paintTexture(53, '#2e7f86', '#ffd23e'),
      rubber: rubberTexture(7),
      dirt: dirtTexture(19)
    };
    return textures;
  }

  global.RidgeParts = {
    OUTLINE, CHASSIS, WHEELS, ENGINES, SPRINGS, CARGO, ARMOUR, FIX_HINTS, getTextures,
    // Cost / mass / strength totals for a build spec.
    totals: function (spec) {
      var cost = 0, mass = 0;
      cost += CHASSIS[spec.chassis].cost; mass += CHASSIS[spec.chassis].mass;
      cost += WHEELS[spec.wheel].cost * 2; mass += WHEELS[spec.wheel].mass * 2;
      cost += ENGINES[spec.engine].cost; mass += ENGINES[spec.engine].mass;
      cost += SPRINGS[spec.spring].cost * 2; mass += SPRINGS[spec.spring].mass * 2;
      cost += (spec.cargo || 0) * CARGO.cost; mass += (spec.cargo || 0) * CARGO.mass;
      cost += (spec.armour || 0) * ARMOUR.cost; mass += (spec.armour || 0) * ARMOUR.mass;
      return { cost: cost, mass: mass, parts: 4 + (spec.cargo || 0) + (spec.armour || 0) + 2 };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
