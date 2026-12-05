// STARFALL SURVEY — everything drawn on the canvas: the sector, its
// places, the station, the ship, and the full-frame sector chart. No
// images, no assets — every shape below is drawn in code.

import { CONFIG } from './config.js';

// Where the camera sits so the ship stays centred without ever showing
// past the edge of the sector.
export function cameraFor(state, w, h) {
  const maxX = Math.max(0, CONFIG.worldWidth - w);
  const maxY = Math.max(0, CONFIG.worldHeight - h);
  return {
    x: Math.min(Math.max(state.ship.x - w / 2, 0), maxX),
    y: Math.min(Math.max(state.ship.y - h / 2, 0), maxY),
  };
}

// Five soft clouds of colour, fixed in world space so they drift past
// slowly as the ship flies.
const NEBULAE = [
  { x: 700, y: 600, r: 520, c: '90, 60, 160', a: 0.2 },
  { x: 3600, y: 500, r: 620, c: '40, 110, 140', a: 0.18 },
  { x: 2400, y: 1700, r: 700, c: '150, 70, 90', a: 0.15 },
  { x: 900, y: 3000, r: 560, c: '60, 90, 160', a: 0.18 },
  { x: 4100, y: 3100, r: 600, c: '140, 90, 40', a: 0.14 },
];

export function render(state, ctx, w, h) {
  const now = state.missionClock;
  const cam = cameraFor(state, w, h);
  const sx = (x) => x - cam.x;
  const sy = (y) => y - cam.y;

  paintSky(ctx, w, h);
  paintNebulae(ctx, cam, w, h);
  paintStars(state, ctx, cam, w, h, now);
  paintMeteors(state, ctx, cam, w, h, now);
  paintBorder(ctx, cam, w, h);

  // The sector chart replaces the whole world view when it is open.
  if (state.chartOpen) {
    paintChart(state, ctx, w, h, now);
    paintVignette(ctx, w, h);
    return;
  }

  paintStation(state, ctx, sx, sy, w, h, now);
  paintFields(state, ctx, sx, sy, w, h, now);
  paintSites(state, ctx, sx, sy, w, h, now);
  paintScan(state, ctx, sx, sy);
  paintCourse(state, ctx, sx, sy);
  paintOrbit(state, ctx, sx, sy);
  paintFlash(state, ctx, sx, sy, now);
  paintShip(state, ctx, sx, sy, w, h, now);
  paintVignette(ctx, w, h);
}

// The deep-space backdrop: a dark vertical wash, darker at the edges.
function paintSky(ctx, w, h) {
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, '#050914');
  wash.addColorStop(0.55, '#03060f');
  wash.addColorStop(1, '#01020a');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
}

