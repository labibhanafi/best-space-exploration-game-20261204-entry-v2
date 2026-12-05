// STARFALL SURVEY — the DOM heads-up display: bars, counters, the survey
// log, the context prompt, the minimap, and the dock / discovery / end
// cards. The canvas draws the world; this file draws the paperwork.

import { CONFIG } from './config.js';
import { missionLine, missionTime } from './discoveries.js';
import { TRACKS, upgradeCost, buyUpgrade, repairHull } from './upgrades.js';

// Cached element handles, grabbed once at boot.
let el = {};
// Minimap drawing context, cached with the elements.
let mapCtx = null;
// How many log lines were on screen last frame — the list only gets
// rebuilt when a new entry actually lands.
let shownLogLen = -1;
// The dock track rows are built once, then refreshed in place.
let dockRows = [];
let dockReady = false;

function $(id) {
  return document.getElementById(id);
}

function q(root, sel) {
  return root ? root.querySelector(sel) : null;
}

export function initHud() {
  el = {
    fuelBar: $('fuel-bar'),
    fuelText: $('fuel-text'),
    hullBar: $('hull-bar'),
    hullText: $('hull-text'),
    sitesText: $('sites-text'),
    missionText: $('mission-text'),
    coresText: $('cores-text'),
    relicsText: $('relics-text'),
    logList: $('log-list'),
    prompt: $('prompt'),
    minimapWrap: $('minimap-wrap'),
    minimap: $('minimap'),
    titleChip: $('title-chip'),
    discovery: $('discovery'),
    discoverySite: q($('discovery'), '.discovery-site'),
    discoveryText: q($('discovery'), '.discovery-text'),
    discoveryReward: q($('discovery'), '.discovery-reward'),
    dock: $('dock'),
    dockTracks: q($('dock'), '.dock-tracks'),
    dockRepair: q($('dock'), '.dock-repair'),
    dockLeave: q($('dock'), '.dock-leave'),
    dockCores: q($('dock'), '.dock-cores'),
    dockFuel: q($('dock'), '.dock-fuel'),
    endScreen: $('end-screen'),
    endTitle: q($('end-screen'), '.end-title'),
    endBody: q($('end-screen'), '.end-body'),
  };
  mapCtx = el.minimap ? el.minimap.getContext('2d') : null;

  buildDockTracks();
  wireDockButtons();
}

// Build one row per upgrade track: name, what it does, level pips, and a
// buy button that spends cores on the live game state. Built once; the
// numbers inside are refreshed every frame while docked.
function buildDockTracks() {
  if (dockReady || !el.dockTracks) return;
  dockReady = true;
  dockRows = TRACKS.map((track) => {
    const row = document.createElement('div');
    row.className = 'dock-track';

    const name = document.createElement('span');
    name.className = 'dock-track-name';
    name.textContent = track.name;

    const blurb = document.createElement('span');
    blurb.className = 'dock-track-blurb';
    blurb.textContent = track.blurb;

    const pips = document.createElement('span');
    pips.className = 'dock-track-pips';

    const buy = document.createElement('button');
    buy.className = 'dock-buy';
    buy.type = 'button';
    buy.addEventListener('click', () => {
      const live = window.__starfall;
      if (live) buyUpgrade(live, track.key);
    });

    row.append(name, blurb, pips, buy);
    el.dockTracks.appendChild(row);
    return { track, pips, buy };
  });
}

