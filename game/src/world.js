// STARFALL SURVEY — sector generation. One job: build the Ashen Reach.
// 20 sites across 8 planet classes plus derelicts, ruins and anomalies, placed
// with a seeded rng so every run (and every screenshot) charts the same sector.
import { CONFIG } from './config.js';
import { mulberry32, siteName, intBetween } from './random.js';

// Planet classes: how each kind of world looks and what it is worth.
// Relics (◆) hide only where something old was left behind: derelicts, ruins,
// anomalies — and the Choir itself.
export const KINDS = {
  giant: { label: 'Ringed Giant', color: '#e8b06a', glow: '#c98a3d', radius: [110, 148], cores: [5, 8], relics: 0, fuel: true },
  ember: { label: 'Ember World', color: '#e05a2e', glow: '#8f2f10', radius: [68, 92], cores: [4, 7], relics: 0, fuel: false },
  ocean: { label: 'Ocean World', color: '#3f8fd2', glow: '#1d5a8f', radius: [70, 94], cores: [4, 7], relics: 0, fuel: false },
  verdant: { label: 'Verdant World', color: '#57b25e', glow: '#2c6e35', radius: [66, 90], cores: [4, 7], relics: 0, fuel: false },
  crystal: { label: 'Crystal World', color: '#9fd8e8', glow: '#5a9db0', radius: [64, 86], cores: [5, 8], relics: 0, fuel: false },
  frost: { label: 'Frozen World', color: '#cfe4f2', glow: '#7fa8c8', radius: [66, 88], cores: [4, 7], relics: 0, fuel: false },
  storm: { label: 'Storm World', color: '#b08ae0', glow: '#5f3f9f', radius: [72, 96], cores: [5, 8], relics: 0, fuel: false },
  derelict: { label: 'Derelict Station', color: '#b8b0a4', glow: '#7a7268', radius: [40, 52], cores: [6, 9], relics: 1, fuel: false },
  ruins: { label: 'Ancient Ruins', color: '#d8c08a', glow: '#8a6f3d', radius: [44, 56], cores: [6, 9], relics: 2, fuel: false },
  anomaly: { label: 'Whisper Anomaly', color: '#c78bf0', glow: '#7a3fb0', radius: [44, 56], cores: [7, 10], relics: 1, fuel: false },
  choir: { label: 'The Starfall Choir', color: '#f2ecd8', glow: '#c9b458', radius: [72, 72], cores: [12, 12], relics: 3, fuel: false },
};

// The mix of the 20 chartable sites (the Choir is #21, hidden until the deep signal).
const MIX = ['giant', 'giant', 'giant', 'ember', 'ember', 'ember', 'ocean', 'ocean',
  'verdant', 'verdant', 'crystal', 'crystal', 'frost', 'frost', 'storm', 'storm',
  'derelict', 'derelict', 'ruins', 'anomaly'];

/** Build a fresh sector for `seed`. Returns { sites, station, fields, stars, meteors }. */
export function generateSector(seed) {
  const rng = mulberry32(seed);
  const W = CONFIG.worldWidth;
  const H = CONFIG.worldHeight;
  const usedNames = new Set();
  const placed = [];
  const farEnough = (x, y, min) => placed.every((p) => Math.hypot(p.x - x, p.y - y) >= min);

  // Ember Station: home dock, fixed near the south-west corner.
  const station = { name: 'Ember Station', x: 620, y: 2980, radius: 52 };
  placed.push({ x: station.x, y: station.y });

  const sites = MIX.map((kind, i) => {
    const spec = KINDS[kind];
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 340 + rng() * (W - 680);
      y = 340 + rng() * (H - 680);
      tries++;
    } while (!farEnough(x, y, 600) && tries < 250);
    placed.push({ x, y });
    let name = siteName(rng);
    while (usedNames.has(name)) name = siteName(rng);
    usedNames.add(name);
    return {
      id: i,
      kind,
      name,
      label: spec.label,
      x,
      y,
      radius: intBetween(rng, spec.radius[0], spec.radius[1]),
      color: spec.color,
      glow: spec.glow,
      cores: intBetween(rng, spec.cores[0], spec.cores[1]),
      relics: spec.relics,
      givesFuel: spec.fuel,
      revealed: false,
      surveyed: false,
      discovery: null,
    };
  });

  // The Starfall Choir waits in the far north-east corner, hidden until 6 surveys.
  const choir = {
    id: 20,
    kind: 'choir',
    name: 'The Starfall Choir',
    label: KINDS.choir.label,
    x: W - 560,
    y: 520,
    radius: KINDS.choir.radius[0],
    color: KINDS.choir.color,
    glow: KINDS.choir.glow,
    cores: 12,
    relics: 3,
    givesFuel: false,
    revealed: false,
    surveyed: false,
    discovery: null,
  };
  sites.push(choir);

  // Asteroid drift-fields: clusters of rocks that damage the hull on impact.
  const fields = [];
  for (let f = 0; f < CONFIG.asteroids.fields; f++) {
    const cx = 400 + rng() * (W - 800);
    const cy = 400 + rng() * (H - 800);
    if (Math.hypot(cx - station.x, cy - station.y) < 500) continue;
    const rocks = [];
    for (let r = 0; r < CONFIG.asteroids.rocksPerField; r++) {
      rocks.push({
        ox: (rng() - 0.5) * 320,
        oy: (rng() - 0.5) * 320,
        r: intBetween(rng, 12, 26),
        speed: 0.05 + rng() * 0.12,
        phase: rng() * Math.PI * 2,
      });
    }
    fields.push({ x: cx, y: cy, rocks });
  }

  // Three parallax star layers, seeded so the sky never changes between runs.
  const stars = [0.25, 0.5, 0.9].map((parallax, layer) => {
    const count = [130, 100, 70][layer];
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({ x: rng() * W, y: rng() * H, r: 0.6 + rng() * 1.8, tw: rng() * Math.PI * 2 });
    }
    return { parallax, list };
  });

  // Shooting stars: fixed streaks that cross the sky on a slow loop.
  const meteors = [];
  for (let i = 0; i < 5; i++) {
    meteors.push({
      x: rng() * W,
      y: rng() * H,
      angle: Math.PI * 0.75 + (rng() - 0.5) * 0.3,
      speed: 420 + rng() * 260,
      period: 9 + rng() * 8,
      offset: rng() * 12,
    });
  }

  return { sites, station, fields, stars, meteors };
}

/** The nearest site of any kind to a point, or null. */
export function nearestSite(sites, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of sites) {
    const d = Math.hypot(s.x - x, s.y - y) - s.radius;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}
