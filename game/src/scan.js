// STARFALL SURVEY — scan pulse and the survey channel. One job: reveal what
// hides in the dark, and hold an orbit long enough to chart it.
import { CONFIG } from './config.js';
import { scannerRadius } from './ship.js';
import { completeSurvey } from './discoveries.js';

/** Start a scan pulse from the ship, if the cooldown allows it. */
export function tryScan(state, now) {
  if (state.scan.cooldownUntil > now) return false;
  state.scan.active = true;
  state.scan.r = 0;
  state.scan.maxR = scannerRadius(state);
  state.scan.x = state.ship.x;
  state.scan.y = state.ship.y;
  state.scan.cooldownUntil = now + CONFIG.scan.cooldownSec;
  state.audio.scan();
  return true;
}

/** Advance the scan pulse; reveal every site the ring passes. */
export function updateScan(state, dt, now) {
  if (!state.scan.active) return;
  state.scan.r += 1050 * dt;
  for (const site of state.world.sites) {
    if (site.revealed) continue;
    const d = Math.hypot(site.x - state.scan.x, site.y - state.scan.y);
    if (d <= state.scan.r + CONFIG.scan.revealMargin) {
      site.revealed = true;
      state.events.push({ type: 'reveal', text: `Signal found — ${site.name}` });
      state.audio.ping();
    }
  }
  if (state.scan.r >= state.scan.maxR) state.scan.active = false;
}

/**
 * The survey channel: hold E inside a site's orbit ring for channelSec seconds.
 * While docked at Ember Station the same hold refuels the ship instead.
 */
export function updateSurvey(state, input, dt, now) {
  const ship = state.ship;
  const station = state.world.station;
  const distStation = Math.hypot(station.x - ship.x, station.y - ship.y);

  if (state.docked) {
    if (ship.fuel < ship.maxFuel) {
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + CONFIG.station.refuelRate * dt);
    }
    ship.vx *= Math.exp(-3 * dt);
    ship.vy *= Math.exp(-3 * dt);
    return;
  }

  // Nearest revealed, unsurveyed site whose orbit ring we are inside.
  let target = null;
  let bestD = Infinity;
  for (const site of state.world.sites) {
    if (!site.revealed || site.surveyed) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    const orbit = site.radius + CONFIG.survey.orbitPad;
    if (d <= orbit + 40 && d < bestD) { bestD = d; target = site; }
  }
  state.surveyTarget = target;

  if (target && input.survey) {
    state.survey.progress += dt / CONFIG.survey.channelSec;
    state.survey.site = target;
    if (state.survey.progress >= 1) {
      state.survey.progress = 0;
      completeSurvey(state, target, now);
    }
  } else {
    state.survey.progress = Math.max(0, state.survey.progress - dt * 1.5);
    if (!target) state.survey.site = null;
  }

  // Out of fuel, far from any fuel source: the expedition is lost.
  if (ship.fuel <= 0 && distStation > CONFIG.station.dockRadius + 40 && !state.expeditionOver) {
    const nearGiant = state.world.sites.some(
      (s) => s.kind === 'giant' && s.revealed && Math.hypot(s.x - ship.x, s.y - ship.y) < s.radius + 320,
    );
    if (!nearGiant) {
      state.expeditionOver = true;
      state.lost = true;
      state.audio.lost();
    }
  }
}
