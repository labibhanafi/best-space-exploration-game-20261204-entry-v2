// STARFALL SURVEY — deterministic shot scenes for the entry screenshots.
// Each scene steps the REAL game forward on fixed ticks with the
// autopilot flying, then composes one readable frame: ship, named sites,
// a resource figure and a survey log, every time.

import { CONFIG } from './config.js';
import { autopilotInput } from './ship.js';
import { stepWorld } from './loop.js';

const DT = CONFIG.shots.dt;

// The frame the shots are composed for.
const FRAME_W = 1280;
const FRAME_H = 800;

// Run the live game forward a fixed number of ticks, autopilot at the
// helm, stopping early if the expedition ends.
function simulate(state, ticks) {
  for (let i = 0; i < ticks; i++) {
    if (state.expeditionOver) break;
    const input = autopilotInput(state, DT);
    stepWorld(state, input, DT);
  }
}

function revealed(state) {
  return state.world.sites.filter((s) => s.revealed);
}

function countRevealed(state) {
  return revealed(state).length;
}

function findChoir(state) {
  return state.world.sites.find((s) => s.kind === 'choir');
}

// Where a site's name tag sits in world space.
function labelPoint(site) {
  return { x: site.x, y: site.y - site.radius - 30 };
}

// Shift the ship (and therefore the camera, which tracks it) until every
// given point lands inside its readable screen box. Each point carries
// the screen rectangle it must stay within; the ship point itself is
// included so the ship stays clear of the log panel too.
function shiftForChrome(state, points) {
  for (let pass = 0; pass < 3; pass++) {
    const camX = cameraX(state);
    const camY = cameraY(state);
    let dx = 0;
    let dy = 0;
    for (const p of points) {
      const px = p.x - camX;
      const py = p.y - camY;
      if (px < p.minX) dx -= p.minX - px;
      if (px > p.maxX) dx += px - p.maxX;
      if (py < p.minY) dy -= p.minY - py;
      if (py > p.maxY) dy += py - p.maxY;
    }
    if (dx === 0 && dy === 0) break;
    state.ship.x = clamp(state.ship.x + dx, 40, CONFIG.worldWidth - 40);
    state.ship.y = clamp(state.ship.y + dy, 40, CONFIG.worldHeight - 40);
  }
}

function cameraX(state) {
  const maxX = Math.max(0, CONFIG.worldWidth - FRAME_W);
  return Math.min(Math.max(state.ship.x - FRAME_W / 2, 0), maxX);
}

function cameraY(state) {
  const maxY = Math.max(0, CONFIG.worldHeight - FRAME_H);
  return Math.min(Math.max(state.ship.y - FRAME_H / 2, 0), maxY);
}

function chromeBox() {
  // 840, not 850: the renderer draws a label only while its centre is
  // strictly inside 850, so the frame must stop a little short of the
  // edge or the tag lands exactly on it and vanishes.
  return { minX: 60, maxX: 840, minY: 170, maxY: 730 };
}

// Frame two places side by side: park the ship halfway between them,
// nudge it until both name tags clear the HUD chrome, then aim the ship
// at the second place under thrust.
function framePair(state, first, second) {
  state.ship.x = (first.x + second.x) / 2;
  state.ship.y = (first.y + second.y) / 2;
  const box = chromeBox();
  shiftForChrome(state, [
    { ...labelPoint(first), ...box },
    { ...labelPoint(second), ...box },
    { x: state.ship.x, y: state.ship.y, minX: 200, maxX: 900, minY: 200, maxY: 720 },
  ]);
  const dx = second.x - state.ship.x;
  const dy = second.y - state.ship.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = 140;
  state.ship.vx = (dx / len) * speed;
  state.ship.vy = (dy / len) * speed;
  state.ship.angle = Math.atan2(dy, dx);
  state.ship.thrusting = true;
}

function setCourse(state, site) {
  state.course = { x: site.x, y: site.y };
}

