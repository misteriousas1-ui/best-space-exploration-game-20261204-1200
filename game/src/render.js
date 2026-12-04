// Starfall Survey — all canvas drawing. The camera follows the ship
// and stays clamped to the world; the frame is drawn back to front,
// with the flare banner, minimap and survey ribbon laid over the top.

import { FONTS, PALETTE, VIEW, WORLD } from './config.js';
import { SHIP } from './config.js';

const TAU = Math.PI * 2;

export function cameraFor(state) {
  const ship = state.ship;
  return {
    x: Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2)),
    y: Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2)),
  };
}

export function drawFrame(ctx, state) {
  const cam = cameraFor(state);
  const { sun } = state.system;
  const t = state.time;

  // Space.
  ctx.fillStyle = PALETTE.space;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Nebulae: soft radial washes.
  for (const neb of state.system.nebulae) {
    const g = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
    g.addColorStop(0, hexAlpha(neb.colour, neb.alpha));
    g.addColorStop(1, hexAlpha(neb.colour, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(neb.x, neb.y, neb.r, 0, TAU);
    ctx.fill();
  }

  // Stars, twinkling on their own phases.
  for (const star of state.system.stars) {
    const tw = 0.55 + 0.45 * Math.sin(t * star.speed + star.phase);
    ctx.globalAlpha = tw;
    ctx.fillStyle = star.tint;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Aurelia, the sun, with its warm glow.
  const glow = ctx.createRadialGradient(sun.x, sun.y, sun.radius * 0.4, sun.x, sun.y, sun.radius * 3.2);
  glow.addColorStop(0, 'rgba(255, 154, 60, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 154, 60, 0.18)');
  glow.addColorStop(1, 'rgba(255, 154, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sun.radius * 3.2, 0, TAU);
  ctx.fill();
  const core = ctx.createRadialGradient(
    sun.x - sun.radius * 0.25, sun.y - sun.radius * 0.25, 4,
    sun.x, sun.y, sun.radius,
  );
  core.addColorStop(0, PALETTE.sunCore);
  core.addColorStop(1, PALETTE.sunGlow);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sun.radius, 0, TAU);
  ctx.fill();

  // Orbit guides.
  ctx.strokeStyle = 'rgba(180, 200, 235, 0.13)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 8]);
  for (const planet of state.system.planets) {
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, planet.orbit, 0, TAU);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Belt rocks: seeded irregular polygons, drifting on their orbits.
  for (const rock of state.system.asteroids) {
    ctx.fillStyle = rock.shade;
    ctx.beginPath();
    rock.verts.forEach((v, i) => {
      const px = rock.x + Math.cos(v.angle) * rock.radius * v.mult;
      const py = rock.y + Math.sin(v.angle) * rock.radius * v.mult;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
  }

  // The comet, with a fading tail behind it.
  drawComet(ctx, state.system.comet);

  // Planets.
  for (const planet of state.system.planets) {
    drawPlanet(ctx, planet, t);
  }

  // Harborlight and the depots, drawn as small structures with labels.
  drawDock(ctx, state.system.station, 'HARBORLIGHT');
  for (const depot of state.system.depots) drawDock(ctx, depot, depot.name.toUpperCase());

  // Nav target: a dashed gold line and a ring where the ship is headed.
  if (state.nav) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(state.nav.x, state.nav.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(state.nav.x, state.nav.y, 12, 0, TAU);
    ctx.stroke();
  }

  // Engine trail: the ship's recent path, fading behind it.
  const trail = state.trail;
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i += 1) {
      ctx.strokeStyle = `rgba(120, 190, 255, ${(i / trail.length) * 0.35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
  }

  // The Kestrel.
  drawShip(ctx, state, t);

  // Scan ring with its percentage label.
  if (state.scan.target) {
    const target = state.scan.target.ref;
    const radius = target.kind === 'planet'
      ? target.radius + 26
      : 34;
    const cx = target.x;
    const cy = target.y;
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + TAU * state.scan.progress);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(89, 216, 232, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 7, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `bold 15px ${FONTS.hud}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `${target.name.toUpperCase()} ${Math.floor(state.scan.progress * 100)}%`,
      cx, cy - radius - 14,
    );
  }

  // Labels: every world and every revealed signal, except the world
  // currently being scanned — the ring already names it.
  ctx.font = `12px ${FONTS.hud}`;
  ctx.textAlign = 'center';
  for (const planet of state.system.planets) {
    if (state.scan.target && state.scan.target.ref === planet) continue;
    ctx.fillStyle = planet.surveyed ? PALETTE.green : 'rgba(232, 236, 244, 0.85)';
    ctx.fillText(planet.name, planet.x, planet.y - planet.radius - 10);
  }
  for (const anomaly of state.system.anomalies) {
    if (!anomaly.revealed || anomaly.charted) continue;
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`? ${anomaly.name}`, anomaly.x, anomaly.y - 16);
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.7)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(anomaly.x, anomaly.y, 10, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();

  // Flare banner across the top.
  if (state.flare.active) {
    ctx.fillStyle = 'rgba(160, 20, 20, 0.85)';
    ctx.fillRect(0, 0, VIEW.width, 26);
    ctx.fillStyle = '#ffd9d9';
    ctx.font = `bold 13px ${FONTS.hud}`;
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR FLARE — SCANS AT HALF SPEED', VIEW.width / 2, 18);
  }

  drawMinimap(ctx, state);
  drawRibbon(ctx, state);
}

function drawComet(ctx, comet) {
  const tail = 90;
  const len = Math.hypot(comet.vx, comet.vy) || 1;
  const ux = comet.vx / len;
  const uy = comet.vy / len;
  for (let i = 0; i < 5; i += 1) {
    const f = i / 5;
    ctx.strokeStyle = `rgba(190, 225, 255, ${0.5 * (1 - f)})`;
    ctx.lineWidth = 3 - f * 2;
    ctx.beginPath();
    ctx.moveTo(comet.x - ux * tail * f, comet.y - uy * tail * f);
    ctx.lineTo(comet.x - ux * tail * (f + 0.2), comet.y - uy * tail * (f + 0.2));
    ctx.stroke();
  }
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath();
  ctx.arc(comet.x, comet.y, 4, 0, TAU);
  ctx.fill();
}

function drawPlanet(ctx, planet, t) {
  const { x, y, radius: r, colours } = planet;

  // Rings for the gas giant, drawn behind the body.
  if (planet.name === 'Gossamer') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(232, 217, 176, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.42, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 217, 176, 0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.05, r * 0.52, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Body: radial shading, seeded surface marks or bands.
  const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  shade.addColorStop(0, colours.light);
  shade.addColorStop(0.55, colours.base);
  shade.addColorStop(1, colours.dark);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();

  if (planet.bands.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    for (const band of planet.bands) {
      ctx.fillStyle = band.tone === 'light' ? 'rgba(242, 227, 184, 0.5)' : 'rgba(138, 111, 69, 0.45)';
      ctx.fillRect(x - r, y + band.offset - band.width / 2, r * 2, band.width);
    }
    ctx.restore();
  }
  for (const mark of planet.marks) {
    ctx.fillStyle = mark.shade === 'dark' ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(x + mark.dx, y + mark.dy, mark.r, 0, TAU);
    ctx.fill();
  }

  // Night side and atmosphere rim.
  ctx.fillStyle = 'rgba(3, 5, 12, 0.35)';
  ctx.beginPath();
  ctx.arc(x + r * 0.28, y + r * 0.2, r * 0.92, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(colours.rim, 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();

  // Surveyed worlds wear a green dashed ring.
  if (planet.surveyed) {
    ctx.strokeStyle = PALETTE.green;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(x, y, r + 9, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawDock(ctx, dock, label) {
  ctx.fillStyle = '#c8ccd8';
  ctx.fillRect(dock.x - 14, dock.y - 4, 28, 8);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(dock.x - 3, dock.y - 12, 6, 24);
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(dock.x, dock.y, 20, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(232, 236, 244, 0.9)';
  ctx.font = `11px ${FONTS.hud}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, dock.x, dock.y - 28);
}

function drawShip(ctx, state, t) {
  const ship = state.ship;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);

  // Engine flame, flickering while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(t * 47) * 4 + Math.sin(t * 91) * 2;
    const flame = ctx.createLinearGradient(-10, 0, -10 - flick, 0);
    flame.addColorStop(0, '#ffd97a');
    flame.addColorStop(0.5, '#ff8a3c');
    flame.addColorStop(1, 'rgba(255, 90, 31, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - flick, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }

  // Dart hull with a gold spine and a blue cockpit dot.
  ctx.fillStyle = '#dfe6f2';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-6, 0);
  ctx.stroke();
  ctx.fillStyle = '#59a8ff';
  ctx.beginPath();
  ctx.arc(6, 0, 3, 0, TAU);
  ctx.fill();

  // Red shield blink while invulnerable after a hit.
  if (state.invuln > 0 && Math.floor(t * 10) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255, 90, 90, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, SHIP.radius + 7, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const w = 208;
  const h = 150;
  const x0 = VIEW.width - w - 14;
  const y0 = VIEW.height - h - 14;
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;

  ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = 'rgba(180, 200, 235, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, y0, w, h);

  const dot = (wx, wy, r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x0 + wx * sx, y0 + wy * sy, r, 0, TAU);
    ctx.fill();
  };
  dot(state.system.sun.x, state.system.sun.y, 4, PALETTE.sunGlow);
  for (const planet of state.system.planets) {
    dot(planet.x, planet.y, 3, planet.surveyed ? PALETTE.green : planet.colours.light);
  }
  for (const anomaly of state.system.anomalies) {
    if (anomaly.revealed && !anomaly.charted) dot(anomaly.x, anomaly.y, 2.5, PALETTE.pink);
  }
  dot(state.ship.x, state.ship.y, 3.5, PALETTE.gold);
}

function drawRibbon(ctx, state) {
  const text = `SURVEY ${state.surveyedCount}/7 · ANOMALIES ${state.anomalyCount}/3 · BEACON ${state.beaconFound ? 'FOUND' : 'MISSING'}`;
  ctx.font = `bold 13px ${FONTS.hud}`;
  const tw = ctx.measureText(text).width;
  const w = tw + 28;
  const x0 = (VIEW.width - w) / 2;
  const y0 = VIEW.height - 44;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
  ctx.fillRect(x0, y0, w, 26);
  ctx.strokeStyle = 'rgba(180, 200, 235, 0.3)';
  ctx.strokeRect(x0, y0, w, 26);
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, y0 + 18);
  const done = (state.surveyedCount + state.anomalyCount + (state.beaconFound ? 1 : 0)) / 11;
  ctx.fillStyle = PALETTE.green;
  ctx.fillRect(x0 + 6, y0 + 22, (w - 12) * done, 2);
}

function hexAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
