// STARFALL SURVEY — the dock and its upgrade tracks. One job: spend Data Cores
// on the four things that change how the next route feels.
import { CONFIG } from './config.js';

export const TRACKS = [
  { key: 'engine', name: 'ENGINE', blurb: '+12% thrust, less fuel per burn', max: 3 },
  { key: 'scanner', name: 'SCANNER', blurb: '+160 scan radius per level', max: 3 },
  { key: 'plating', name: 'PLATING', blurb: '+25 max hull per level', max: 3 },
  { key: 'tanks', name: 'FUEL TANKS', blurb: '+25 max fuel per level', max: 3 },
];

/** Core cost of the next level of a track, or null when maxed. */
export function upgradeCost(state, key) {
  const level = state.upgrades[key];
  const costs = CONFIG.upgrades[key];
  return level >= costs.length ? null : costs[level];
}

/** Buy one level if the ship can afford it. Returns true on a purchase. */
export function buyUpgrade(state, key) {
  const cost = upgradeCost(state, key);
  if (cost === null || state.cores < cost) return false;
  state.cores -= cost;
  state.upgrades[key] += 1;
  if (key === 'plating') {
    state.ship.maxHull += 25;
    state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + 25);
  }
  if (key === 'tanks') {
    state.ship.maxFuel += 25;
    state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 25);
  }
  state.audio.buy();
  return true;
}

/** Patch the hull back to full for the flat repair price. Returns true on repair. */
export function repairHull(state) {
  if (state.ship.hull >= state.ship.maxHull) return false;
  if (state.cores < CONFIG.station.repairCost) return false;
  state.cores -= CONFIG.station.repairCost;
  state.ship.hull = state.ship.maxHull;
  state.audio.buy();
  return true;
}
