// STARFALL SURVEY — ship physics, input and the attract-mode autopilot.
// One job: move the Wrenlight, and fly it for the player until they take over.
import { CONFIG } from './config.js';

/** Fresh ship state, parked beside Ember Station. */
export function createShip(station) {
  return {
    x: station.x + 210,
    y: station.y - 130,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: CONFIG.ship.startFuel,
    maxFuel: CONFIG.ship.startFuel,
    hull: CONFIG.ship.startHull,
    maxHull: CONFIG.ship.startHull,
    thrusting: false,
    braking: false,
    invulnerableUntil: 0,
    trail: [],
  };
}

export function engineLevel(state) {
  return state.upgrades.engine;
}
export function scannerRadius(state) {
  return CONFIG.scan.baseRadius + state.upgrades.scanner * CONFIG.scan.radiusPerLevel;
}
export function thrustAccel(state) {
  return CONFIG.ship.accel * (1 + 0.12 * state.upgrades.engine);
}

/** One fixed physics step. `input` holds the held keys; `now` is mission time. */
export function stepShip(state, input, dt, now) {
  const ship = state.ship;
  const accel = thrustAccel(state);

  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    ship.fuel = Math.max(0, ship.fuel - CONFIG.ship.thrustFuel * dt);
    ship.thrusting = true;
    spawnTrail(state, dt);
  } else {
    ship.thrusting = false;
  }
  if (input.left) ship.angle -= CONFIG.ship.turnRate * dt;
  if (input.right) ship.angle += CONFIG.ship.turnRate * dt;
  if (input.brake) {
    const damp = Math.exp(-2.2 * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    ship.fuel = Math.max(0, ship.fuel - CONFIG.ship.brakeFuel * dt);
    ship.braking = true;
  } else {
    ship.braking = false;
  }

  // Drift: gentle damping, then a soft speed cap.
  const drag = Math.exp(-CONFIG.ship.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.ship.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.ship.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.ship.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, ship.x));
  ship.y = Math.max(40, Math.min(CONFIG.worldHeight - 40, ship.y));

  // Engine trail fades out behind the ship.
  for (const p of ship.trail) p.life -= dt;
  ship.trail = ship.trail.filter((p) => p.life > 0);

  // Asteroid impacts: hull damage, a bounce, and a second of grace.
  if (now >= ship.invulnerableUntil) {
    for (const field of state.world.fields) {
      for (const rock of field.rocks) {
        const rx = field.x + rock.ox + Math.sin(now * rock.speed + rock.phase) * 26;
        const ry = field.y + rock.oy + Math.cos(now * rock.speed + rock.phase) * 26;
        if (Math.hypot(ship.x - rx, ship.y - ry) < rock.r + CONFIG.ship.radius) {
          ship.hull = Math.max(0, ship.hull - CONFIG.asteroids.damage);
          ship.invulnerableUntil = now + CONFIG.asteroids.invulnerableSec;
          const push = Math.atan2(ship.y - ry, ship.x - rx);
          ship.vx += Math.cos(push) * 160;
          ship.vy += Math.sin(push) * 160;
          state.events.push({ type: 'impact', text: `Hull strike — ${CONFIG.asteroids.damage} damage` });
          return;
        }
      }
    }
  }
}

function spawnTrail(state, dt) {
  const ship = state.ship;
  const back = ship.angle + Math.PI;
  ship.trail.push({
    x: ship.x + Math.cos(back) * 20 + (Math.random() - 0.5) * 8,
    y: ship.y + Math.sin(back) * 20 + (Math.random() - 0.5) * 8,
    life: 0.7,
    max: 0.7,
  });
  if (ship.trail.length > 60) ship.trail.shift();
}

/**
 * Attract-mode autopilot: flies the ship and surveys on its own, so the game is
 * visibly alive within two seconds of load. Returns the input it wants this tick.
 * Any real input from the player switches it off (see main.js).
 */
export function autopilotInput(state, dt) {
  const ship = state.ship;
  const input = { thrust: false, left: false, right: false, brake: false, scan: false, survey: false };
  const station = state.world.station;

  // Low fuel: head home and dock. The dock refuels automatically.
  const distStation = Math.hypot(station.x - ship.x, station.y - ship.y);
  if (ship.fuel < CONFIG.autopilot.refuelBelow && distStation > 130) {
    return steerTo(state, station.x, station.y, input);
  }
  if (distStation < 130 && ship.fuel < ship.maxFuel - 2) {
    state.docked = true; // docked: the survey channel refuels while parked
    input.survey = true;
    return input;
  }
  if (state.docked) state.docked = false; // tanks full — leave the dock

  // Find the nearest revealed, unsurveyed site; scan whenever the pulse is
  // ready, so the route itself keeps revealing the sector. The autopilot keeps
  // its target until it is surveyed — chasing every new blip never lands one.
  let target = state.autoTarget;
  if (!target || target.surveyed || !target.revealed) {
    target = null;
    let bestD = Infinity;
    for (const site of state.world.sites) {
      if (!site.revealed || site.surveyed) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < bestD) { bestD = d; target = site; }
    }
    state.autoTarget = target;
  }
  input.scan = true;
  if (!target) {
    // Nothing in view: sweep the sector on a search grid, scanning as we go.
    // (Sitting at the centre scans nothing — the sites are all out of range.)
    return searchSweep(state, input);
  }

  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const orbit = target.radius + CONFIG.survey.orbitPad;
  if (dist > orbit + 10) return steerTo(state, target.x, target.y, input);
  // Inside the orbit ring: hold still and survey.
  input.brake = true;
  input.survey = true;
  return input;
}

/** A search grid over the sector: waypoints the autopilot sweeps when nothing is in view. */
const SEARCH_POINTS = [];
for (const gx of [900, 2000, 3100, 4200]) {
  for (const gy of [800, 1800, 2800]) SEARCH_POINTS.push({ x: gx, y: gy });
}

function searchSweep(state, input) {
  if (!state.searchVisited) state.searchVisited = new Set();
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < SEARCH_POINTS.length; i++) {
    if (state.searchVisited.has(i)) continue;
    const p = SEARCH_POINTS[i];
    const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
    if (d < bestD) { bestD = d; best = { i, p }; }
  }
  if (!best) {
    // Whole grid swept: start over — a fresh sweep catches anything missed.
    state.searchVisited = new Set();
    return searchSweep(state, input);
  }
  if (bestD < 260) {
    state.searchVisited.add(best.i);
    return searchSweep(state, input);
  }
  return steerTo(state, best.p.x, best.p.y, input);
}

/** Steer toward a point: turn to face it, thrust when aligned, brake in time to stop. */
function steerTo(state, tx, ty, input) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > 0.12) input.right = true;
  else if (diff < -0.12) input.left = true;
  // Speed-aware approach: brake once the stopping distance covers the gap,
  // so the ship arrives gently instead of oscillating past its target.
  const speed = Math.hypot(ship.vx, ship.vy);
  const stopDist = speed / 2.2 + 30;
  // Close approach: kill orbital velocity first, then creep in slowly —
  // otherwise the ship just circles its target forever at speed.
  if (dist < 500 && speed > 130) {
    input.brake = true;
    return input;
  }
  if (dist > stopDist && Math.abs(diff) < 0.35 && speed < 300) input.thrust = true;
  if (dist < stopDist) input.brake = true;
  return input;
}
