// Starfall Survey — the simulation. No drawing, no DOM: the same code
// runs in the browser and in the headless probes. Every step is one
// fixed slice of time; main.js calls stepWorld sixty times a second.

import {
  ANOMALIES, BELT, DEPOTS, FLARE, FUEL, MISSION_SECONDS, NEBULA_COUNT,
  PLANETS, ROCK, SCAN, SCORE, SEED, SHIP, STAR_COUNT, STATION, WORLD,
} from './config.js';
import { floatIn, intIn, makeRng, pick } from './rng.js';

const SUN = { x: WORLD.width / 2, y: WORLD.height / 2, radius: 64 };
const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------------------------------------------------------------- system

export function buildSystem(seed) {
  const rng = makeRng(seed);
  const station = { x: SUN.x + STATION.dx, y: SUN.y + STATION.dy, name: STATION.name };
  const stationAngle = Math.atan2(STATION.dy, STATION.dx);

  const planets = PLANETS.map((def, i) => {
    let angle = stationAngle + 0.9 + i * 0.62 + floatIn(rng, -0.12, 0.12);
    const orbit = def.orbitRadius + floatIn(rng, -12, 12);
    let x = SUN.x + Math.cos(angle) * orbit;
    let y = SUN.y + Math.sin(angle) * orbit;
    // Keep the launch point clear: no world may crowd the station.
    while (dist(x, y, station.x, station.y) < def.radius + 190) {
      angle += 0.13;
      x = SUN.x + Math.cos(angle) * orbit;
      y = SUN.y + Math.sin(angle) * orbit;
    }
    const marks = [];
    const markCount = intIn(rng, 8, 14);
    for (let m = 0; m < markCount; m += 1) {
      const a = floatIn(rng, 0, TAU);
      const d = floatIn(rng, 0, def.radius * 0.62);
      marks.push({
        dx: Math.cos(a) * d, dy: Math.sin(a) * d,
        r: floatIn(rng, def.radius * 0.08, def.radius * 0.22),
        shade: rng() < 0.5 ? 'dark' : 'light',
      });
    }
    const bands = def.name === 'Gossamer'
      ? Array.from({ length: 5 }, (_, b) => ({
          offset: (b - 2) * def.radius * 0.34,
          width: def.radius * 0.16,
          tone: b % 2 === 0 ? 'light' : 'dark',
        }))
      : [];
    return {
      ...def, x, y, angle, orbit,
      surveyed: false, marks, bands,
    };
  });

  const anomalies = ANOMALIES.map((def) => {
    const parent = planets.find((p) => p.name === def.parent);
    const a = floatIn(rng, 0, TAU);
    const d = parent.radius + floatIn(rng, 130, 190);
    return {
      ...def,
      x: parent.x + Math.cos(a) * d,
      y: parent.y + Math.sin(a) * d,
      revealed: false, charted: false,
    };
  });

  const asteroids = Array.from({ length: ROCK.count }, () => {
    const verts = Array.from({ length: 8 }, (_, v) => ({
      angle: (v / 8) * TAU,
      mult: floatIn(rng, 0.7, 1.25),
    }));
    const orbit = floatIn(rng, BELT.inner, BELT.outer);
    return {
      orbit, angle: floatIn(rng, 0, TAU),
      spin: floatIn(rng, 0.008, 0.02) * (rng() < 0.5 ? -1 : 1),
      radius: floatIn(rng, 9, 22),
      x: SUN.x + Math.cos(0) * orbit, y: SUN.y,
      verts, shade: pick(rng, ['#6a6258', '#7d7468', '#57503f']),
    };
  });
  for (const rock of asteroids) {
    rock.x = SUN.x + Math.cos(rock.angle) * rock.orbit;
    rock.y = SUN.y + Math.sin(rock.angle) * rock.orbit;
  }

  const stars = Array.from({ length: STAR_COUNT }, () => ({
    x: floatIn(rng, 0, WORLD.width),
    y: floatIn(rng, 0, WORLD.height),
    r: floatIn(rng, 0.5, 1.8),
    tint: pick(rng, ['#ffffff', '#cfe0ff', '#ffe9c4', '#ffb3a0']),
    phase: floatIn(rng, 0, TAU),
    speed: floatIn(rng, 0.5, 2),
  }));

  const nebulae = Array.from({ length: NEBULA_COUNT }, () => ({
    x: floatIn(rng, 300, WORLD.width - 300),
    y: floatIn(rng, 300, WORLD.height - 300),
    r: floatIn(rng, 260, 520),
    colour: pick(rng, ['#3a2a6e', '#1d4a5e', '#5e2a4a', '#243a6e']),
    alpha: floatIn(rng, 0.1, 0.16),
  }));

  const comet = {
    x: floatIn(rng, 400, WORLD.width - 400),
    y: floatIn(rng, 400, WORLD.height - 400),
    vx: floatIn(rng, 28, 46) * (rng() < 0.5 ? -1 : 1),
    vy: floatIn(rng, 18, 30) * (rng() < 0.5 ? -1 : 1),
  };

  return {
    seed, sun: SUN, station,
    depots: DEPOTS.map((d) => ({ ...d })),
    planets, anomalies, asteroids, stars, nebulae, comet,
  };
}

