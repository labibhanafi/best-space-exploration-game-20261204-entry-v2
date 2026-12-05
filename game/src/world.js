// STARFALL SURVEY — the sector itself: what kinds of places exist, where
// they sit, and how to find the closest one. Everything here is built from
// a single seed, so the same seed always grows the same sector.

import { CONFIG } from './config.js';
import { mulberry32, siteName, intBetween } from './random.js';

// Every kind of place a surveyor can chart. Label is the name the HUD
// shows; color/glow are the body and halo tints; radius and cores are the
// ranges a fresh site rolls within; relics counts the artefacts tucked
// away there; fuel marks a giant you can skim for propellant.
export const KINDS = {
  giant:    { label: 'Ringed Giant',     color: '#e8b06a', glow: '#c98a3d', rMin: 110, rMax: 148, coresMin: 5, coresMax: 8,  relics: 0, fuel: true },
  ember:    { label: 'Ember World',      color: '#e05a2e', glow: '#8f2f10', rMin: 68,  rMax: 92,  coresMin: 4, coresMax: 7,  relics: 0, fuel: false },
  ocean:    { label: 'Ocean World',      color: '#3f8fd2', glow: '#1d5a8f', rMin: 70,  rMax: 94,  coresMin: 4, coresMax: 7,  relics: 0, fuel: false },
  verdant:  { label: 'Verdant World',    color: '#57b25e', glow: '#2c6e35', rMin: 66,  rMax: 90,  coresMin: 4, coresMax: 7,  relics: 0, fuel: false },
  crystal:  { label: 'Crystal World',    color: '#9fd8e8', glow: '#5a9db0', rMin: 64,  rMax: 86,  coresMin: 5, coresMax: 8,  relics: 0, fuel: false },
  frost:    { label: 'Frozen World',     color: '#cfe4f2', glow: '#7fa8c8', rMin: 66,  rMax: 88,  coresMin: 4, coresMax: 7,  relics: 0, fuel: false },
  storm:    { label: 'Storm World',      color: '#b08ae0', glow: '#5f3f9f', rMin: 72,  rMax: 96,  coresMin: 5, coresMax: 8,  relics: 0, fuel: false },
  derelict: { label: 'Derelict Station', color: '#b8b0a4', glow: '#7a7268', rMin: 40,  rMax: 52,  coresMin: 6, coresMax: 9,  relics: 1, fuel: false },
  ruins:    { label: 'Ancient Ruins',    color: '#d8c08a', glow: '#8a6f3d', rMin: 44,  rMax: 56,  coresMin: 6, coresMax: 9,  relics: 2, fuel: false },
  anomaly:  { label: 'Whisper Anomaly',  color: '#c78bf0', glow: '#7a3fb0', rMin: 44,  rMax: 56,  coresMin: 7, coresMax: 10, relics: 1, fuel: false },
  choir:    { label: 'The Starfall Choir', color: '#f2ecd8', glow: '#c9b458', rMin: 72, rMax: 72, coresMin: 12, coresMax: 12, relics: 3, fuel: false },
};

// The twenty chartable places, in the order they are dealt into the
// sector: three giants, three embers, then pairs, then the lone ruins
// and the lone anomaly. The Choir is dealt separately, as site 21.
const MIX = [
  'giant', 'giant', 'giant',
  'ember', 'ember', 'ember',
  'ocean', 'ocean',
  'verdant', 'verdant',
  'crystal', 'crystal',
  'frost', 'frost',
  'storm', 'storm',
  'derelict', 'derelict',
  'ruins',
  'anomaly',
];

