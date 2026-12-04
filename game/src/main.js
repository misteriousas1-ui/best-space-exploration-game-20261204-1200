// Starfall Survey — boot, the frame loop and the screens. The query
// string picks the mode: ?probe=name runs a self-check and reports it
// as text, ?shot=name stages one screenshot scene, draws one frame
// and stops; otherwise the title screen opens and the game runs.

import { SEED, STEP } from './config.js';
import { buildSystem, driftAmbient, freshState, stepWorld } from './world.js';
import { cameraFor, drawFrame } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { runProbe, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = createHud();
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(window.location.search);

// Any script error is written into the status line, so a headless
// check can see it instead of a blank page.
window.addEventListener('error', (event) => {
  document.getElementById('status').textContent = `Error: ${event.message}`;
});
window.addEventListener('unhandledrejection', (event) => {
  document.getElementById('status').textContent = `Error: ${event.reason}`;
});

// ------------------------------------------------------------ probe mode
const probeName = params.get('probe');
if (probeName) {
  const result = runProbe(probeName);
  const line = `PROBE ${JSON.stringify(result)}`;
  document.getElementById('status').textContent = line;
  const pre = document.createElement('pre');
  pre.id = 'probe-result';
  pre.textContent = line;
  document.body.appendChild(pre);
} else {
  const shotName = params.get('shot');
  if (shotName) {
    // ------------------------------------------------------ shot mode
    const state = stageShot(shotName);
    hud.update(state);
    hud.showPanel(shotName === 'title' ? 'title' : null);
    drawFrame(ctx, state);
    document.getElementById('status').textContent = `SHOT ${shotName} staged.`;
  } else {
    startGame();
  }
}

function startGame() {
  let system = buildSystem(SEED);
  let state = freshState(system);
  let controls = { thrust: false, turn: 0, brake: false, scan: false };
  let last = performance.now();
  let acc = 0;
  let lastTick = 0;

  function beginPlay() {
    system = buildSystem(SEED);
    state = freshState(system);
    state.status = 'playing';
    hud.showPanel(null);
    hud.toast('Survey the seven worlds — find the lost beacon.', 4);
    audio.unlock();
  }

  function backToTitle() {
    system = buildSystem(SEED);
    state = freshState(system);
    hud.showPanel('title');
  }

  function handleEvents(events) {
    if (events.scanned) {
      audio.surveyed();
      hud.toast(`Surveyed ${events.scanned.name} — ${events.scanned.kind}.`, 3);
    }
    if (events.anomalyDone) {
      audio.anomaly();
      hud.toast(`Charted ${events.anomalyDone.name}.`, 3);
    }
    if (events.beacon) {
      audio.beacon();
      hud.toast('BEACON LOCATED under Hollow’s dark ice.', 5);
    }
    if (events.docked) audio.dock();
    if (events.hit) audio.hit();
    if (events.lowFuel) audio.alarm();
    if (events.flareStart) hud.toast('Solar flare — scans at half speed.', 3);
    if (events.win) {
      audio.win();
      audio.setThrust(false);
      hud.showEnd(state);
    }
    if (events.lose) {
      audio.lose();
      audio.setThrust(false);
      hud.showEnd(state);
    }
  }

  // Click-to-navigate steering: turn toward the target, thrust when
  // lined up, brake when close; the target clears on arrival.
  function navControls() {
    const ship = state.ship;
    const dx = state.nav.x - ship.x;
    const dy = state.nav.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 24) {
      state.nav = null;
      return { thrust: false, turn: 0, brake: true, scan: false };
    }
    const desired = Math.atan2(dy, dx);
    let diff = desired - ship.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.max(-1, Math.min(1, diff * 3));
    const speed = Math.hypot(ship.vx, ship.vy);
    const cap = Math.max(60, Math.min(300, d * 0.8));
    if (speed > cap) return { thrust: false, turn, brake: true, scan: false };
    return { thrust: Math.abs(diff) < 0.5, turn, brake: false, scan: false };
  }

  document.getElementById('launch-btn').addEventListener('click', () => {
    audio.unlock();
    beginPlay();
  });
  document.getElementById('resume-btn').addEventListener('click', () => {
    state.status = 'playing';
    hud.showPanel(null);
  });
  document.getElementById('restart-btn').addEventListener('click', () => beginPlay());
  document.getElementById('end-replay').addEventListener('click', () => beginPlay());
  document.getElementById('end-menu').addEventListener('click', () => backToTitle());

  hud.showPanel('title');
  hud.update(state);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;

    for (const action of input.takeActions()) {
      audio.unlock();
      if (action === 'start') {
        if (state.status === 'title' || state.status === 'won' || state.status === 'lost') beginPlay();
      } else if (action === 'pause') {
        if (state.status === 'playing') {
          state.status = 'paused';
          hud.showPanel('pause');
        } else if (state.status === 'paused') {
          state.status = 'playing';
          hud.showPanel(null);
        }
      } else if (action === 'restart') {
        if (state.status !== 'title') beginPlay();
      } else if (action === 'mute') {
        audio.toggleMute();
      }
    }
    if (input.takeAnyKey()) state.nav = null;

    const click = input.takeClick();
    if (click && state.status === 'playing') {
      const cam = cameraFor(state);
      state.nav = { x: cam.x + click.x, y: cam.y + click.y };
      audio.unlock();
    }

    if (state.status === 'playing') {
      const held = input.controls();
      const manual = held.thrust || held.brake || held.turn !== 0 || held.scan;
      controls = manual || !state.nav ? held : navControls();
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 8) {
        stepWorld(state, controls, STEP);
        handleEvents(state.events);
        acc -= STEP;
        steps += 1;
      }
      if (steps === 8) acc = 0;
      if (state.scan.target && state.time - lastTick > 0.25) {
        lastTick = state.time;
        audio.tick();
      }
    } else if (state.status === 'title') {
      driftAmbient(state, dt);
    }

    audio.setThrust(state.status === 'playing' && controls.thrust);
    hud.update(state);
    drawFrame(ctx, state);
  }
  requestAnimationFrame(frame);
}
