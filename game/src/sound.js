// sound.js — generated WebAudio sounds for RIDGE RUNNER (no audio files).
// Engine hum follows speed; a snap is a noise burst; the flag is a chime.
// Everything is guarded: in a headless capture there is no audio output and
// nothing here may throw.
(function (global) {
  'use strict';

  var ctx = null, engineOsc = null, engineGain = null, started = false;

  function ensure() {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      var filt = ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 420;
      engineOsc.connect(filt); filt.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      started = true;
      return true;
    } catch (e) { return false; }
  }

  function resume() {
    if (ensure() && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }

  function engine(speedKmh, throttle) {
    if (!ensure()) return;
    try {
      var target = throttle > 0 ? 0.05 + (speedKmh / 90) * 0.06 : 0.015;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(50 + speedKmh * 1.6 + throttle * 22, ctx.currentTime, 0.08);
    } catch (e) {}
  }

  function blip(freq, dur, vol, type) {
    if (!ensure()) return;
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch (e) {}
  }

  function snap() {
    if (!ensure()) return;
    try {
      var len = ctx.sampleRate * 0.22;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var g = ctx.createGain(); g.gain.value = 0.3;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    } catch (e) {}
    blip(90, 0.25, 0.2, 'square');
  }

  function chime() { blip(660, 0.18, 0.14); setTimeout(function () { blip(880, 0.3, 0.14); }, 140); }
  function click() { blip(440, 0.06, 0.08, 'square'); }

  global.RidgeSound = { resume, engine, snap, chime, click, get started() { return started; } };
})(typeof window !== 'undefined' ? window : globalThis);
