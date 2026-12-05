// STARFALL SURVEY — tuning constants. One job: every number the game balances on.
// Fuel makes every route a decision; cores buy upgrades, relics are the rare find;
// the Starfall Choir is the goal waiting in the far corner.
export const CONFIG = {
  worldWidth: 4800,
  worldHeight: 3600,
  siteCount: 21, // 20 chartable sites + the Starfall Choir
  deepSignalAfter: 6, // surveys before the Starfall Choir signal appears
  ship: {
    accel: 240, // px/s^2 at full thrust (engine upgrades add 12% each)
    turnRate: 3.5, // rad/s
    drag: 0.10, // velocity damping per second
    maxSpeed: 560,
    radius: 15,
    thrustFuel: 3.0, // fuel per second under thrust
    brakeFuel: 1.0,
    startFuel: 100,
    startHull: 100,
  },
  scan: {
    baseRadius: 640,
    radiusPerLevel: 160,
    cooldownSec: 1.1,
    revealMargin: 40, // a site counts as revealed when the pulse passes it
  },
  survey: {
    channelSec: 2.0, // hold E in the orbit ring to complete a survey
    orbitPad: 92, // orbit ring sits this far outside the site's radius
  },
  station: {
    dockRadius: 160,
    refuelRate: 60, // fuel per second while docked
    repairCost: 3, // cores to patch the hull back to full
  },
  upgrades: {
    // Reviser note (2026-12-05): first engine level 4 -> 5 cores. At 4 it cost
    // less than one survey's typical reward (+5..7 cores), so it was an automatic
    // buy at the first dock with no decision; at 5 it costs a full survey's
    // reward, so the opening upgrade is a real choice. Live play only: the
    // autopilot never buys upgrades, so the ?shot= scenes are unaffected.
    engine: [5, 7, 10], // core costs per level; +12% thrust each
    scanner: [4, 7, 10], // +160 scan radius each
    plating: [4, 7, 10], // +25 max hull each
    tanks: [3, 6, 9], // +25 max fuel each
  },
  asteroids: {
    fields: 9,
    rocksPerField: 5,
    damage: 9,
    invulnerableSec: 1.0,
  },
  autopilot: {
    refuelBelow: 55, // head for the station under this fuel
    arriveDistance: 60,
  },
  // Deterministic screenshot scenes step the real game with fixed ticks.
  shots: { dt: 1 / 60, launchTicks: 3000, surveyTicks: 2600, choirTicks: 7200, chartTicks: 7200 },
};
