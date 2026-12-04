// Starfall Survey — a small seeded random generator (mulberry32) and
// the helpers the world builder uses, so one seed always builds the
// same Vireo Reach.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Whole number in [min, max], both ends included.
export function intIn(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Float in [min, max).
export function floatIn(rng, min, max) {
  return min + rng() * (max - min);
}

// One item from a list, uniformly.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A shuffled copy; the input list is left alone.
export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
