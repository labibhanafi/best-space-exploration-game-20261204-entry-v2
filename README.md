[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/labibhanafi/best-space-exploration-game-20261204-entry-v2/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/labibhanafi/best-space-exploration-game-20261204-entry-v2/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entry for the [Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200) bounty on make.fun.

# STARFALL SURVEY

A 2D space exploration game for the make.fun bounty
**best-space-exploration-game-20261204-1200** — pilot the survey ship
*Wrenlight* out of Ember Station, chart 21 sites across the Ashen Reach,
and answer the Starfall Choir in the far corner.

## How it plays

- **W / ↑** thrust, **A / D** rotate, **S / ↓** brake, **SPACE** scan pulse,
  **E** survey (hold in a site's orbit ring) or dock, **M** sector chart,
  click a revealed site to plot a course. Any input takes the helm from the
  autopilot, which flies and surveys on its own from load.
- **Explore → scan → survey → dock.** Surveys earn Data Cores (⬡) and, at
  derelicts, ruins and anomalies, Relics (◆). Six surveys wake the deep
  signal: the Starfall Choir appears in the far corner, and surveying it
  completes the expedition. Fuel makes every route a decision — skim gas
  giants or dock at Ember Station to refuel.
- **Dock upgrades (spend cores):** Engine, Scanner, Plating, Fuel Tanks —
  four tracks, three levels each. Asteroid drift-fields damage the hull.

## What is in the frame

Every screenshot shows the whole game at once: the ship on the map, named
planets and sites, a numeric resource figure (cores + relics), and a survey
log with real entries — plus a mission line, fuel/hull bars, and a minimap.

## Tech

- 2D canvas, ES modules, zero dependencies, zero network, zero assets —
  all art drawn in code, all sound synthesized with WebAudio.
- Deterministic screenshot scenes: `?shot=launch|survey|choir|chart&seed=7`
  steps the real game forward with the autopilot and freezes a composed frame.
- `node serve.ts` serves `game/` on http://localhost:8080.
- `main.ts` hands the entry in: it copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.

## Files

```
game/index.html        markup + HUD DOM + module entry
game/src/config.js     tuning constants
game/src/random.js     seeded rng + original place names
game/src/world.js      sector generation (21 sites, 11 kinds)
game/src/ship.js       physics, input, autopilot
game/src/scan.js       scan pulse + survey channel
game/src/discoveries.js  findings, log, cores, relics, Choir chain
game/src/upgrades.js  dock + four upgrade tracks
game/src/render.js     canvas drawing
game/src/hud.js        DOM HUD, log, minimap, dock, end screen
game/src/audio.js      synthesized sound
game/src/shots.js      deterministic screenshot scenes
game/src/loop.js       one fixed simulation step
game/src/main.js       boot + game loop
main.ts                hand-in (copies game/ + screenshots/, writes dossier.json)
serve.ts               local static server
vendor/makefun-game.ts make.fun hand-in library (kit copy, unchanged)
```
