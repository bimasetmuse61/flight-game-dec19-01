// Deterministic randomness. The Caldera Chain, every sortie's weather and every
// village name come from seeded streams, so the same seed always builds the same
// island chain — screenshots, replays and the flight recorder all agree.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  return {
    next,
    range(lo, hi) {
      return lo + next() * (hi - lo);
    },
    int(lo, hi) {
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(p) {
      return next() < p;
    },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const t = out[i];
        out[i] = out[j];
        out[j] = t;
      }
      return out;
    },
  };
}

// A tiny value-noise field on a hashed lattice. Terrain detail, ash density and
// cloud shapes all sample this; it is smooth, cheap and identical every run.
export function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

export function valueNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  const u = smooth(xf);
  const v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, seed, octaves) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// Ridged noise for basalt spines: folds the field so crests stay sharp.
export function ridged(x, y, seed, octaves) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(x * freq, y * freq, seed + i * 57);
    sum += amp * (1 - Math.abs(2 * n - 1));
    norm += amp;
    amp *= 0.52;
    freq *= 2.11;
  }
  return sum / norm;
}

// Named streams so adding one system never reshuffles another system's world.
export const STREAMS = {
  terrain: 1201,
  villages: 2407,
  weather: 3613,
  names: 4817,
  feats: 6029,
  audio: 7229,
};

const NAME_HEADS = ['Kala', 'Tembu', 'Sari', 'Roko', 'Wena', 'Palu', 'Nira', 'Talo', 'Mire', 'Juno', 'Aska', 'Vey', 'Ondo', 'Sela', 'Bram', 'Kito'];
const NAME_TAILS = ['dera', 'mba', 'sari', 'toro', 'wena', 'palu', 'nira', 'talo', 'mire', 'juno', 'ska', 'vey', 'ndo', 'sela', 'ram', 'kito'];

export function islandName(rng) {
  return rng.pick(NAME_HEADS) + rng.pick(NAME_TAILS);
}

export function pilotCallsign(rng) {
  const birds = ['Kestrel', 'Petrel', 'Tern', 'Frigate', 'Osprey', 'Albatross', 'Cormorant', 'Swift'];
  return rng.pick(birds) + '-' + rng.int(2, 9);
}
