// STARFALL SURVEY — canvas drawing. One job: make the Ashen Reach read as
// places in a single frame — big planets with character, a ship you know at a
// glance, a scan that answers, a discovery that lands. All art is drawn in
// code; there are no image assets.
import { CONFIG } from './config.js';

/** Camera: follows the ship, clamped to the sector. */
export function cameraFor(state, w, h) {
  const x = Math.max(w / 2, Math.min(CONFIG.worldWidth - w / 2, state.ship.x));
  const y = Math.max(h / 2, Math.min(CONFIG.worldHeight - h / 2, state.ship.y));
  return { x, y, w, h };
}

/** Draw the whole scene into `ctx` (already sized to the viewport). */
export function render(state, ctx, w, h) {
  const cam = cameraFor(state, w, h);
  const now = state.missionClock;

  drawSpace(ctx, state, cam, w, h);
  if (state.chartOpen) {
    // The chart is the whole frame: the world stays out of the way.
    drawChart(ctx, state, w, h);
    return;
  }
  drawStation(ctx, state, cam);
  for (const field of state.world.fields) drawField(ctx, state, field, cam, now);
  for (const site of state.world.sites) {
    if (site.revealed) drawSite(ctx, state, site, cam, now);
  }
  drawScan(ctx, state, cam);
  drawCourse(ctx, state, cam);
  drawOrbitRing(ctx, state, cam);
  drawDiscoveryFlash(ctx, state, cam, now);
  drawShip(ctx, state, cam, now);
  drawVignette(ctx, w, h);
}

function toScreen(cam, x, y) {
  return { x: x - cam.x + cam.w / 2, y: y - cam.y + cam.h / 2 };
}