// Grow a whole sector from one seed: the station, twenty chartable sites
// spread out so no two crowd each other, the Choir in the far corner,
// drifting rock fields, layered stars and a few shooting stars.
export function generateSector(seed) {
  const rng = mulberry32(seed);

  const station = { name: 'Ember Station', x: 620, y: 2980, radius: 52 };

  const sites = [];
  const usedNames = new Set();
  const spread = [];
  const edge = 340;
  const minGap = 600;

  for (let i = 0; i < MIX.length; i++) {
    const kindKey = MIX[i];
    const kind = KINDS[kindKey];

    // Hunt for a berth that keeps its distance from every site placed
    // so far; after enough failed tries, accept the last candidate
    // rather than looping forever on a crowded roll.
    let x = edge + rng() * (CONFIG.worldWidth - edge * 2);
    let y = edge + rng() * (CONFIG.worldHeight - edge * 2);
    for (let attempt = 0; attempt < 250; attempt++) {
      const clear = spread.every((p) => Math.hypot(p.x - x, p.y - y) >= minGap);
      if (clear) break;
      x = edge + rng() * (CONFIG.worldWidth - edge * 2);
      y = edge + rng() * (CONFIG.worldHeight - edge * 2);
    }
    spread.push({ x, y });

    // Names must not repeat within a sector; redraw on a collision.
    let name = siteName(rng);
    let guard = 0;
    while (usedNames.has(name) && guard < 100) {
      name = siteName(rng);
      guard++;
    }
    if (usedNames.has(name)) name = name + ' Minor';
    usedNames.add(name);

    sites.push({
      id: i,
      kind: kindKey,
      name,
      label: kind.label,
      x,
      y,
      radius: intBetween(rng, kind.rMin, kind.rMax),
      color: kind.color,
      glow: kind.glow,
      cores: intBetween(rng, kind.coresMin, kind.coresMax),
      relics: kind.relics,
      givesFuel: kind.fuel,
      revealed: false,
      surveyed: false,
      discovery: null,
    });
  }

  // The Choir waits in the far corner, its numbers fixed by the kind.
  const choirKind = KINDS.choir;
  sites.push({
    id: 20,
    kind: 'choir',
    name: 'The Starfall Choir',
    label: choirKind.label,
    x: CONFIG.worldWidth - 560,
    y: 520,
    radius: 72,
    color: choirKind.color,
    glow: choirKind.glow,
    cores: 12,
    relics: 3,
    givesFuel: false,
    revealed: false,
    surveyed: false,
    discovery: null,
  });

  // Rock fields drift well clear of the station so the trip home is safe.
  const fields = [];
  let fieldGuard = 0;
  while (fields.length < CONFIG.asteroids.fields && fieldGuard < 400) {
    fieldGuard++;
    const fx = rng() * CONFIG.worldWidth;
    const fy = rng() * CONFIG.worldHeight;
    if (Math.hypot(fx - station.x, fy - station.y) < 500) continue;
    const rocks = [];
    for (let r = 0; r < CONFIG.asteroids.rocksPerField; r++) {
      rocks.push({
        ox: (rng() * 2 - 1) * 160,
        oy: (rng() * 2 - 1) * 160,
        r: 12 + rng() * 14,
        speed: 0.05 + rng() * 0.12,
        phase: rng() * Math.PI * 2,
      });
    }
    fields.push({ x: fx, y: fy, rocks });
  }

  // Three depths of stars: near stars crawl, far stars barely move.
  const starLayers = [
    { parallax: 0.25, count: 130 },
    { parallax: 0.5, count: 100 },
    { parallax: 0.9, count: 70 },
  ];
  const stars = starLayers.map(({ parallax, count }) => {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: rng() * CONFIG.worldWidth,
        y: rng() * CONFIG.worldHeight,
        r: 0.6 + rng() * 1.8,
        tw: rng() * Math.PI * 2,
      });
    }
    return { parallax, list };
  });

  // A handful of meteors on slow loops across the sky.
  const meteors = [];
  for (let i = 0; i < 5; i++) {
    meteors.push({
      x: rng() * CONFIG.worldWidth,
      y: rng() * CONFIG.worldHeight,
      angle: 0.75 * Math.PI + (rng() * 2 - 1) * 0.15,
      speed: 420 + rng() * 260,
      period: 9 + rng() * 8,
      offset: rng() * 12,
    });
  }

  return { sites, station, fields, stars, meteors };
}

// The closest site to a point, judged by how far its edge is from you
// rather than its centre — a big planet looms nearer than its middle
// suggests. Returns null when there is nothing to compare against.
export function nearestSite(sites, x, y) {
  let best = null;
  let bestReach = Infinity;
  for (const site of sites) {
    const reach = Math.hypot(site.x - x, site.y - y) - site.radius;
    if (reach < bestReach) {
      bestReach = reach;
      best = site;
    }
  }
  return best;
}