function wireDockButtons() {
  if (el.dockRepair) {
    el.dockRepair.addEventListener('click', () => {
      const live = window.__starfall;
      if (live) repairHull(live);
    });
  }
  if (el.dockLeave) {
    el.dockLeave.addEventListener('click', () => {
      const live = window.__starfall;
      if (live) live.docked = false;
    });
  }
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function setBar(node, fraction) {
  if (!node) return;
  const pct = Math.max(0, Math.min(100, fraction * 100));
  node.style.width = pct.toFixed(1) + '%';
}

export function updateHud(state) {
  const ship = state.ship;

  // Fuel and hull: bar width plus a plain count, with a low warning
  // class once either resource gets thin.
  setBar(el.fuelBar, ship.fuel / ship.maxFuel);
  setText(el.fuelText, 'FUEL ' + Math.floor(ship.fuel) + ' / ' + ship.maxFuel);
  if (el.fuelBar) el.fuelBar.classList.toggle('low', ship.fuel < 25);

  setBar(el.hullBar, ship.hull / ship.maxHull);
  setText(el.hullText, 'HULL ' + Math.floor(ship.hull) + ' / ' + ship.maxHull);
  if (el.hullBar) el.hullBar.classList.toggle('low', ship.hull < 30);

  setText(el.sitesText, 'SITES CHARTED ' + state.surveyedCount + ' / ' + CONFIG.siteCount);
  setText(el.missionText, missionLine(state));
  setText(el.coresText, '⬡ ' + state.cores);
  setText(el.relicsText, '◆ ' + state.relics);

  // The slim title chip fades away the moment the player takes the helm.
  if (el.titleChip && !state.autopilot) el.titleChip.classList.add('faded');

  refreshLog(state);
  refreshPrompt(state);
  drawMinimap(state);
  refreshDiscovery(state);
  refreshDock(state);
  refreshEnd(state);
}

// The survey log keeps only its newest six entries, newest last. Rebuild
// the list only when an entry was added, so the DOM is not churned every
// frame for text that never changed.
function refreshLog(state) {
  if (!el.logList) return;
  if (state.log.length === shownLogLen) return;
  shownLogLen = state.log.length;
  el.logList.innerHTML = '';
  const tail = state.log.slice(-6);
  for (const entry of tail) {
    const stamp = entry.t ?? entry.time ?? entry.seconds ?? 0;
    // Entries already carry a formatted stamp ("T+mm:ss"); only format
    // a raw number of seconds.
    const stampText = typeof stamp === 'string' ? stamp : 'T+' + missionTime(stamp);
    const words = entry.text ?? entry.message ?? String(entry);
    const item = document.createElement('li');
    item.textContent = stampText + ' ' + words;
    el.logList.appendChild(item);
  }
}

// One line of context under the HUD, chosen by what matters most right
// now: the end of the expedition first, then docking, then the survey in
// progress, then the nearest thing you can act on.
function refreshPrompt(state) {
  if (!el.prompt) return;
  const ship = state.ship;
  let line;

  if (state.won) {
    line = 'THE CHOIR ANSWERS — PRESS R TO FLY AGAIN';
  } else if (state.lost) {
    line = 'EXPEDITION LOST — PRESS R TO FLY AGAIN';
  } else if (state.docked) {
    line = 'DOCKED AT EMBER STATION — REFUEL · REPAIR · UPGRADE';
  } else if (state.surveyTarget) {
    const target = state.surveyTarget;
    if (state.survey && state.survey.progress > 0) {
      line = 'SURVEYING ' + target.name.toUpperCase() + ' — ' + Math.round(state.survey.progress * 100) + '%';
    } else {
      line = 'E — SURVEY ' + target.name.toUpperCase();
    }
  } else if (nearStation(state)) {
    line = 'E — DOCK AT EMBER STATION';
  } else if (ship.fuel < 25) {
    line = 'LOW FUEL — RETURN TO EMBER STATION TO REFUEL';
  } else if (state.autopilot) {
    line = 'AUTOPILOT FLYING THE WRENLIGHT — PRESS ANY KEY TO TAKE THE HELM';
  } else {
    line = 'W THRUST · A/D TURN · S BRAKE · SPACE SCAN · E SURVEY · M SECTOR CHART';
  }
  setText(el.prompt, line);
}

function nearStation(state) {
  const st = state.world.station;
  return Math.hypot(state.ship.x - st.x, state.ship.y - st.y) < CONFIG.station.dockRadius;
}

// A pocket map of the whole sector: the station, every site coloured by
// what you know about it, your course line, and your ship.
function drawMinimap(state) {
  if (!mapCtx || !el.minimap) return;
  if (el.minimapWrap) el.minimapWrap.style.display = state.chartOpen ? 'none' : '';

  const mw = el.minimap.width;
  const mh = el.minimap.height;
  const sx = mw / CONFIG.worldWidth;
  const sy = mh / CONFIG.worldHeight;

  mapCtx.clearRect(0, 0, mw, mh);
  mapCtx.fillStyle = 'rgba(6, 12, 24, 0.85)';
  mapCtx.fillRect(0, 0, mw, mh);
  mapCtx.strokeStyle = 'rgba(160, 190, 230, 0.35)';
  mapCtx.lineWidth = 1;
  mapCtx.strokeRect(0.5, 0.5, mw - 1, mh - 1);

  // Course line first, so the dots sit on top of it.
  if (state.course) {
    mapCtx.strokeStyle = 'rgba(242, 193, 78, 0.8)';
    mapCtx.setLineDash([4, 3]);
    mapCtx.beginPath();
    mapCtx.moveTo(state.ship.x * sx, state.ship.y * sy);
    mapCtx.lineTo(state.course.x * sx, state.course.y * sy);
    mapCtx.stroke();
    mapCtx.setLineDash([]);
  }

  // Station: a gold dot with a ring.
  const st = state.world.station;
  mapCtx.fillStyle = '#f2c14e';
  mapCtx.beginPath();
  mapCtx.arc(st.x * sx, st.y * sy, 3.5, 0, Math.PI * 2);
  mapCtx.fill();

  // Sites: gold once charted, their own colour once seen, a faint speck
  // while they are still just a rumour.
  for (const site of state.world.sites) {
    const px = site.x * sx;
    const py = site.y * sy;
    if (site.surveyed) {
      mapCtx.fillStyle = '#f2c14e';
    } else if (site.revealed) {
      mapCtx.fillStyle = site.color;
    } else {
      mapCtx.fillStyle = 'rgba(200, 210, 230, 0.28)';
    }
    mapCtx.beginPath();
    mapCtx.arc(px, py, site.surveyed ? 3 : 2.2, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // The ship: a white dot inside a thin ring.
  mapCtx.fillStyle = '#ffffff';
  mapCtx.beginPath();
  mapCtx.arc(state.ship.x * sx, state.ship.y * sy, 2.6, 0, Math.PI * 2);
  mapCtx.fill();
  mapCtx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  mapCtx.beginPath();
  mapCtx.arc(state.ship.x * sx, state.ship.y * sy, 5, 0, Math.PI * 2);
  mapCtx.stroke();
}

// The discovery card lingers for a few seconds after a survey lands:
// which place, what the survey found, and what it paid.
function refreshDiscovery(state) {
  if (!el.discovery) return;
  const d = state.discovery;
  const until = d ? (d.until ?? d.expires ?? d.expiresAt ?? Infinity) : Infinity;
  const visible = !!d && state.missionClock <= until;
  el.discovery.classList.toggle('hidden', !visible);
  if (!visible) return;

  const site = d.site || d;
  setText(el.discoverySite, (site.name || 'UNKNOWN SITE') + (site.label ? ' — ' + site.label : ''));
  setText(el.discoveryText, d.text || d.lore || d.message || '');
  // The payout rides on the surveyed site itself; a relic is flagged
  // whenever the site held one.
  const rewardCores = d.cores ?? d.reward ?? site.cores ?? 0;
  const hasRelic = d.relic ?? (site.relics > 0);
  let reward = '+' + rewardCores + ' DATA CORES ⬡';
  if (hasRelic) reward += ' · ◆ RELIC RECOVERED';
  setText(el.discoveryReward, reward);
}

// The dock panel: four upgrade tracks with live prices and pips, a repair
// button, and a way back out. Hidden whenever the ship is not docked.
function refreshDock(state) {
  if (!el.dock) return;
  el.dock.classList.toggle('hidden', !state.docked);
  if (!state.docked) return;

  for (const row of dockRows) {
    const level = state.upgrades[row.track.key] || 0;
    const maxed = level >= row.track.max;
    let pips = '';
    for (let i = 0; i < row.track.max; i++) pips += i < level ? '●' : '○';
    setText(row.pips, pips);
    if (maxed) {
      row.buy.textContent = 'MAXED';
      row.buy.disabled = true;
    } else {
      const cost = upgradeCost(state, row.track.key);
      row.buy.textContent = cost + ' ⬡';
      row.buy.disabled = state.cores < cost;
    }
  }

  if (el.dockRepair) {
    el.dockRepair.textContent = 'REPAIR HULL — ' + CONFIG.station.repairCost + ' ⬡';
    el.dockRepair.disabled =
      state.ship.hull >= state.ship.maxHull || state.cores < CONFIG.station.repairCost;
  }
  setText(el.dockCores, '⬡ ' + state.cores);
  setText(el.dockFuel, 'FUEL ' + Math.floor(state.ship.fuel) + ' / ' + state.ship.maxFuel);
}

// The end of the expedition, won or lost: a title, the tally, and the
// invitation to fly again.
function refreshEnd(state) {
  if (!el.endScreen) return;
  const over = state.won || state.lost;
  el.endScreen.classList.toggle('hidden', !over);
  if (!over) return;

  if (state.won) {
    setText(el.endTitle, 'THE STARFALL CHOIR ANSWERS');
    if (el.endTitle) el.endTitle.style.color = '#f2c14e';
  } else {
    setText(el.endTitle, 'EXPEDITION LOST');
    if (el.endTitle) el.endTitle.style.color = '#e05a5a';
  }
  setText(
    el.endBody,
    'SITES CHARTED ' + state.surveyedCount + ' / ' + CONFIG.siteCount +
      ' · ' + state.cores + ' DATA CORES ⬡ · ' + state.relics + ' RELICS ◆ · TIME ' +
      missionTime(state.missionClock) + ' — PRESS R TO FLY AGAIN',
  );
}
