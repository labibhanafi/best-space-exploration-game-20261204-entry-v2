// STARFALL SURVEY — boot and the game loop. One job: own the state, read the
// player's hands, and run the world at a fixed step.
import { CONFIG } from './config.js';
import { generateSector } from './world.js';
import { createShip, autopilotInput } from './ship.js';
import { render } from './render.js';
import { initHud, updateHud } from './hud.js';
import { createAudio } from './audio.js';
import { stepWorld } from './loop.js';
import { applyShot } from './shots.js';
import { buyUpgrade, TRACKS } from './upgrades.js';
import { logLine } from './discoveries.js';

/** A fresh expedition: sector, ship, and every counter at zero. */
export function createState(seed) {
  const world = generateSector(seed);
  const state = {
    seed,
    world,
    ship: createShip(world.station),
    cores: 0,
    relics: 0,
    surveyedCount: 0,
    log: [],
    events: [],
    scan: { active: false, r: 0, maxR: 0, x: 0, y: 0, cooldownUntil: 0 },
    survey: { progress: 0, site: null },
    surveyTarget: null,
    upgrades: { engine: 0, scanner: 0, plating: 0, tanks: 0 },
    docked: false,
    chartOpen: false,
    autopilot: true,
    autoTarget: null, // the site the autopilot is committed to surveying
    course: null,
    discovery: null,
    missionClock: 0,
    expeditionOver: false,
    won: false,
    lost: false,
    frozen: false,
    audio: createAudio(),
  };
  logLine(state, 'Departed Ember Station — the Ashen Reach awaits');
  return state;
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shotName = params.get('shot');
let state = createState(seed);
window.__starfall = state;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// The held keys, as the game reads them each tick.
const keys = new Set();
function heldInput() {
  return {
    thrust: keys.has('KeyW') || keys.has('ArrowUp'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    scan: keys.has('Space'),
    survey: keys.has('KeyE'),
  };
}

function takeHelm() {
  if (!state.autopilot) return;
  state.autopilot = false;
  const chip = document.getElementById('title-chip');
  if (chip) chip.classList.add('faded');
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  state.audio.wake();
  takeHelm();
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyM') {
    state.chartOpen = !state.chartOpen;
  }
  if (e.code === 'KeyR' && state.expeditionOver) {
    restart();
  }
  if (e.code === 'KeyE') {
    const station = state.world.station;
    const d = Math.hypot(station.x - state.ship.x, station.y - state.ship.y);
    if (d < CONFIG.station.dockRadius) state.docked = !state.docked;
  }
  if ((e.code === 'KeyW' || e.code === 'ArrowUp') && state.docked) {
    state.docked = false; // thrusting away leaves the dock
  }
  if (state.docked && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
    const track = TRACKS[Number(e.code.slice(-1)) - 1];
    if (track) buyUpgrade(state, track.key);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// Click a revealed site to plot a course to it; click empty space to clear it.
canvas.addEventListener('mousedown', (e) => {
  state.audio.wake();
  takeHelm();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const camX = Math.max(canvas.width / 2, Math.min(CONFIG.worldWidth - canvas.width / 2, state.ship.x));
  const camY = Math.max(canvas.height / 2, Math.min(CONFIG.worldHeight - canvas.height / 2, state.ship.y));
  const wx = sx + camX - canvas.width / 2;
  const wy = sy + camY - canvas.height / 2;
  let best = null;
  let bestD = 70;
  for (const site of state.world.sites) {
    if (!site.revealed) continue;
    const d = Math.hypot(site.x - wx, site.y - wy);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (best) {
    state.course = { x: best.x, y: best.y };
    state.events.push({ type: 'course', text: `Course plotted — ${best.name}` });
  } else {
    state.course = null;
  }
});

function restart() {
  const keepSeed = state.seed;
  state = createState(keepSeed);
  window.__starfall = state;
  keys.clear();
}

initHud();

if (shotName) {
  // Deterministic screenshot scene: the real game, stepped forward and frozen.
  applyShot(state, shotName);
  render(state, ctx, canvas.width, canvas.height);
  updateHud(state);
} else {
  // The live game: fixed-step simulation, rendered every animation frame.
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      if (!state.expeditionOver) {
        const input = state.autopilot ? autopilotInput(state, STEP) : heldInput();
        stepWorld(state, input, STEP);
      }
      acc -= STEP;
    }
    render(state, ctx, canvas.width, canvas.height);
    updateHud(state);
  }
  requestAnimationFrame(frame);
}
