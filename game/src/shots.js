// STARFALL SURVEY — deterministic screenshot scenes. One job: step the REAL
// game forward with the autopilot on fixed ticks, then compose each shot's frame
// from the live state — real log entries, real cores, real relics, real surveyed
// sites. Every frame must show ship, named sites, resources and the log at once.
// Usage: ?shot=launch|survey|choir|chart&seed=7
import { CONFIG } from './config.js';
import { autopilotInput } from './ship.js';
import { stepWorld } from './loop.js';

/** Run the game with the autopilot for `ticks` fixed steps. */
function simulate(state, ticks) {
  const dt = CONFIG.shots.dt;
  for (let i = 0; i < ticks; i++) {
    const input = autopilotInput(state, dt);
    stepWorld(state, input, dt);
    if (state.expeditionOver) break;
  }
}

function revealed(state) {
  return state.world.sites.filter((s) => s.revealed);
}

function firstGiant(state) {
  return revealed(state).find((s) => s.kind === 'giant' && !s.surveyed)
    || revealed(state).find((s) => s.kind === 'giant')
    || revealed(state)[0];
}

/** The revealed site nearest to `site` (other than itself), for framing a pair. */
function nearestRevealedTo(state, site) {
  let best = null;
  let bestD = Infinity;
  for (const s of revealed(state)) {
    if (s === site) continue;
    const d = Math.hypot(s.x - site.x, s.y - site.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/**
 * Place the ship between two named sites so both read in one frame, big.
 * The frame is 1280x800: keep labels below the title chip (y > 150), above the
 * prompt (y < 745), and left of the survey-log panel (x < 920); keep the ship
 * clear of the panel too. When the pair is wider than the safe band, the left
 * site wins and the right one bleeds toward the panel edge, never under it.
 */
function frameTwoSites(state, a, b) {
  const ship = state.ship;
  ship.x = (a.x + b.x) / 2;
  ship.y = (a.y + b.y) / 2;
  const sites = [a, b];
  const topLabel = Math.min(...sites.map((s) => 400 + (s.y - ship.y) - s.radius - 36));
  const bottomEdge = Math.max(...sites.map((s) => 400 + (s.y - ship.y) + s.radius + 10));
  const topNeed = 155 - topLabel;
  const bottomNeed = bottomEdge - 740;
  if (topNeed > 0 && bottomNeed > 0) ship.y -= topNeed;
  else {
    if (topNeed > 0) ship.y -= topNeed;
    if (bottomNeed > 0) ship.y += bottomNeed;
  }
  const rightEdge = Math.max(...sites.map((s) => 640 + (s.x - ship.x) + s.radius));
  const leftEdge = Math.min(...sites.map((s) => 640 + (s.x - ship.x) - s.radius));
  const rightNeed = rightEdge - 900;
  const leftNeed = 15 - leftEdge;
  if (rightNeed > 0 && leftNeed > 0) ship.x -= leftNeed;
  else {
    if (rightNeed > 0) ship.x += rightNeed;
    if (leftNeed > 0) ship.x -= leftNeed;
  }
  ship.vx = (b.x - a.x) * 0.12;
  ship.vy = (b.y - a.y) * 0.12;
  ship.angle = Math.atan2(b.y - a.y, b.x - a.x);
  ship.thrusting = true;
}

/** Compose one shot scene on a fresh state. Returns the state, frozen for capture. */
export function applyShot(state, name) {
  const ticks = {
    launch: CONFIG.shots.launchTicks,
    survey: CONFIG.shots.surveyTicks,
    choir: CONFIG.shots.choirTicks,
    chart: CONFIG.shots.chartTicks,
  }[name] ?? CONFIG.shots.launchTicks;

  simulate(state, ticks);

  // The Choir shot needs the deep signal: keep flying until 6 surveys land.
  if ((name === 'choir' || name === 'chart') && state.surveyedCount < CONFIG.deepSignalAfter) {
    simulate(state, 7200);
  }

  const ship = state.ship;
  const sites = revealed(state);

  if (name === 'launch') {
    // Cover: leaving Ember Station under thrust between the station and a
    // ringed giant, scan pulse out, log already full of finds.
    const giant = firstGiant(state);
    if (giant) frameTwoSites(state, state.world.station, giant);
    else if (sites.length > 0) frameTwoSites(state, state.world.station, sites[0]);
    ship.fuel = Math.max(ship.fuel, 82);
    state.surveyTarget = null;
    state.survey.site = null;
    state.survey.progress = 0;
    state.scan.active = true;
    state.scan.r = 340;
    state.scan.maxR = 950;
    state.scan.x = ship.x;
    state.scan.y = ship.y;
  } else if (name === 'survey') {
    // Mid-channel survey at a revealed, not-yet-surveyed world — the progress
    // ring half drawn, a second named world in the same frame, cores ticking.
    const target = revealed(state).find((s) => !s.surveyed) || firstGiant(state);
    if (target) {
      const orbit = target.radius + CONFIG.survey.orbitPad;
      ship.x = target.x - orbit * 0.75;
      ship.y = target.y + orbit * 0.55;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = Math.atan2(target.y - ship.y, target.x - ship.x);
      ship.thrusting = false;
      // Keep a near neighbour in the same frame, but only if its label can
      // stay inside the readable area: right of the log panel, left of the
      // edge, below the title chip, above the prompt.
      const other = nearestRevealedTo(state, target);
      if (other && Math.hypot(other.x - target.x, other.y - target.y) < 800) {
        const ox = 640 + (other.x - ship.x);
        const oy = 400 + (other.y - ship.y);
        const labelY = oy - other.radius - 36;
        const bottomEdge = oy + other.radius + 10;
        if (ox > 820) ship.x += ox - 820;
        if (ox < 110) ship.x -= 110 - ox;
        if (labelY < 155) ship.y -= 155 - labelY;
        if (bottomEdge > 740) ship.y += bottomEdge - 740;
      }
      // The target's own label must clear the log panel too.
      const tx = 640 + (target.x - ship.x);
      if (tx > 830) ship.x += tx - 830;
      state.surveyTarget = target;
      state.survey.site = target;
      state.survey.progress = 0.55;
      state.course = { x: target.x, y: target.y };
    }
  } else if (name === 'choir') {
    // Far corner at the Starfall Choir, log long, map mostly charted. If the
    // autopilot already answered the Choir during the sim, unwind just that
    // one survey so the shot shows the approach, not the end screen.
    const choir = state.world.sites.find((s) => s.kind === 'choir');
    if (choir && choir.surveyed) {
      choir.surveyed = false;
      choir.discovery = null;
      state.surveyedCount -= 1;
      state.cores -= choir.cores;
      state.relics -= choir.relics;
      const idx = state.log.findIndex((e) => e.text.includes('answered The Starfall Choir'));
      if (idx >= 0) state.log.splice(idx, 1);
      state.expeditionOver = false;
      state.won = false;
    }
    if (choir) {
      // Frame the Choir with its most horizontal charted neighbour, so both
      // labels stay inside the frame instead of one bleeding off the bottom.
      let other = null;
      let bestScore = Infinity;
      for (const s of revealed(state)) {
        if (s === choir) continue;
        const d = Math.hypot(s.x - choir.x, s.y - choir.y);
        if (d > 1000) continue;
        const score = Math.abs(s.y - choir.y) + d * 0.15;
        if (score < bestScore) { bestScore = score; other = s; }
      }
      if (other) frameTwoSites(state, other, choir);
      else {
        ship.x = choir.x - 340;
        ship.y = choir.y + 190;
        ship.vx = 60;
        ship.vy = -40;
        ship.angle = Math.atan2(choir.y - ship.y, choir.x - ship.x);
        ship.thrusting = true;
      }
      state.surveyTarget = choir;
      state.survey.site = choir;
      state.survey.progress = 0.35;
      state.course = { x: choir.x, y: choir.y };
    }
  } else if (name === 'chart') {
    // Sector chart overlay: the whole Reach, routes and legend at a glance.
    // If the autopilot already answered the Choir during the sim, unwind just
    // that one survey so the chart shows the expedition mid-flight, not won.
    const choir = state.world.sites.find((s) => s.kind === 'choir');
    if (choir && choir.surveyed) {
      choir.surveyed = false;
      choir.discovery = null;
      state.surveyedCount -= 1;
      state.cores -= choir.cores;
      state.relics -= choir.relics;
      const idx = state.log.findIndex((e) => e.text.includes('answered The Starfall Choir'));
      if (idx >= 0) state.log.splice(idx, 1);
      state.expeditionOver = false;
      state.won = false;
    }
    state.chartOpen = true;
    if (choir) state.course = { x: choir.x, y: choir.y };
  }

  state.autopilot = false;
  state.frozen = true;
  state.discovery = null; // a stale card would sit frozen over the frame
  state.expeditionOver = false;
  state.won = false;
  state.lost = false;
  state.audio.engine(false);
  console.info(`[shot] ${name} seed=${state.seed} surveyed=${state.surveyedCount} log=${state.log.length} cores=${state.cores} relics=${state.relics} fuel=${Math.round(state.ship.fuel)} revealed=${sites.length}`);
  return state;
}
