# RIDGE RUNNER — BUILD IT. DRIVE IT. DON'T BREAK IT.

A physics sandbox vehicle game for the make.fun best-physics-sandbox-game bounty.

## The game

Build a vehicle from parts, then drive it over a test track to the goal flag. Every part has a cost, a mass, and a breaking strength. Under load a part **snaps** — and the game names it, with the peak load, the time, and one concrete fix hint.

**Build → test drive → break → reinforce → retry.**

- **Parts:** chassis (wood / steel / alloy), wheel (small / large / spiked), engine (weak / strong), suspension spring (soft / stiff), cargo crate (payload), armour plate. Each part: cost, mass, breaking strength.
- **Trial card per track:** checklist (Reach the flag / Under $X / No part breaks), stars 1–3, par parts count.
- **Break report after a snap:** each failed part with peak load %, snap time, and ONE concrete fix hint ("The rear axle gave way under drive torque — fit a steel axle or ease off on jumps").
- **Visible snap:** the snapped part glows red with a crack starburst, readable at 768 px without the banner.
- **Per-part load meters:** live load bars for axle F/R, spring F/R, chassis, engine — green → amber → red.

## Tracks

1. **GREENHILLS** (learn) — gentle hills + a 10 m gap. Flag 410 m, budget $400, par 8 parts.
2. **TORQUE PASS** (climb) — steep climb + seesaw. Flag 370 m, budget $450, par 9 parts.
3. **SKY JUMP** (air) — jump ramp + drop. Flag 390 m, budget $450, par 9 parts.
4. **SANDBOX** (free) — free build + stunt jump + crash barrier. Flag 500 m, budget $600, par 10 parts.

## Controls

- **Garage:** click a part to fit it, keys 1–4 pick a track, ENTER to drive.
- **Drive:** ↑ / W throttle, ↓ / S brake/reverse, R rebuild, ESC garage.

## Tech

- 2D canvas, matter.js 0.20.0 vendored as `game/vendor/matter.min.js` (minified).
- Deterministic capture: seeded mulberry32, no `Math.random()` in factories.
- Screenshots: `screenshots/01-cover.jpg` (the snap moment), `02-build.jpg` (garage), `03-test.jpg` (test drive), `04-sandbox.jpg` (sandbox + crash barrier). All ≤ 256 KiB.

## Verification

See `checks.json` (8/8 PASS). Best autopilot drive on GREENHILLS: 334 m, crossed the 10 m gap, 1 star, 7 parts, $380. Known limitation: the autopilot does not reach the 410 m flag — after ~320 m it loses drive, rolls back and breaks. A human driver can brake and recover; the break mechanic itself works correctly.
