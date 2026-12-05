// STARFALL SURVEY — the DOM HUD. One job: keep every number and log line crisp
// at small size, so the screenshots read as a complete exploration game.
import { CONFIG } from './config.js';
import { upgradeCost, buyUpgrade, repairHull, TRACKS } from './upgrades.js';
import { missionLine } from './discoveries.js';

let els = null;
let minimap = null;
let lastLogLength = -1;
let dockBuilt = false;

/** Cache the HUD elements once the page has them. */
export function initHud() {
  els = {
    fuelBar: document.getElementById('fuel-bar'),
    fuelText: document.getElementById('fuel-text'),
    hullBar: document.getElementById('hull-bar'),
    hullText: document.getElementById('hull-text'),
    sitesText: document.getElementById('sites-text'),
    missionText: document.getElementById('mission-text'),
    coresText: document.getElementById('cores-text'),
    relicsText: document.getElementById('relics-text'),
    logList: document.getElementById('log-list'),
    prompt: document.getElementById('prompt'),
    minimapWrap: document.getElementById('minimap-wrap'),
    titleChip: document.getElementById('title-chip'),
    discovery: document.getElementById('discovery'),
    dock: document.getElementById('dock'),
    endScreen: document.getElementById('end-screen'),
  };
  minimap = document.getElementById('minimap');
}

/** Refresh bars, counters and the context prompt every frame. */
export function updateHud(state) {
  if (!els) return;
  const ship = state.ship;
  els.fuelBar.style.width = `${Math.max(0, (ship.fuel / ship.maxFuel) * 100)}%`;
  els.fuelText.textContent = `FUEL ${Math.round(ship.fuel)} / ${ship.maxFuel}`;
  els.fuelBar.classList.toggle('low', ship.fuel < 25);
  els.hullBar.style.width = `${Math.max(0, (ship.hull / ship.maxHull) * 100)}%`;
  els.hullText.textContent = `HULL ${Math.round(ship.hull)} / ${ship.maxHull}`;
  els.hullBar.classList.toggle('low', ship.hull < 30);
  els.sitesText.textContent = `SITES CHARTED ${state.surveyedCount} / ${CONFIG.siteCount}`;
  els.missionText.textContent = missionLine(state);
  els.coresText.textContent = `⬡ ${state.cores}`;
  els.relicsText.textContent = `◆ ${state.relics}`;

  if (state.log.length !== lastLogLength) {
    lastLogLength = state.log.length;
    const tail = state.log.slice(-6);
    els.logList.innerHTML = '';
    for (const entry of tail) {
      const li = document.createElement('li');
      const time = document.createElement('span');
      time.className = 'log-time';
      time.textContent = entry.t;
      li.appendChild(time);
      li.appendChild(document.createTextNode(` ${entry.text}`));
      els.logList.appendChild(li);
    }
  }

  els.prompt.textContent = contextPrompt(state);
  // The sector chart is the map: the minimap hides while it is open.
  if (els.minimapWrap) els.minimapWrap.style.display = state.chartOpen ? 'none' : '';
  drawMinimap(state);
  updateDiscovery(state);
  updateDock(state);
  updateEndScreen(state);
}

function contextPrompt(state) {
  if (state.expeditionOver) return state.won ? 'EXPEDITION COMPLETE — press R to fly again' : 'EXPEDITION LOST — press R to fly again';
  if (state.docked) return 'DOCKED — buy upgrades below, or press E to undock';
  if (state.surveyTarget && state.survey.progress > 0) {
    return `SURVEYING ${state.surveyTarget.name.toUpperCase()} — ${Math.round(state.survey.progress * 100)}%`;
  }
  if (state.surveyTarget) return `E — SURVEY ${state.surveyTarget.name.toUpperCase()}`;
  const station = state.world.station;
  const dStation = Math.hypot(station.x - state.ship.x, station.y - state.ship.y);
  if (dStation < CONFIG.station.dockRadius) return 'E — DOCK AT EMBER STATION';
  if (state.ship.fuel < 25) return 'LOW FUEL — reach Ember Station or skim a gas giant';
  if (state.autopilot) return 'AUTOPILOT SURVEYING — any key takes the helm';
  return 'SPACE — SCAN PULSE    ·    E — SURVEY    ·    M — SECTOR CHART';
}

