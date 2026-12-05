// STARFALL SURVEY — every tuning number lives here, so the rest of the
// game can stay dumb about balance. Change a value here and the whole
// game (physics, economy, screenshots) follows it.

export const CONFIG = {
  // The sector the player flies in, in world units.
  worldWidth: 4800,
  worldHeight: 3600,

  // How many places exist to chart, and how many surveys wake the deep signal.
  siteCount: 21,
  deepSignalAfter: 6,

  // The survey ship: how hard it pushes, turns, drifts and drinks fuel.
  ship: {
    accel: 240,
    turnRate: 3.5,
    drag: 0.10,
    maxSpeed: 560,
    radius: 15,
    thrustFuel: 3.0,
    brakeFuel: 1.0,
    startFuel: 100,
    startHull: 100,
  },

  // The scan pulse: how far it reaches, how fast it comes back, how close
  // a site must be to the pulse edge before it lights up.
  scan: {
    baseRadius: 640,
    radiusPerLevel: 160,
    cooldownSec: 1.1,
    revealMargin: 40,
  },

  // Surveying: hold the channel for two seconds inside the orbit ring.
  survey: {
    channelSec: 2.0,
    orbitPad: 92,
  },

  // Ember Station: how close you must be to dock, how fast it refuels you,
  // and what a hull patch costs.
  station: {
    dockRadius: 160,
    refuelRate: 60,
    repairCost: 3,
  },

  // Dock upgrades, priced in data cores. The first engine level costs 5
  // cores — a whole survey's usual haul — so buying it is a real decision
  // about where your cores go, not a reflex tap on arrival.
  upgrades: {
    engine: [5, 7, 10],
    scanner: [4, 7, 10],
    plating: [4, 7, 10],
    tanks: [3, 6, 9],
  },

  // Drifting rock fields: how many, how dense, how hard they hit, and how
  // long the ship stays untouchable after a bump.
  asteroids: {
    fields: 9,
    rocksPerField: 5,
    damage: 9,
    invulnerableSec: 1.0,
  },

  // The autopilot that flies the attract mode: refuel before the tank gets
  // this low, and call a leg done once it is this close.
  autopilot: {
    refuelBelow: 55,
    arriveDistance: 60,
  },

  // Fixed-step size and tick budgets for the deterministic shot scenes.
  shots: {
    dt: 1 / 60,
    launchTicks: 3000,
    surveyTicks: 2600,
    choirTicks: 7200,
    chartTicks: 7200,
  },
};
