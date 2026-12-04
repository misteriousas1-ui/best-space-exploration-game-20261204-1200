// Starfall Survey — the autopilot that plays the game, the headless
// probes that check winnability and losability in plain Node, and
// the scene stager the four screenshots are taken from. Nothing here
// touches the DOM or a canvas.

import { FUEL, SCAN, SEED, STEP } from './config.js';
import { appendLog, buildSystem, driftAmbient, freshState, stepWorld } from './world.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function nearestDock(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const dock of [state.system.station, ...state.system.depots]) {
    const d = Math.hypot(dock.x - ship.x, dock.y - ship.y);
    if (d < bestD) {
      bestD = d;
      best = dock;
    }
  }
  return best;
}

// The autopilot: refuel below 34 fuel, else chase the nearest
// revealed signal, else the nearest unsurveyed world. It slows as it
// nears a surface, brakes inside scan range and holds the scan.
export function autopilotControls(state) {
  const ship = state.ship;
  let dest = null;

  if (state.fuel < 34) {
    const dock = nearestDock(state);
    dest = { x: dock.x, y: dock.y, kind: 'dock', range: 40, surface: 0 };
  } else {
    let signal = null;
    let signalD = Infinity;
    for (const a of state.system.anomalies) {
      if (!a.revealed || a.charted) continue;
      const d = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (d < signalD) {
        signalD = d;
        signal = a;
      }
    }
    if (signal) {
      dest = { x: signal.x, y: signal.y, kind: 'anomaly', ref: signal, range: SCAN.anomalyRange, surface: 0 };
    } else {
      let world = null;
      let worldD = Infinity;
      for (const p of state.system.planets) {
        if (p.surveyed) continue;
        const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
        if (d < worldD) {
          worldD = d;
          world = p;
        }
      }
      if (world) {
        dest = { x: world.x, y: world.y, kind: 'planet', ref: world, range: SCAN.range, surface: world.radius };
      }
    }
  }

  if (!dest) return { thrust: false, turn: 0, brake: true, scan: false };

  const dx = dest.x - ship.x;
  const dy = dest.y - ship.y;
  const d = Math.hypot(dx, dy);
  const surfaceDist = dest.kind === 'planet' ? d - dest.surface : d;

  // Inside scan range: brake to a stop and hold the scan.
  if (dest.kind !== 'dock' && surfaceDist <= dest.range) {
    return { thrust: false, turn: 0, brake: true, scan: true };
  }

  const desired = Math.atan2(dy, dx);
  const diff = wrapAngle(desired - ship.heading);
  const turn = Math.max(-1, Math.min(1, diff * 3));
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = dest.kind === 'dock'
    ? Math.max(45, Math.min(300, d * 0.9))
    : Math.max(55, Math.min(300, surfaceDist * 0.9));
  if (speed > cap) return { thrust: false, turn, brake: true, scan: false };
  return { thrust: Math.abs(diff) < 0.6, turn, brake: false, scan: false };
}

export function runSteps(state, controlsFn, count) {
  for (let i = 0; i < count; i += 1) {
    if (state.status !== 'playing') break;
    stepWorld(state, controlsFn(state), STEP);
  }
  return state;
}

function placeBeside(state, planet) {
  // Sunward of the planet, so the camera has room and the ship is
  // never pushed against a world edge or under the top bar.
  const { sun } = state.system;
  const toward = Math.atan2(sun.y - planet.y, sun.x - planet.x);
  state.ship.x = planet.x + Math.cos(toward) * (planet.radius + 100);
  state.ship.y = planet.y + Math.sin(toward) * (planet.radius + 100);
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.heading = Math.atan2(planet.y - state.ship.y, planet.x - state.ship.x);
  state.trail = [];
}

// ------------------------------------------------------------------ shots

export function stageShot(name) {
  if (name === 'title') {
    const state = freshState(buildSystem(SEED));
    for (let i = 0; i < 4 * 60; i += 1) driftAmbient(state, STEP);
    return state;
  }

  const state = freshState(buildSystem(SEED));
  state.status = 'playing';

  if (name === 'survey') {
    runSteps(state, autopilotControls, 30 * 60);
    return state;
  }

  if (name === 'discovery') {
    runSteps(state, autopilotControls, 30 * 60);
    const gossamer = state.system.planets.find((p) => p.name === 'Gossamer');
    placeBeside(state, gossamer);
    state.scan = { target: { kind: 'planet', ref: gossamer }, progress: 0.72 };
    return state;
  }

  if (name === 'beacon') {
    runSteps(state, autopilotControls, 15 * 60 * 60);
    const hollow = state.system.planets.find((p) => p.name === 'Hollow');
    if (state.status === 'won') {
      // The win already happened: clear the stale scan ring and put
      // the ship beside Hollow with the beacon lines in the log.
      state.scan = { target: null, progress: 0 };
      placeBeside(state, hollow);
      return state;
    }
    // Fallback if the pilot somehow did not finish: mark the rest
    // surveyed with log lines and stage a scan beside Hollow.
    for (const planet of state.system.planets) {
      if (!planet.surveyed) {
        planet.surveyed = true;
        state.surveyedCount += 1;
        appendLog(state, `Surveyed ${planet.name} — ${planet.kind}, ${planet.resource}.`, 'good');
      }
    }
    placeBeside(state, hollow);
    state.scan = { target: { kind: 'planet', ref: hollow }, progress: 0.86 };
    return state;
  }

  throw new Error(`unknown shot: ${name}`);
}

// ----------------------------------------------------------------- probes

export function runProbe(name) {
  const state = freshState(buildSystem(SEED));
  state.status = 'playing';
  const maxSteps = 15 * 60 * 60;

  if (name === 'win') {
    let steps = 0;
    while (state.status === 'playing' && steps < maxSteps) {
      stepWorld(state, autopilotControls(state), STEP);
      steps += 1;
    }
    return {
      name,
      pass: state.status === 'won',
      seconds: +state.elapsed.toFixed(1),
      credits: state.credits,
      fuel: +state.fuel.toFixed(1),
      hull: +state.hull.toFixed(1),
      planets: state.surveyedCount,
      anomalies: state.anomalyCount,
      beacon: state.beaconFound,
      steps,
    };
  }

  if (name === 'lose-fuel') {
    let steps = 0;
    while (state.status === 'playing' && steps < maxSteps) {
      stepWorld(state, { thrust: true, turn: 0, brake: false, scan: false }, STEP);
      steps += 1;
    }
    return {
      name,
      pass: state.status === 'lost' && state.loseReason === 'fuel',
      reason: state.loseReason,
      seconds: +state.elapsed.toFixed(1),
      fuel: +state.fuel.toFixed(1),
      steps,
    };
  }

  if (name === 'lose-time') {
    let steps = 0;
    while (state.status === 'playing' && steps < maxSteps) {
      stepWorld(state, { thrust: false, turn: 0, brake: true, scan: false }, STEP);
      steps += 1;
    }
    return {
      name,
      pass: state.status === 'lost' && state.loseReason === 'time',
      reason: state.loseReason,
      seconds: +state.elapsed.toFixed(1),
      clock: +state.clock.toFixed(1),
      steps,
    };
  }

  throw new Error(`unknown probe: ${name}`);
}

export function runAllProbes() {
  return ['win', 'lose-fuel', 'lose-time'].map(runProbe);
}