function drawMinimap(state) {
  if (!minimap) return;
  const ctx = minimap.getContext('2d');
  const w = minimap.width;
  const h = minimap.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(6, 10, 26, 0.85)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(140, 200, 255, 0.35)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  const sx = w / CONFIG.worldWidth;
  const sy = h / CONFIG.worldHeight;

  // Course line first, so it sits under the dots.
  if (state.course) {
    ctx.strokeStyle = 'rgba(255, 214, 130, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(state.ship.x * sx, state.ship.y * sy);
    ctx.lineTo(state.course.x * sx, state.course.y * sy);
    ctx.stroke();
  }
  // Station.
  ctx.fillStyle = '#ffd682';
  ctx.beginPath();
  ctx.arc(state.world.station.x * sx, state.world.station.y * sy, 3, 0, Math.PI * 2);
  ctx.fill();
  // Sites: gold when surveyed, coloured when revealed, faint dot when not.
  for (const site of state.world.sites) {
    if (!site.revealed) {
      ctx.fillStyle = 'rgba(159, 180, 216, 0.35)';
      ctx.fillRect(site.x * sx - 1, site.y * sy - 1, 2, 2);
      continue;
    }
    ctx.fillStyle = site.surveyed ? '#ffd682' : site.color;
    ctx.beginPath();
    ctx.arc(site.x * sx, site.y * sy, site.surveyed ? 3 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // The ship, always on top.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(state.ship.x * sx, state.ship.y * sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(state.ship.x * sx, state.ship.y * sy, 6, 0, Math.PI * 2);
  ctx.stroke();
}

function updateDiscovery(state) {
  if (!els.discovery) return;
  const card = state.discovery;
  if (!card || state.missionClock > card.until) {
    els.discovery.classList.add('hidden');
    return;
  }
  els.discovery.classList.remove('hidden');
  els.discovery.querySelector('.discovery-site').textContent = `${card.site.name.toUpperCase()} — ${card.site.label.toUpperCase()}`;
  els.discovery.querySelector('.discovery-text').textContent = card.text;
  const relicBit = card.site.relics > 0 ? `  ·  +${card.site.relics} ◆ RELIC${card.site.relics > 1 ? 'S' : ''}` : '';
  els.discovery.querySelector('.discovery-reward').textContent = `+${card.site.cores} DATA CORES ⬡${relicBit}`;
}

function updateDock(state) {
  if (!els.dock) return;
  if (!state.docked) {
    els.dock.classList.add('hidden');
    return;
  }
  els.dock.classList.remove('hidden');
  if (!dockBuilt) {
    dockBuilt = true;
    const list = els.dock.querySelector('.dock-tracks');
    for (const track of TRACKS) {
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.innerHTML = `<span class="dock-name">${track.name}</span><span class="dock-blurb">${track.blurb}</span>`;
      const btn = document.createElement('button');
      btn.dataset.track = track.key;
      btn.addEventListener('click', () => {
        if (window.__starfall) buyUpgrade(window.__starfall, track.key);
      });
      row.appendChild(btn);
      list.appendChild(row);
    }
    els.dock.querySelector('.dock-repair').addEventListener('click', () => {
      if (window.__starfall) repairHull(window.__starfall);
    });
    els.dock.querySelector('.dock-leave').addEventListener('click', () => {
      if (window.__starfall) window.__starfall.docked = false;
    });
  }
  // Refresh costs and levels every frame while open.
  const rows = els.dock.querySelectorAll('.dock-row');
  rows.forEach((row, i) => {
    const track = TRACKS[i];
    const btn = row.querySelector('button');
    const cost = upgradeCost(state, track.key);
    const level = state.upgrades[track.key];
    const pips = '●'.repeat(level) + '○'.repeat(track.max - level);
    if (cost === null) {
      btn.textContent = 'MAXED';
      btn.disabled = true;
    } else {
      btn.textContent = `BUY ${cost} ⬡`;
      btn.disabled = state.cores < cost;
    }
    row.querySelector('.dock-name').textContent = `${track.name} ${pips}`;
  });
  const repair = els.dock.querySelector('.dock-repair');
  const hullFull = state.ship.hull >= state.ship.maxHull;
  repair.textContent = hullFull ? 'HULL FULL' : `REPAIR HULL — ${CONFIG.station.repairCost} ⬡`;
  repair.disabled = hullFull || state.cores < CONFIG.station.repairCost;
  els.dock.querySelector('.dock-cores').textContent = `${state.cores} ⬡  ·  ${state.relics} ◆`;
  els.dock.querySelector('.dock-fuel').textContent = `FUEL ${Math.round(state.ship.fuel)} / ${state.ship.maxFuel} — refuelling…`;
}

function updateEndScreen(state) {
  if (!els.endScreen) return;
  if (!state.expeditionOver) {
    els.endScreen.classList.add('hidden');
    return;
  }
  els.endScreen.classList.remove('hidden');
  const title = els.endScreen.querySelector('.end-title');
  const body = els.endScreen.querySelector('.end-body');
  if (state.won) {
    title.textContent = 'THE STARFALL CHOIR ANSWERS';
    title.classList.add('won');
  } else {
    title.textContent = 'EXPEDITION LOST';
    title.classList.remove('won');
  }
  const mins = Math.floor(state.missionClock / 60);
  const secs = Math.floor(state.missionClock % 60);
  body.textContent = `${state.surveyedCount} / ${CONFIG.siteCount} sites charted · ${state.cores} ⬡ Data Cores · ${state.relics} ◆ Relics · ${mins}m ${secs}s in the Reach — press R to fly again`;
}