function paintNebulae(ctx, cam, w, h) {
  for (const cloud of NEBULAE) {
    const px = cloud.x - cam.x;
    const py = cloud.y - cam.y;
    if (px < -cloud.r || px > w + cloud.r || py < -cloud.r || py > h + cloud.r) continue;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cloud.r);
    glow.addColorStop(0, `rgba(${cloud.c}, ${cloud.a})`);
    glow.addColorStop(1, `rgba(${cloud.c}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(px - cloud.r, py - cloud.r, cloud.r * 2, cloud.r * 2);
  }
}

// Three star layers, each scrolling at its own parallax, each star
// breathing gently on its own phase.
function paintStars(state, ctx, cam, w, h, now) {
  for (const layer of state.world.stars) {
    for (const star of layer.list) {
      const px = mod(star.x - cam.x * layer.parallax, w);
      const py = mod(star.y - cam.y * layer.parallax, h);
      const shine = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 1.5 + star.tw));
      ctx.globalAlpha = shine;
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Meteors loop across the view: each one streaks along its angle, fades
// out, then starts again after its period.
function paintMeteors(state, ctx, cam, w, h, now) {
  for (const rock of state.world.meteors) {
    const cycle = mod(now + rock.offset, rock.period);
    const frac = cycle / rock.period;
    const travelled = frac * rock.speed * rock.period;
    const wx = rock.x + Math.cos(rock.angle) * travelled;
    const wy = rock.y + Math.sin(rock.angle) * travelled;
    const px = mod(wx - cam.x, w + 600) - 300;
    const py = mod(wy - cam.y, h + 600) - 300;
    if (px < -80 || px > w + 80 || py < -80 || py > h + 80) continue;
    const fade = frac < 0.15 ? frac / 0.15 : 1 - (frac - 0.15) / 0.85;
    const tail = rock.speed * 0.14;
    const tx = px - Math.cos(rock.angle) * tail;
    const ty = py - Math.sin(rock.angle) * tail;
    const streak = ctx.createLinearGradient(px, py, tx, ty);
    streak.addColorStop(0, `rgba(255, 240, 200, ${0.85 * fade})`);
    streak.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.strokeStyle = streak;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
}

// A faint frame around the edge of the sector, visible when the ship
// flies close to a border.
function paintBorder(ctx, cam, w, h) {
  ctx.strokeStyle = 'rgba(180, 200, 240, 0.10)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-cam.x, -cam.y, CONFIG.worldWidth, CONFIG.worldHeight);
}

// ---------------------------------------------------------------- chart

// The full-frame sector chart: every site at a glance, the route through
// the surveyed ones, the station, and the ship. The panel sits below the
// top HUD strip, and the map stays left of the survey-log panel so no
// site hides behind the DOM.
function paintChart(state, ctx, w, h, now) {
  ctx.fillStyle = 'rgba(3, 8, 18, 0.94)';
  ctx.fillRect(0, 96, w, h - 96);

  const padX = 48;
  const mapRight = 908;
  const mapTop = 212;
  const mapBottom = h - 24;
  const mapW = mapRight - padX;
  const mapH = mapBottom - mapTop;
  const scale = Math.min(mapW / CONFIG.worldWidth, mapH / CONFIG.worldHeight);
  const offX = padX + (mapW - CONFIG.worldWidth * scale) / 2;
  const offY = mapTop + (mapH - CONFIG.worldHeight * scale) / 2;
  const mx = (x) => offX + x * scale;
  const my = (y) => offY + y * scale;

  ctx.fillStyle = '#f2ecd8';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('SECTOR CHART — THE ASHEN REACH', padX, 140);

  ctx.fillStyle = 'rgba(220, 230, 250, 0.85)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(
    'SURVEYED ' + state.surveyedCount + ' / ' + CONFIG.siteCount +
      '   ·   DATA CORES ⬡ ' + state.cores +
      '   ·   RELICS ◆ ' + state.relics +
      '   ·   FUEL ' + Math.floor(state.ship.fuel) + ' / ' + state.ship.maxFuel,
    padX, 166,
  );

  // Legend and hint share one line under the stats.
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('● SURVEYED', padX, 192);
  ctx.fillStyle = '#7fb2e8';
  ctx.fillText('● REVEALED', padX + 130, 192);
  ctx.fillStyle = 'rgba(200, 210, 230, 0.8)';
  ctx.fillText('? UNCHARTED', padX + 260, 192);
  ctx.fillStyle = '#c78bf0';
  ctx.fillText('◆ RELIC', padX + 390, 192);
  ctx.fillStyle = 'rgba(220, 230, 250, 0.7)';
  ctx.textAlign = 'right';
  ctx.fillText('M — CLOSE CHART · CLICK A SITE TO PLOT A COURSE', mapRight, 192);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(160, 190, 230, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(offX, offY, CONFIG.worldWidth * scale, CONFIG.worldHeight * scale);

  // The surveyed route: a dashed gold thread from the station through
  // each charted site in the order it was found.
  const done = state.world.sites.filter((s) => s.surveyed);
  const st = state.world.station;
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(mx(st.x), my(st.y));
  for (const site of done) ctx.lineTo(mx(site.x), my(site.y));
  ctx.stroke();
  ctx.setLineDash([]);

  // Station, labelled to its right.
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(mx(st.x), my(st.y), 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER STATION', mx(st.x) + 10, my(st.y) + 4);

  // Sites: gold once charted, their own colour once seen, a question
  // mark while still uncharted; a diamond flags a relic still waiting.
  for (const site of state.world.sites) {
    const px = mx(site.x);
    const py = my(site.y);
    if (site.surveyed) {
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(242, 236, 216, 0.9)';
      ctx.fillText(site.name, px, py - 9);
    } else if (site.revealed) {
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(200, 210, 230, 0.55)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', px, py + 4);
    }
    if (site.relics > 0 && !site.surveyed) {
      ctx.fillStyle = '#c78bf0';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('◆', px + 8, py + 4);
    }
  }

  // The ship, a white dot inside a ring.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx(state.ship.x), my(state.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.arc(mx(state.ship.x), my(state.ship.y), 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'left';
}

// ------------------------------------------------------------- the world

// Ember Station: a dashed docking ring, a warm glow, a ringed hub with
// spokes, and a blinking amber beacon.
function paintStation(state, ctx, sx, sy, w, h, now) {
  const st = state.world.station;
  const px = sx(st.x);
  const py = sy(st.y);
  if (px < -260 || px > w + 260 || py < -260 || py > h + 260) return;

  const glow = ctx.createRadialGradient(px, py, 0, px, py, 260);
  glow.addColorStop(0, 'rgba(242, 180, 90, 0.16)');
  glow.addColorStop(1, 'rgba(242, 180, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 260, py - 260, 520, 520);

  ctx.strokeStyle = 'rgba(242, 193, 78, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.arc(px, py, CONFIG.station.dockRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#2a2f3a';
  ctx.strokeStyle = '#d8b06a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, st.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#8a7448';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a) * 14, py + Math.sin(a) * 14);
    ctx.lineTo(px + Math.cos(a) * (st.radius - 4), py + Math.sin(a) * (st.radius - 4));
    ctx.stroke();
  }

  ctx.fillStyle = '#3a4152';
  ctx.beginPath();
  ctx.arc(px, py, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.fill();

  const blink = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(now * 4));
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffb020';
  ctx.beginPath();
  ctx.arc(px, py - st.radius - 6, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (py - st.radius > 150 && px < 850) {
    drawLabel(ctx, 'EMBER STATION', px, py - st.radius - 14, '#f2c14e');
  }
}

// Drifting rocks. Each rock wanders a slow circle around its field
// centre on exactly the path the collision math uses, so what you see
// is what can hit you.
function paintFields(state, ctx, sx, sy, w, h, now) {
  for (const field of state.world.fields) {
    for (const rock of field.rocks) {
      const rx = field.x + rock.ox + Math.sin(now * rock.speed + rock.phase) * 26;
      const ry = field.y + rock.oy + Math.cos(now * rock.speed + rock.phase) * 26;
      const px = sx(rx);
      const py = sy(ry);
      if (px < -60 || px > w + 60 || py < -60 || py > h + 60) continue;
      ctx.fillStyle = '#6b6f78';
      ctx.strokeStyle = '#3c4048';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = now * rock.speed + rock.phase + (i * Math.PI * 2) / 7;
        const vx = px + Math.cos(a) * rock.r;
        const vy = py + Math.sin(a) * rock.r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(px - rock.r * 0.25, py - rock.r * 0.25, rock.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Every revealed place, drawn with its own surface art, a soft night
// side, and a name tag that keeps clear of the HUD chrome.
function paintSites(state, ctx, sx, sy, w, h, now) {
  for (const site of state.world.sites) {
    if (!site.revealed) continue;
    const px = sx(site.x);
    const py = sy(site.y);
    const r = site.radius;
    if (px < -r - 80 || px > w + r + 80 || py < -r - 80 || py > h + r + 80) continue;

    const halo = ctx.createRadialGradient(px, py, r * 0.4, px, py, r * 2.2);
    halo.addColorStop(0, hexA(site.glow, 0.32));
    halo.addColorStop(1, hexA(site.glow, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(px - r * 2.2, py - r * 2.2, r * 4.4, r * 4.4);

    const body = ctx.createRadialGradient(px - r * 0.3, py - r * 0.35, r * 0.1, px, py, r);
    body.addColorStop(0, lighten(site.color));
    body.addColorStop(0.6, site.color);
    body.addColorStop(1, darken(site.color));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.clip();
    paintKindArt(ctx, site, px, py, r, now);
    // Night falls across the lower-right side of every world.
    const night = ctx.createLinearGradient(px - r, py - r, px + r, py + r);
    night.addColorStop(0.45, 'rgba(2, 4, 12, 0)');
    night.addColorStop(1, 'rgba(2, 4, 12, 0.5)');
    ctx.fillStyle = night;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
    ctx.restore();

    // Art that spills past the rim — a giant's rings, the Choir's
    // orbiting lights — is drawn after the clip lifts, or the disc
    // edge would cut it off.
    if (site.kind === 'giant') paintGiantRings(ctx, px, py, r);
    if (site.kind === 'choir') paintChoirLights(ctx, px, py, r, now);

    ctx.strokeStyle = hexA(site.glow, 0.5);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.stroke();

    // Name tags stay readable: below the top HUD, left of the log panel
    // with room for the whole name, and clear of the minimap corner at
    // bottom-left.
    const overMinimap = py > h - 180 && px < 240;
    if (py > 150 && px < 850 && !overMinimap) {
      drawLabel(ctx, site.name.toUpperCase(), px, py - r - 28, '#ffffff');
      if (site.surveyed) {
        drawLabel(ctx, '✓ SURVEYED', px, py - r - 10, '#f2c14e', 12);
      } else if (site.relics > 0) {
        drawLabel(ctx, '◆ RELIC HERE', px, py - r - 10, '#c78bf0', 12);
      }
    }
  }
}

// One surface look per kind, all drawn inside the clipped disc.
function paintKindArt(ctx, site, px, py, r, now) {
  switch (site.kind) {
    case 'giant': {
      // A pale band across the cloud tops. (The tilted rings are drawn
      // after the clip lifts — they spill past the rim.)
      ctx.fillStyle = 'rgba(255, 220, 170, 0.35)';
      ctx.fillRect(px - r, py - r * 0.15, r * 2, r * 0.3);
      break;
    }
    case 'ember': {
      // Glowing cracks across cooling crust.
      ctx.strokeStyle = 'rgba(40, 8, 4, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = site.id * 1.3 + i * 1.6;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * r * 0.2, py + Math.sin(a) * r * 0.2);
        ctx.lineTo(px + Math.cos(a + 0.5) * r * 0.7, py + Math.sin(a + 0.5) * r * 0.7);
        ctx.lineTo(px + Math.cos(a + 1.1) * r * 0.95, py + Math.sin(a + 1.1) * r * 0.95);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 120, 40, 0.5)';
      for (let i = 0; i < 3; i++) {
        const a = site.id * 2.1 + i * 2.1;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * r * 0.45, py + Math.sin(a) * r * 0.45, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'ocean': {
      // Calm bands rolling across open water.
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.4)';
      ctx.lineWidth = 4;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(px, py + i * r * 0.45, r * 0.95, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(px - r * 0.3, py - r * 0.5, r * 0.3, r * 0.12, -0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'verdant': {
      // Canopy blobs scattered over green continents.
      for (let k = 0; k < 5; k++) {
        const a = site.id * 1.7 + k * 1.256;
        const bx = px + Math.cos(a) * r * 0.45;
        const by = py + Math.sin(a) * r * 0.4;
        ctx.fillStyle = k % 2 ? 'rgba(30, 90, 40, 0.55)' : 'rgba(120, 200, 110, 0.5)';
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'crystal': {
      // Facets catching the light from the centre out.
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + site.id * 0.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * r * 0.95, py + Math.sin(a) * r * 0.95);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.moveTo(px, py - r * 0.22);
      ctx.lineTo(px + r * 0.22, py);
      ctx.lineTo(px, py + r * 0.22);
      ctx.lineTo(px - r * 0.22, py);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'frost': {
      // Ice caps top and bottom, hairline cracks between.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(px, py - r * 0.72, r * 0.62, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px, py + r * 0.72, r * 0.55, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - r * 0.5, py);
      ctx.lineTo(px + r * 0.1, py + r * 0.2);
      ctx.lineTo(px + r * 0.5, py - r * 0.1);
      ctx.stroke();
      break;
    }
    case 'storm': {
      // Spiral bands winding into a pale eye.
      ctx.strokeStyle = 'rgba(240, 230, 255, 0.5)';
      ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px, py, r * (0.35 + i * 0.25), i * 1.2, i * 1.2 + Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#f2e6c8';
      ctx.beginPath();
      ctx.ellipse(px + r * 0.1, py - r * 0.05, r * 0.16, r * 0.1, 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'derelict': {
      // Dead hull plates and a single stubborn light.
      ctx.fillStyle = 'rgba(60, 62, 70, 0.8)';
      ctx.fillRect(px - r * 0.7, py - r * 0.4, r * 1.1, r * 0.28);
      ctx.fillRect(px - r * 0.3, py + r * 0.15, r * 0.9, r * 0.24);
      ctx.strokeStyle = 'rgba(200, 200, 210, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px - r * 0.7, py - r * 0.4, r * 1.1, r * 0.28);
      const blink = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(now * 3 + site.id));
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.arc(px + r * 0.5, py - r * 0.3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'ruins': {
      // Broken arches and standing pillars in old gold.
      ctx.strokeStyle = 'rgba(240, 220, 170, 0.7)';
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(px + i * r * 0.45, py + r * 0.1, r * 0.28, Math.PI, 0);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(216, 192, 138, 0.6)';
      ctx.fillRect(px - r * 0.6, py - r * 0.1, r * 0.12, r * 0.5);
      ctx.fillRect(px + r * 0.48, py - r * 0.1, r * 0.12, r * 0.5);
      break;
    }
    case 'anomaly': {
      // Rings breathing in and out of the dark.
      for (let i = 0; i < 2; i++) {
        const pulse = 0.4 + 0.3 * Math.sin(now * 2 + site.id + i * 1.5);
        ctx.strokeStyle = `rgba(199, 139, 240, ${0.7 - i * 0.25})`;
        ctx.lineWidth = 2.5 - i;
        ctx.beginPath();
        ctx.arc(px, py, r * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(230, 200, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'choir': {
      // A bright heart at the centre. (The seven orbiting lights are
      // drawn after the clip lifts — they circle outside the rim.)
      const heart = ctx.createRadialGradient(px, py, 0, px, py, r * 0.6);
      heart.addColorStop(0, 'rgba(255, 252, 235, 0.95)');
      heart.addColorStop(1, 'rgba(255, 252, 235, 0)');
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

// Tilted rings circling a banded giant, drawn past the rim.
function paintGiantRings(ctx, px, py, r) {
  ctx.strokeStyle = 'rgba(232, 176, 106, 0.75)';
  ctx.lineWidth = 3;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.4);
  ctx.scale(1, 0.32);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Seven lights in slow orbit around the Choir's heart.
function paintChoirLights(ctx, px, py, r, now) {
  for (let k = 0; k < 7; k++) {
    const a = now * 0.5 + (k * Math.PI * 2) / 7;
    const lx = px + Math.cos(a) * r * 1.35;
    const ly = py + Math.sin(a) * r * 1.35;
    ctx.fillStyle = k === 0 ? '#ffffff' : 'rgba(242, 236, 216, 0.9)';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The expanding scan pulse, thinning as it travels.
function paintScan(state, ctx, sx, sy) {
  const scan = state.scan;
  if (!scan || !scan.active) return;
  const fade = Math.max(0, 1 - scan.r / Math.max(1, scan.maxR));
  ctx.strokeStyle = `rgba(120, 200, 255, ${0.7 * fade + 0.1})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx(scan.x), sy(scan.y), scan.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(120, 200, 255, ${0.08 * fade})`;
  ctx.beginPath();
  ctx.arc(sx(scan.x), sy(scan.y), scan.r, 0, Math.PI * 2);
  ctx.fill();
}

// The plotted course: a dashed gold line to the target, with a ring
// waiting at the far end.
function paintCourse(state, ctx, sx, sy) {
  if (!state.course) return;
  const ship = state.ship;
  ctx.strokeStyle = 'rgba(242, 193, 78, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(sx(ship.x), sy(ship.y));
  ctx.lineTo(sx(state.course.x), sy(state.course.y));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(242, 193, 78, 0.9)';
  ctx.beginPath();
  ctx.arc(sx(state.course.x), sy(state.course.y), 14, 0, Math.PI * 2);
  ctx.stroke();
}

// The orbit ring around a survey target, with the gold channel arc
// filling as the survey runs.
function paintOrbit(state, ctx, sx, sy) {
  const target = state.surveyTarget;
  if (!target) return;
  const px = sx(target.x);
  const py = sy(target.y);
  const orbitR = target.radius + CONFIG.survey.orbitPad;
  ctx.strokeStyle = 'rgba(220, 230, 250, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(px, py, orbitR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  const progress = state.survey ? state.survey.progress || 0 : 0;
  if (progress > 0) {
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, orbitR, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
  }
}

// The gold flash that lands with a fresh discovery, gone in just over
// a second.
function paintFlash(state, ctx, sx, sy, now) {
  const d = state.discovery;
  if (!d) return;
  const at = d.at ?? d.time ?? now;
  const age = now - at;
  if (age < 0 || age > 1.2) return;
  const site = d.site || d;
  const px = sx(site.x ?? state.ship.x);
  const py = sy(site.y ?? state.ship.y);
  const radius = 40 + age * 260;
  ctx.strokeStyle = `rgba(242, 193, 78, ${(1 - age / 1.2) * 0.8})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.stroke();
}

// The Wrenlight herself: a drift trail, a flickering flame under thrust,
// a dart hull with a lit cockpit, and her name riding below.
function paintShip(state, ctx, sx, sy, w, h, now) {
  const ship = state.ship;
  const px = sx(ship.x);
  const py = sy(ship.y);

  for (const mote of ship.trail || []) {
    const life = Math.max(0, mote.life / mote.max);
    ctx.fillStyle = `rgba(120, 200, 255, ${0.45 * life})`;
    ctx.beginPath();
    ctx.arc(sx(mote.x), sy(mote.y), 1 + 2.5 * life, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fresh from a hit, the hull blinks in and out.
  const blinking = now < ship.invulnerableUntil && Math.floor(now * 12) % 2 === 0;
  if (!blinking) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 0.75 + 0.25 * Math.sin(now * 40);
      const flameLen = 26 * flicker;
      const flame = ctx.createLinearGradient(-12, 0, -12 - flameLen, 0);
      flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      flame.addColorStop(1, 'rgba(255, 110, 30, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flameLen, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    const hull = ctx.createLinearGradient(-12, 0, 18, 0);
    hull.addColorStop(0, '#8a93a8');
    hull.addColorStop(1, '#e8ecf4');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#3a4152';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7fe3ff';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a5a';
    ctx.beginPath();
    ctx.arc(-8, -9, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7dff8a';
    ctx.beginPath();
    ctx.arc(-8, 9, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawLabel(ctx, 'WRENLIGHT', px, py + 28, 'rgba(255, 255, 255, 0.75)', 12);
}

// A soft darkening at the frame edges, so the middle of the view reads.
function paintVignette(ctx, w, h) {
  const shade = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
  shade.addColorStop(0, 'rgba(0, 0, 8, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 8, 0.35)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

// A centred canvas label with a dark halo so it reads over any planet.
function drawLabel(ctx, text, x, y, color, size = 15) {
  ctx.font = '600 ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(2, 4, 12, 0.8)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

// Turn a #rrggbb colour into an rgba() string at the given opacity.
function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// A lighter version of a hex colour, for the sunlit side of a world.
function lighten(hex) {
  return shade(hex, 70);
}

// A darker version, for the far side.
function darken(hex) {
  return shade(hex, -55);
}

function shade(hex, amount) {
  const r = clampByte(parseInt(hex.slice(1, 3), 16) + amount);
  const g = clampByte(parseInt(hex.slice(3, 5), 16) + amount);
  const b = clampByte(parseInt(hex.slice(5, 7), 16) + amount);
  return `rgb(${r}, ${g}, ${b})`;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, v));
}