// If the Choir was already charted, wind that one survey back out so the
// frame shows the approach instead of the aftermath: the site uncharts,
// its cores and relic come off the tally, its log line goes away, and
// the expedition is un-ended.
function unwindChoir(state) {
  const choir = findChoir(state);
  if (!choir || !choir.surveyed) return;
  choir.surveyed = false;
  choir.discovery = null;
  state.surveyedCount = Math.max(0, state.surveyedCount - 1);
  state.cores = Math.max(0, state.cores - choir.cores);
  state.relics = Math.max(0, state.relics - choir.relics);
  state.log = state.log.filter((entry) => {
    const words = entry.text ?? entry.message ?? String(entry);
    return !(words.includes('answered') && words.includes('Starfall Choir'));
  });
  state.expeditionOver = false;
  state.won = false;
}

// Fly the game until enough of the sector is charted for the deep scenes,
// then hand back the Choir, revealed and ready to frame.
function prepareDeepScene(state, ticks) {
  simulate(state, ticks);
  if (state.surveyedCount < 6) simulate(state, CONFIG.shots.choirTicks);
  // If the autopilot already answered the Choir, the run ended early
  // with the richest finds still ahead: fly on past the win, two legs
  // at most, so the tally keeps growing. The Choir survey itself is
  // wound back out below, leaving the approach as the frame.
  let legs = 0;
  while (state.expeditionOver && legs < 2) {
    state.expeditionOver = false;
    state.won = false;
    state.lost = false;
    simulate(state, CONFIG.shots.choirTicks);
    legs++;
  }
  // Still no artefact in the tally? Keep flying while the expedition
  // is open until one turns up, two legs at most.
  legs = 0;
  while (state.relics === 0 && legs < 2 && !state.expeditionOver) {
    simulate(state, CONFIG.shots.choirTicks);
    legs++;
  }
  unwindChoir(state);
  const choir = findChoir(state);
  choir.revealed = true;
  return choir;
}

function sceneLaunch(state) {
  simulate(state, CONFIG.shots.launchTicks);

  const giants = revealed(state).filter((s) => s.kind === 'giant');
  const station = state.world.station;
  let giant = null;
  let best = Infinity;
  for (const g of giants) {
    const d = Math.hypot(g.x - station.x, g.y - station.y);
    if (d < best) {
      best = d;
      giant = g;
    }
  }
  if (!giant) {
    const seen = revealed(state);
    giant = seen.length ? seen[0] : null;
  }
  if (!giant) {
    // Nothing lit up yet: light the nearest giant ourselves so the
    // cover still shows the station beside a ringed world.
    let nearest = null;
    let near = Infinity;
    for (const s of state.world.sites) {
      if (s.kind !== 'giant') continue;
      const d = Math.hypot(s.x - station.x, s.y - station.y);
      if (d < near) {
        near = d;
        nearest = s;
      }
    }
    nearest.revealed = true;
    giant = nearest;
  }

  framePair(state, station, giant);
  if (state.ship.fuel < 82) state.ship.fuel = 82;
  state.surveyTarget = null;
  state.survey.progress = 0;
  state.survey.site = null;
  state.scan.active = true;
  state.scan.r = 340;
  state.scan.maxR = 950;
  state.scan.x = state.ship.x;
  state.scan.y = state.ship.y;
}