// ------------------------------------------------------------------ state

export function freshState(system) {
  const state = {
    system,
    status: 'title',
    time: 0,
    elapsed: 0,
    ship: {
      x: system.station.x, y: system.station.y,
      vx: 0, vy: 0,
      heading: Math.atan2(STATION.dy, STATION.dx),
      thrusting: false,
    },
    fuel: FUEL.start,
    hull: SHIP.hull,
    clock: MISSION_SECONDS,
    credits: 0,
    surveyedCount: 0,
    anomalyCount: 0,
    beaconFound: false,
    log: [],
    scan: { target: null, progress: 0 },
    nav: null,
    trail: [],
    invuln: 0,
    docked: null,
    flare: { active: false, quietLeft: 100, activeLeft: 0 },
    events: {},
    loseReason: null,
    winBonus: 0,
    lowFuelWarned: false,
    rng: makeRng(SEED ^ 0x5f3a),
  };
  appendLog(state, 'SSV Kestrel away from Harborlight — survey all seven worlds, find the beacon.', 'info');
  return state;
}

export function appendLog(state, text, kind) {
  state.log.push({ text, kind: kind || 'info' });
  while (state.log.length > 40) state.log.shift();
}

export function surveyFraction(state) {
  return {
    planets: state.surveyedCount,
    anomalies: state.anomalyCount,
    beacon: state.beaconFound,
  };
}

// The title screen never runs the mission: only the comet and the belt
// drift, so the clock still reads eight minutes when play begins.
export function driftAmbient(state, dt) {
  state.time += dt;
  moveComet(state.system, dt);
  moveBelt(state.system, dt);
}

function moveComet(system, dt) {
  const c = system.comet;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (c.x < -120) c.x = WORLD.width + 120;
  if (c.x > WORLD.width + 120) c.x = -120;
  if (c.y < -120) c.y = WORLD.height + 120;
  if (c.y > WORLD.height + 120) c.y = -120;
}

function moveBelt(system, dt) {
  for (const rock of system.asteroids) {
    rock.angle += rock.spin * dt;
    rock.x = system.sun.x + Math.cos(rock.angle) * rock.orbit;
    rock.y = system.sun.y + Math.sin(rock.angle) * rock.orbit;
  }
}

// ------------------------------------------------------------------- step

