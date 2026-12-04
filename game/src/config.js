// Starfall Survey — every tuning number and colour in one place.
// The simulation reads only from here, so balancing the game means
// editing this file and nothing else.

export const VIEW = { width: 1280, height: 800 };
export const WORLD = { width: 3600, height: 2600 };
export const STEP = 1 / 60;
export const SEED = 20261204;
export const MISSION_SECONDS = 480;

// Ship handling. The scan burn lives here, with the ship, because the
// ship pays for scanning out of the same tank it burns for thrust.
export const SHIP = {
  radius: 13,
  accel: 170,
  turn: 3.6,
  drag: 0.25,
  maxSpeed: 300,
  thrustBurn: 3.4,
  scanBurn: 0.4,
  hull: 100,
};

export const FUEL = {
  start: 100,
  max: 100,
  dockRate: 30,
  lowAt: 30,
  dockSpeed: 55,
  dockRange: 85,
};

export const SCAN = {
  range: 150,
  anomalyRange: 190,
  planetSeconds: 3,
  anomalySeconds: 1.8,
  decayPerSecond: 0.12,
};

export const SCORE = {
  planet: 100,
  anomaly: 150,
  beacon: 500,
  timeBonusPerSecond: 2,
};

export const ROCK = {
  count: 16,
  damage: 14,
  invulnSeconds: 1.2,
  hitSpeed: 115,
};

export const FLARE = {
  quietMin: 80,
  quietMax: 130,
  duration: 14,
};

export const FONTS = {
  hud: "'Segoe UI', system-ui, sans-serif",
  display: "Georgia, 'Times New Roman', serif",
  mono: "'Cascadia Code', Consolas, monospace",
};

export const PALETTE = {
  space: '#05070f',
  panel: 'rgba(8, 12, 24, 0.82)',
  gold: '#e8b64c',
  goldBright: '#ffd97a',
  cyan: '#59d8e8',
  green: '#7ddc8a',
  amber: '#ffb347',
  red: '#ff5a5a',
  pink: '#ff5fa2',
  text: '#e8ecf4',
  muted: '#9aa7bd',
  sunCore: '#ffe9a8',
  sunGlow: '#ff9a3c',
};

// The seven worlds, inner orbit to outer. orbitRadius is the distance
// from Aurelia; bonus is what a finished survey pays on top of credits.
export const PLANETS = [
  {
    name: 'Tethys Minor', kind: 'cracked rock', resource: 'iron veins',
    orbitRadius: 330, radius: 30,
    colours: { base: '#8a6f5c', dark: '#5d483a', light: '#c98a4b', rim: '#d8b28a' },
    bonus: { type: 'fuel', amount: 12, verb: 'siphoned', flavour: 'iron veins' },
  },
  {
    name: 'Brine', kind: 'ocean world', resource: 'deep brine',
    orbitRadius: 535, radius: 38,
    colours: { base: '#1d5f8a', dark: '#0e3a56', light: '#3fa7c9', rim: '#7fd4ef' },
    bonus: { type: 'fuel', amount: 12, verb: 'refined', flavour: 'deep brine' },
  },
  {
    name: 'Emberfall', kind: 'volcanic world', resource: 'magma vents',
    orbitRadius: 740, radius: 34,
    colours: { base: '#2e2226', dark: '#170f12', light: '#ff5a1f', rim: '#ffb347' },
    bonus: { type: 'time', amount: 30, verb: 'charged', flavour: 'vent heat recharges the clock battery' },
  },
  {
    name: 'Gossamer', kind: 'ringed gas giant', resource: 'helium-3',
    orbitRadius: 945, radius: 58,
    colours: { base: '#d9c08a', dark: '#8a6f45', light: '#f2e3b8', rim: '#efe0ae' },
    bonus: { type: 'fuel', amount: 16, verb: 'scooped', flavour: 'helium-3' },
  },
  {
    name: 'Pale', kind: 'ice world', resource: 'glacier cores',
    orbitRadius: 1150, radius: 36,
    colours: { base: '#cfe8f2', dark: '#6fa8c9', light: '#ffffff', rim: '#bfe6f7' },
    bonus: { type: 'time', amount: 30, verb: 'steadied', flavour: 'glacier cores steady the nav clock' },
  },
  {
    name: 'Thicket', kind: 'jungle world', resource: 'spore forests',
    orbitRadius: 1355, radius: 42,
    colours: { base: '#2f7a3d', dark: '#17451f', light: '#57b25e', rim: '#a8e063' },
    bonus: { type: 'fuel', amount: 10, verb: 'brewed', flavour: 'spore forests' },
  },
  {
    name: 'Hollow', kind: 'dark world', resource: 'unknown',
    orbitRadius: 1560, radius: 40,
    colours: { base: '#23232e', dark: '#101018', light: '#4a4a63', rim: '#8a8ab0' },
    bonus: { type: 'beacon', amount: 0, verb: '', flavour: '' },
  },
];

// The three signals, each tucked near the world whose survey reveals it.
export const ANOMALIES = [
  {
    name: 'Derelict Relay', parent: 'Tethys Minor',
    note: 'an old relay, still repeating a beacon bearing',
  },
  {
    name: 'Ion Storm Remnant', parent: 'Emberfall',
    note: 'a fading storm holding a signal fragment',
  },
  {
    name: 'Frozen Comet Core', parent: 'Pale',
    note: 'a comet core with old survey markings',
  },
];

export const STATION = { name: 'Harborlight Station', dx: 210, dy: -150 };
export const DEPOTS = [
  { name: 'Depot K-2', x: 420, y: 2180 },
  { name: 'Depot K-7', x: 3180, y: 2120 },
];
export const BELT = { inner: 1080, outer: 1260 };
export const STAR_COUNT = 420;
export const NEBULA_COUNT = 6;