function sceneSurvey(state) {
  simulate(state, CONFIG.shots.surveyTicks);

  let target = null;
  let best = Infinity;
  for (const s of revealed(state)) {
    if (s.surveyed) continue;
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < best) {
      best = d;
      target = s;
    }
  }
  if (!target) {
    // Everything seen is already charted: reveal the closest uncharted
    // place so there is still a survey to show.
    for (const s of state.world.sites) {
      if (s.surveyed) continue;
      const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
      if (d < best) {
        best = d;
        target = s;
      }
    }
    target.revealed = true;
  }

  const orbit = target.radius + CONFIG.survey.orbitPad;
  state.ship.x = target.x - 0.75 * orbit;
  state.ship.y = target.y + 0.55 * orbit;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  state.ship.thrusting = false;
  state.surveyTarget = target;
  state.survey.site = target;
  state.survey.progress = 0.55;
  setCourse(state, target);

  // Keep the target's tag and any close neighbour's tag inside the
  // readable area, with only a small nudge so the ship stays on its
  // orbit ring.
  const box = chromeBox();
  const points = [{ ...labelPoint(target), ...box }];
  let neighbour = null;
  let near = Infinity;
  for (const s of revealed(state)) {
    if (s === target) continue;
    const d = Math.hypot(s.x - target.x, s.y - target.y);
    if (d < 800 && d < near) {
      near = d;
      neighbour = s;
    }
  }
  if (neighbour) points.push({ ...labelPoint(neighbour), ...box });
  const beforeX = state.ship.x;
  const beforeY = state.ship.y;
  shiftForChrome(state, points);
  const moved = Math.hypot(state.ship.x - beforeX, state.ship.y - beforeY);
  if (moved > 160) {
    const k = 160 / moved;
    state.ship.x = beforeX + (state.ship.x - beforeX) * k;
    state.ship.y = beforeY + (state.ship.y - beforeY) * k;
  }
}

function sceneChoir(state) {
  const choir = prepareDeepScene(state, CONFIG.shots.choirTicks);

  // The most horizontal revealed neighbour within reach: a frame that
  // reads left-to-right instead of diagonally.
  let neighbour = null;
  let bestScore = Infinity;
  for (const s of revealed(state)) {
    if (s === choir) continue;
    const d = Math.hypot(s.x - choir.x, s.y - choir.y);
    if (d > 1000) continue;
    const score = Math.abs(s.y - choir.y) + 0.15 * d;
    if (score < bestScore) {
      bestScore = score;
      neighbour = s;
    }
  }
  if (!neighbour) {
    let near = Infinity;
    for (const s of revealed(state)) {
      if (s === choir) continue;
      const d = Math.hypot(s.x - choir.x, s.y - choir.y);
      if (d < near) {
        near = d;
        neighbour = s;
      }
    }
  }
  if (neighbour) {
    framePair(state, neighbour, choir);
  } else {
    state.ship.x = choir.x - 300;
    state.ship.y = choir.y + 180;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = Math.atan2(choir.y - state.ship.y, choir.x - state.ship.x);
    state.ship.thrusting = true;
  }
  state.surveyTarget = choir;
  state.survey.site = choir;
  state.survey.progress = 0.35;
  setCourse(state, choir);
}

function sceneChart(state) {
  const choir = prepareDeepScene(state, CONFIG.shots.chartTicks);
  state.chartOpen = true;
  setCourse(state, choir);
}

// Park the game as a still frame: no autopilot, no motion, no cards,
// no end screen, and the engine sound off.
function finish(state, name) {
  state.autopilot = false;
  state.frozen = true;
  state.discovery = null;
  state.expeditionOver = false;
  state.won = false;
  state.lost = false;
  if (state.audio && typeof state.audio.engine === 'function') state.audio.engine(false);
  console.info(
    '[shot] ' + name +
      ' seed=' + state.seed +
      ' surveyed=' + state.surveyedCount +
      ' log=' + state.log.length +
      ' cores=' + state.cores +
      ' relics=' + state.relics +
      ' fuel=' + Math.round(state.ship.fuel) +
      ' revealed=' + countRevealed(state),
  );
}

export function applyShot(state, name) {
  if (name === 'survey') sceneSurvey(state);
  else if (name === 'choir') sceneChoir(state);
  else if (name === 'chart') sceneChart(state);
  else sceneLaunch(state);
  finish(state, name);
}

function clamp(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}