function drawSpace(ctx, state, cam, w, h) {
  const now = state.missionClock;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#080c20');
  g.addColorStop(0.5, '#0b1029');
  g.addColorStop(1, '#120b28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Nebula wash: five soft, fixed clouds of colour in world space.
  drawNebula(ctx, cam, 1300, 800, 950, 'rgba(70, 50, 150, 0.24)');
  drawNebula(ctx, cam, 3700, 2700, 1050, 'rgba(20, 95, 115, 0.20)');
  drawNebula(ctx, cam, 2500, 500, 750, 'rgba(150, 60, 55, 0.13)');
  drawNebula(ctx, cam, 800, 2400, 800, 'rgba(150, 110, 40, 0.12)');
  drawNebula(ctx, cam, 4200, 900, 850, 'rgba(90, 40, 140, 0.16)');

  // Three parallax star layers, twinkling gently.
  for (const layer of state.world.stars) {
    for (const s of layer.list) {
      // Parallax: stars drift slower than the world, so anchor them to the camera.
      const sx = ((s.x - cam.x * layer.parallax) % CONFIG.worldWidth + CONFIG.worldWidth) % CONFIG.worldWidth - cam.x + cam.w / 2;
      const sy = ((s.y - cam.y * layer.parallax) % CONFIG.worldHeight + CONFIG.worldHeight) % CONFIG.worldHeight - cam.y + cam.h / 2;
      const tw = 0.55 + 0.45 * Math.sin(now * 1.7 + s.tw);
      ctx.globalAlpha = tw * (0.35 + layer.parallax * 0.6);
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Shooting stars: brief streaks crossing the sky on a slow loop.
  for (const m of state.world.meteors) {
    const t = ((now + m.offset) % m.period) / m.period;
    if (t > 0.22) continue; // most of the loop the meteor is dark
    const travel = t * 1400;
    const mx = ((m.x - cam.x * 0.4) % CONFIG.worldWidth + CONFIG.worldWidth) % CONFIG.worldWidth - cam.x + cam.w / 2 + Math.cos(m.angle) * travel;
    const my = ((m.y - cam.y * 0.4) % CONFIG.worldHeight + CONFIG.worldHeight) % CONFIG.worldHeight - cam.y + cam.h / 2 + Math.sin(m.angle) * travel;
    const fade = 1 - t / 0.22;
    ctx.strokeStyle = `rgba(220, 235, 255, ${0.7 * fade})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx - Math.cos(m.angle) * 70, my - Math.sin(m.angle) * 70);
    ctx.stroke();
  }

  // Sector boundary: a faint frame around the charted Reach.
  const tl = toScreen(cam, 0, 0);
  ctx.strokeStyle = 'rgba(120, 160, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tl.x, tl.y, CONFIG.worldWidth, CONFIG.worldHeight);
}

function drawNebula(ctx, cam, x, y, r, color) {
  const p = toScreen(cam, x, y);
  if (p.x < -r || p.x > cam.w + r || p.y < -r || p.y > cam.h + r) return;
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawStation(ctx, state, cam) {
  const s = state.world.station;
  const p = toScreen(cam, s.x, s.y);
  if (p.x < -180 || p.x > cam.w + 180 || p.y < -180 || p.y > cam.h + 180) return;

  // Dock radius, faint.
  ctx.strokeStyle = 'rgba(140, 200, 255, 0.18)';
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, CONFIG.station.dockRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Warm glow, ring, and hub.
  const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 110);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.32)');
  glow.addColorStop(1, 'rgba(255, 214, 130, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 110, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d8c08a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2a2f45';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 35, 0, Math.PI * 2);
  ctx.fill();
  // Spokes and docking arms.
  ctx.strokeStyle = '#b8a06a';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * 35, p.y + Math.sin(a) * 35);
    ctx.lineTo(p.x + Math.cos(a) * 62, p.y + Math.sin(a) * 62);
    ctx.stroke();
  }
  // Beacon: a slow amber blink.
  const blink = 0.5 + 0.5 * Math.sin(state.missionClock * 2.4);
  ctx.fillStyle = `rgba(255, 190, 80, ${0.5 + blink * 0.5})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
  ctx.fill();

  label(ctx, p.x, p.y - 76, 'EMBER STATION', '#ffd682');
}

function drawField(ctx, state, field, cam, now) {
  for (const rock of field.rocks) {
    const rx = field.x + rock.ox + Math.sin(now * rock.speed + rock.phase) * 26;
    const ry = field.y + rock.oy + Math.cos(now * rock.speed + rock.phase) * 26;
    const p = toScreen(cam, rx, ry);
    if (p.x < -40 || p.x > cam.w + 40 || p.y < -40 || p.y > cam.h + 40) continue;
    ctx.fillStyle = '#6d6a72';
    ctx.strokeStyle = '#3f3d46';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rock.phase;
      const rr = rock.r * (0.8 + 0.25 * Math.sin(rock.phase * 3 + i));
      const vx = p.x + Math.cos(a) * rr;
      const vy = p.y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawSite(ctx, state, site, cam, now) {
  const p = toScreen(cam, site.x, site.y);
  if (p.x < -260 || p.x > cam.w + 260 || p.y < -260 || p.y > cam.h + 260) return;
  const r = site.radius;

  // Halo glow.
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 2.1);
  glow.addColorStop(0, hexA(site.glow, 0.36));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  body.addColorStop(0, site.color);
  body.addColorStop(1, shade(site.color, 0.45));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Kind-specific surface.
  if (site.kind === 'giant') {
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.55)';
    ctx.lineWidth = 4;
    for (const [dy, w] of [[-r * 0.45, r * 1.7], [0, r * 1.95], [r * 0.45, r * 1.7]]) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + dy, w / 2, r * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Ring.
    ctx.strokeStyle = 'rgba(232, 176, 106, 0.85)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.7, r * 0.42, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 230, 180, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.85, r * 0.5, -0.28, 0, Math.PI * 2);
    ctx.stroke();
  } else if (site.kind === 'ember') {
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r * 0.2, p.y + Math.sin(a) * r * 0.2);
      ctx.lineTo(p.x + Math.cos(a + 0.7) * r * 0.85, p.y + Math.sin(a + 0.7) * r * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 120, 40, 0.8)';
    ctx.beginPath();
    ctx.arc(p.x + r * 0.3, p.y - r * 0.25, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'ocean') {
    ctx.strokeStyle = 'rgba(220, 240, 255, 0.5)';
    ctx.lineWidth = 5;
    for (const dy of [-r * 0.4, 0, r * 0.4]) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + dy, r * 0.9, r * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - r * 0.86, r * 0.42, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'verdant') {
    ctx.fillStyle = 'rgba(30, 90, 40, 0.5)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.8;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.5, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'crystal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * r * 0.9, p.y + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
  } else if (site.kind === 'frost') {
    // Pale ice caps and a cracked glacier sheet.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - r * 0.8, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 160, 200, 0.8)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 1.1;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r * 0.15, p.y + Math.sin(a) * r * 0.15);
      ctx.lineTo(p.x + Math.cos(a + 0.5) * r * 0.8, p.y + Math.sin(a + 0.5) * r * 0.8);
      ctx.stroke();
    }
  } else if (site.kind === 'storm') {
    // Spiral cloud bands turning around the eye.
    ctx.strokeStyle = 'rgba(240, 230, 255, 0.55)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.35 + i * 0.28);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, i * 1.2, i * 1.2 + Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 230, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'derelict') {
    ctx.fillStyle = '#8f887c';
    ctx.fillRect(p.x - r * 0.7, p.y - r * 0.28, r * 1.4, r * 0.56);
    ctx.fillStyle = '#5a5348';
    ctx.fillRect(p.x - r * 0.25, p.y - r * 0.7, r * 0.5, r * 1.4);
    ctx.fillStyle = 'rgba(255, 200, 90, 0.8)';
    ctx.beginPath();
    ctx.arc(p.x + r * 0.4, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'ruins') {
    // Broken stone arches on a dusty plain.
    ctx.strokeStyle = '#8a6f3d';
    ctx.lineWidth = 6;
    for (const [dx, h] of [[-r * 0.45, r * 0.7], [r * 0.4, r * 0.55]]) {
      ctx.beginPath();
      ctx.arc(p.x + dx, p.y + r * 0.25, h / 2, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 220, 140, 0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - r * 0.1, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(now * 2.2);
    ctx.strokeStyle = `rgba(199, 139, 240, ${0.35 + pulse * 0.45})`;
    ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + i * 14 + pulse * 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (site.kind === 'choir') {
    const pulse = 0.5 + 0.5 * Math.sin(now * 1.4);
    ctx.fillStyle = `rgba(242, 236, 216, ${0.5 + pulse * 0.4})`;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * 0.55, p.y + Math.sin(a) * r * 0.55, 6 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12 + pulse * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Night side: a soft shadow on the far half.
  ctx.fillStyle = 'rgba(2, 4, 14, 0.28)';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, Math.PI * 0.15, Math.PI * 1.15);
  ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fill();

  // Relic sites carry a small diamond marker under the name.
  // Labels hide where they would collide with the HUD chrome (top bars and
  // title chip, the survey-log panel, the minimap): the planet still reads,
  // the text stays clean.
  const labelY = p.y - r - 16;
  const labelClear = labelY > 150 && p.x < 920 && !(p.x < 280 && p.y > 560);
  if (labelClear) {
    label(ctx, p.x, labelY, site.name.toUpperCase(), site.surveyed ? '#ffd682' : '#dfe8ff');
    if (site.surveyed) {
      ctx.fillStyle = '#ffd682';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('✓ SURVEYED', p.x, labelY - 20);
    } else if (site.relics > 0) {
      ctx.fillStyle = '#c78bf0';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('◆ RELIC HERE', p.x, labelY - 20);
    }
  }
}

function drawScan(ctx, state, cam) {
  if (!state.scan.active) return;
  const p = toScreen(cam, state.scan.x, state.scan.y);
  const alpha = Math.max(0, 1 - state.scan.r / state.scan.maxR);
  ctx.strokeStyle = `rgba(120, 220, 255, ${0.75 * alpha})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, state.scan.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120, 220, 255, ${0.3 * alpha})`;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(p.x, p.y, state.scan.r * 0.92, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCourse(ctx, state, cam) {
  if (!state.course) return;
  const ship = toScreen(cam, state.ship.x, state.ship.y);
  const target = toScreen(cam, state.course.x, state.course.y);
  ctx.strokeStyle = 'rgba(255, 214, 130, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 214, 130, 0.9)';
  ctx.beginPath();
  ctx.arc(target.x, target.y, 10, 0, Math.PI * 2);
  ctx.stroke();
}

function drawOrbitRing(ctx, state, cam) {
  const target = state.surveyTarget;
  if (!target) return;
  const p = toScreen(cam, target.x, target.y);
  const orbit = target.radius + CONFIG.survey.orbitPad;
  ctx.strokeStyle = 'rgba(140, 220, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, orbit, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (state.survey.progress > 0) {
    ctx.strokeStyle = '#ffd682';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, orbit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.survey.progress);
    ctx.stroke();
  }
}

/** A gold flash rings out from a fresh discovery, then fades. */
function drawDiscoveryFlash(ctx, state, cam, now) {
  const card = state.discovery;
  if (!card || now > card.until) return;
  const age = now - (card.until - 4.5);
  if (age > 1.2) return;
  const p = toScreen(cam, card.site.x, card.site.y);
  const alpha = Math.max(0, 1 - age / 1.2);
  ctx.strokeStyle = `rgba(255, 214, 130, ${0.8 * alpha})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, card.site.radius + 20 + age * 260, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShip(ctx, state, cam, now) {
  const ship = state.ship;
  const p = toScreen(cam, ship.x, ship.y);
  if (p.x < -80 || p.x > cam.w + 80 || p.y < -80 || p.y > cam.h + 80) return;

  // Engine trail: a long, bright wake.
  for (const t of ship.trail) {
    const tp = toScreen(cam, t.x, t.y);
    ctx.globalAlpha = (t.life / t.max) * 0.6;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 4.5 * (t.life / t.max) + 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);

  // Engine flame: a long flickering tongue when thrusting.
  if (ship.thrusting) {
    const flick = 38 + Math.sin(now * 42) * 10;
    const fg = ctx.createLinearGradient(-16, 0, -16 - flick, 0);
    fg.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    fg.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-16, -9);
    ctx.lineTo(-16 - flick, 0);
    ctx.lineTo(-16, 9);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a bigger dart silhouette the eye knows at a glance.
  const blink = now < ship.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.fillStyle = '#e8eefc';
  ctx.strokeStyle = '#7d8db0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-17, -14);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-17, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#58c8e8';
  ctx.beginPath();
  ctx.arc(9, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  // Wing lights.
  ctx.fillStyle = '#ff5a5a';
  ctx.beginPath();
  ctx.arc(-13, -11, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5aff8a';
  ctx.beginPath();
  ctx.arc(-13, 11, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;

  label(ctx, p.x, p.y + 42, 'WRENLIGHT', '#dfe8ff');
}

function drawChart(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.88)';
  ctx.fillRect(0, 0, w, h);
  // The panel sits below the HUD bars and title chip, above the prompt.
  ctx.strokeStyle = 'rgba(140, 200, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 118, w - 48, h - 174);

  ctx.fillStyle = '#dfe8ff';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR CHART — THE ASHEN REACH', 48, 156);
  ctx.font = '16px monospace';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText(`${state.surveyedCount} / 21 SITES CHARTED   ·   ${state.cores} ⬡ DATA CORES   ·   ${state.relics} ◆ RELICS   ·   FUEL ${Math.round(state.ship.fuel)} / ${state.ship.maxFuel}`, 48, 184);
  ctx.font = '15px monospace';
  ctx.fillStyle = '#ffd682';
  ctx.fillText('● surveyed    ● revealed    ? uncharted    ◆ relic site    — route flown', 48, 210);

  // Fit the whole sector into the panel.
  const pad = 90;
  const mapTop = 226;
  const mapBottom = h - 110;
  const sx = (w - pad * 2) / CONFIG.worldWidth;
  const sy = (mapBottom - mapTop) / CONFIG.worldHeight;
  const s = Math.min(sx, sy);
  const ox = pad + (w - pad * 2 - CONFIG.worldWidth * s) / 2;
  const oy = mapTop + (mapBottom - mapTop - CONFIG.worldHeight * s) / 2;
  const map = (x, y) => ({ x: ox + x * s, y: oy + y * s });

  // Surveyed route: lines between surveyed sites in survey order.
  const done = state.world.sites.filter((x) => x.surveyed);
  ctx.strokeStyle = 'rgba(255, 214, 130, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  const st = map(state.world.station.x, state.world.station.y);
  ctx.moveTo(st.x, st.y);
  for (const site of done) {
    const q = map(site.x, site.y);
    ctx.lineTo(q.x, q.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Station.
  ctx.fillStyle = '#ffd682';
  ctx.beginPath();
  ctx.arc(st.x, st.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '15px monospace';
  ctx.fillStyle = '#ffd682';
  // Station label goes left: the cluster east of the station would collide
  // with a label drawn to the right.
  ctx.textAlign = 'right';
  ctx.fillText('EMBER STATION', st.x - 12, st.y + 5);
  ctx.textAlign = 'left';

  // Sites: surveyed gold, revealed white, unrevealed a faint question.
  for (const site of state.world.sites) {
    const q = map(site.x, site.y);
    if (!site.revealed) {
      ctx.fillStyle = 'rgba(159, 180, 216, 0.5)';
      ctx.font = '16px monospace';
      ctx.fillText('?', q.x - 5, q.y + 5);
      continue;
    }
    ctx.fillStyle = site.surveyed ? '#ffd682' : site.color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, site.surveyed ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    if (site.relics > 0 && !site.surveyed) {
      ctx.fillStyle = '#c78bf0';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('◆', q.x - 5, q.y - 10);
    }
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '15px monospace';
    // Labels on the right side run under the survey-log panel: flip them left.
    if (q.x > w * 0.62) {
      ctx.textAlign = 'right';
      ctx.fillText(site.name.toUpperCase(), q.x - 10, q.y + 5);
      ctx.textAlign = 'left';
    } else {
      ctx.fillText(site.name.toUpperCase(), q.x + 10, q.y + 5);
    }
  }

  // The ship.
  const sh = map(state.ship.x, state.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sh.x, sh.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sh.x, sh.y, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Hint, inside the panel above the prompt.
  ctx.font = '15px monospace';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('M — close chart    ·    click a site to plot a course', 48, h - 78);
}

function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(2,4,12,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function label(ctx, x, y, text, color) {
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(2, 4, 12, 0.7)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shade(hex, f) {
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * f);
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * f);
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * f);
  return `rgb(${r}, ${g}, ${b})`;
}