export function stepWorld(state, controls, dt) {
  state.events = {};
  if (state.status !== 'playing') return state.events;
  state.time += dt;
  state.elapsed += dt;

  // Solar flare cycle: a long quiet stretch, then fourteen seconds
  // of halved scan speed.
  const flare = state.flare;
  if (flare.active) {
    flare.activeLeft -= dt;
    if (flare.activeLeft <= 0) {
      flare.active = false;
      flare.quietLeft = floatIn(state.rng, FLARE.quietMin, FLARE.quietMax);
      state.events.flareEnd = true;
    }
  } else {
    flare.quietLeft -= dt;
    if (flare.quietLeft <= 0) {
      flare.active = true;
      flare.activeLeft = FLARE.duration;
      state.events.flareStart = true;
      appendLog(state, 'Solar flare — scans run at half speed.', 'warn');
    }
  }

  // Steering and thrust.
  const ship = state.ship;
  ship.heading += (controls.turn || 0) * SHIP.turn * dt;
  ship.thrusting = !!controls.thrust;
  if (controls.thrust && state.fuel > 0) {
    ship.vx += Math.cos(ship.heading) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.heading) * SHIP.accel * dt;
    state.fuel = Math.max(0, state.fuel - SHIP.thrustBurn * dt);
  }
  if (controls.brake) {
    const damp = Math.max(0, 1 - 3.5 * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 0) { ship.x = 0; ship.vx = Math.max(0, ship.vx); }
  if (ship.x > WORLD.width) { ship.x = WORLD.width; ship.vx = Math.min(0, ship.vx); }
  if (ship.y < 0) { ship.y = 0; ship.vy = Math.max(0, ship.vy); }
  if (ship.y > WORLD.height) { ship.y = WORLD.height; ship.vy = Math.min(0, ship.vy); }

  state.trail.push({ x: ship.x, y: ship.y });
  while (state.trail.length > 26) state.trail.shift();

  if (state.invuln > 0) state.invuln -= dt;

  // Bounce off worlds and belt rocks; a fast hit costs hull.
  const bodies = [];
  for (const p of state.system.planets) bodies.push({ x: p.x, y: p.y, r: p.radius, name: p.name });
  for (const rock of state.system.asteroids) bodies.push({ x: rock.x, y: rock.y, r: rock.radius, name: null });
  for (const body of bodies) {
    const d = dist(ship.x, ship.y, body.x, body.y);
    const minD = body.r + SHIP.radius;
    if (d < minD && d > 0.001) {
      const nx = (ship.x - body.x) / d;
      const ny = (ship.y - body.y) / d;
      ship.x = body.x + nx * (minD + 0.5);
      ship.y = body.y + ny * (minD + 0.5);
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        const impact = Math.hypot(ship.vx, ship.vy);
        ship.vx -= 1.55 * vn * nx;
        ship.vy -= 1.55 * vn * ny;
        if (impact > ROCK.hitSpeed && state.invuln <= 0) {
          state.hull = Math.max(0, state.hull - ROCK.damage);
          state.invuln = ROCK.invulnSeconds;
          state.events.hit = true;
          appendLog(state, body.name
            ? `Hull scrape on ${body.name} — ${ROCK.damage} damage.`
            : `Hull scrape on a belt rock — ${ROCK.damage} damage.`, 'bad');
        }
      }
    }
  }

  moveComet(state.system, dt);
  moveBelt(state.system, dt);

  // Docking: slow and close to the station or a depot refuels.
  const docks = [state.system.station, ...state.system.depots];
  let dock = null;
  for (const candidate of docks) {
    if (dist(ship.x, ship.y, candidate.x, candidate.y) < FUEL.dockRange
      && Math.hypot(ship.vx, ship.vy) < FUEL.dockSpeed) {
      dock = candidate;
      break;
    }
  }
  if (dock) {
    if (!state.docked) state.events.docked = dock;
    state.docked = dock;
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.dockRate * dt);
  } else {
    state.docked = null;
  }

  // Low-fuel warning, once per dip.
  if (state.fuel < FUEL.lowAt && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    state.events.lowFuel = true;
    appendLog(state, 'Fuel low — dock at Harborlight or a depot.', 'warn');
  }
  if (state.fuel >= FUEL.lowAt + 5) state.lowFuelWarned = false;

  // Scanning: nearest unscanned world in range, else a revealed signal.
  const target = findScanTarget(state);
  if (controls.scan && target && state.fuel > 0) {
    if (!state.scan.target || state.scan.target.ref !== target.ref) {
      state.scan = { target, progress: 0 };
    }
    const seconds = target.kind === 'planet' ? SCAN.planetSeconds : SCAN.anomalySeconds;
    const rate = flare.active ? 0.5 : 1;
    state.scan.progress += (dt / seconds) * rate;
    // The scan burn comes from the ship's tuning, not the scan's.
    state.fuel = Math.max(0, state.fuel - SHIP.scanBurn * dt);
    if (state.scan.progress >= 1) completeScan(state, target);
  } else if (state.scan.target) {
    state.scan.progress = Math.max(0, state.scan.progress - SCAN.decayPerSecond * dt);
    if (state.scan.progress === 0) state.scan.target = null;
  }

  // The mission clock.
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    return endGame(state, 'time', 'Mission window closed — the Kestrel never made it home in time.');
  }
  if (state.fuel <= 0) {
    state.fuel = 0;
    return endGame(state, 'fuel', 'Out of fuel — the Kestrel drifts dark between the worlds.');
  }
  if (state.hull <= 0) {
    state.hull = 0;
    return endGame(state, 'hull', 'Hull breach — the Kestrel is lost.');
  }
  return state.events;
}

function findScanTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const planet of state.system.planets) {
    if (planet.surveyed) continue;
    const surface = dist(ship.x, ship.y, planet.x, planet.y) - planet.radius;
    if (surface <= SCAN.range && surface < bestD) {
      bestD = surface;
      best = { kind: 'planet', ref: planet };
    }
  }
  if (best) return best;
  for (const anomaly of state.system.anomalies) {
    if (!anomaly.revealed || anomaly.charted) continue;
    const d = dist(ship.x, ship.y, anomaly.x, anomaly.y);
    if (d <= SCAN.anomalyRange && d < bestD) {
      bestD = d;
      best = { kind: 'anomaly', ref: anomaly };
    }
  }
  return best;
}

function completeScan(state, target) {
  state.scan = { target: null, progress: 0 };
  if (target.kind === 'planet') {
    const planet = target.ref;
    planet.surveyed = true;
    state.surveyedCount += 1;
    state.credits += SCORE.planet;
    state.events.scanned = planet;
    appendLog(state, `Surveyed ${planet.name} — ${planet.kind}, ${planet.resource}. +${SCORE.planet} cr`, 'good');
    if (planet.bonus.type === 'fuel') {
      state.fuel = Math.min(FUEL.max, state.fuel + planet.bonus.amount);
      appendLog(state, `+${planet.bonus.amount} fuel ${planet.bonus.verb} from ${planet.bonus.flavour}.`, 'good');
    } else if (planet.bonus.type === 'time') {
      state.clock += planet.bonus.amount;
      appendLog(state, `+${planet.bonus.amount}s — ${planet.bonus.flavour}.`, 'good');
    } else if (planet.bonus.type === 'beacon') {
      state.beaconFound = true;
      state.credits += SCORE.beacon;
      state.events.beacon = true;
      appendLog(state, `BEACON LOCATED — buried under Hollow's dark ice. +${SCORE.beacon} cr`, 'beacon');
    }
    const signal = state.system.anomalies.find((a) => a.parent === planet.name && !a.revealed);
    if (signal) {
      signal.revealed = true;
      appendLog(state, `Something is answering the scan near ${planet.name} — ${signal.name} detected.`, 'warn');
    }
  } else {
    const anomaly = target.ref;
    anomaly.charted = true;
    state.anomalyCount += 1;
    state.credits += SCORE.anomaly;
    state.events.anomalyDone = anomaly;
    appendLog(state, `Charted ${anomaly.name} — ${anomaly.note}. +${SCORE.anomaly} cr`, 'good');
  }

  if (state.surveyedCount >= 7 && state.beaconFound && state.status === 'playing') {
    state.winBonus = Math.floor(state.clock) * SCORE.timeBonusPerSecond;
    state.credits += state.winBonus;
    state.status = 'won';
    state.events.win = true;
    appendLog(state, `Survey complete — time bonus +${state.winBonus} cr.`, 'good');
  }
}

function endGame(state, reason, line) {
  state.status = 'lost';
  state.loseReason = reason;
  state.events.lose = reason;
  appendLog(state, line, 'bad');
  return state.events;
}
