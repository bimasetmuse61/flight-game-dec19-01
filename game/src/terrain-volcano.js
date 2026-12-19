// The Caldera Chain: seven volcanoes strung across a teal lagoon, 8 airfields
// (crater-rim strips and lagoon pontoons), 8 ash villages, 28 named thermal
// columns, 108 plume gates and glowing lava rivers. Height and colour are
// pure functions of position — the renderer, the flight model and the minimap
// all read the same ground, so what you see is exactly what you can hit.

import { PALETTE, SEA_LEVEL, clamp, lerp } from './config.js';
import { fbm, ridged, valueNoise, STREAMS } from './random-seeded.js';

// Each volcano: centre, base radius, summit height, crater depth, activity 0..1.
// Activity drives ash plume height, thermal strength and lava-seam brightness.
export const VOLCANOES = [
  { name: 'Mount Sari', x: -8200, y: 7600, radius: 3400, height: 1180, crater: 210, activity: 0.35 },
  { name: 'Mount Tembu', x: -5200, y: 4300, radius: 2900, height: 940, crater: 170, activity: 0.55 },
  { name: 'Mount Kaldera', x: -1900, y: 1500, radius: 3800, height: 1420, crater: 260, activity: 0.85 },
  { name: 'Mount Roko', x: 1400, y: -900, radius: 2700, height: 860, crater: 150, activity: 0.45 },
  { name: 'Mount Wena', x: 4300, y: -3300, radius: 3300, height: 1210, crater: 220, activity: 0.7 },
  { name: 'Mount Palu', x: 7100, y: -5900, radius: 2600, height: 790, crater: 130, activity: 0.3 },
  { name: 'Mount Nira', x: 9400, y: -8600, radius: 3000, height: 1010, crater: 180, activity: 0.6 },
];

// Airfields. Rim strips are short, high and crosswind-prone; pontoon moorings
// are long, flat and forgiving but sit in boat traffic and swell. `heading` is
// the strip direction in radians (0 = north). Every sortie starts and ends at one.
export const FIELDS = [
  { id: 'sari-rim', name: 'Sari Rim Strip', kind: 'rim', x: -7450, y: 6900, heading: 0.7, length: 620, width: 46 },
  { id: 'tembu-lagoon', name: 'Tembu Lagoon Pontoons', kind: 'pontoon', x: -3600, y: 5600, heading: 2.2, length: 900, width: 60 },
  { id: 'kaldera-rim', name: 'Kaldera Rim Strip', kind: 'rim', x: -1050, y: 2350, heading: 1.15, length: 560, width: 42 },
  { id: 'kaldera-lagoon', name: 'Kaldera Lagoon Pontoons', kind: 'pontoon', x: 900, y: 2900, heading: 0.35, length: 980, width: 64 },
  { id: 'roko-rim', name: 'Roko Rim Strip', kind: 'rim', x: 2050, y: -250, heading: 2.6, length: 540, width: 40 },
  { id: 'wena-lagoon', name: 'Wena Lagoon Pontoons', kind: 'pontoon', x: 6100, y: -1900, heading: 1.7, length: 940, width: 62 },
  { id: 'palu-rim', name: 'Palu Rim Strip', kind: 'rim', x: 7750, y: -5250, heading: 0.95, length: 580, width: 44 },
  { id: 'nira-lagoon', name: 'Nira Lagoon Pontoons', kind: 'pontoon', x: 7900, y: -7600, heading: 2.9, length: 900, width: 60 },
];

export function fieldById(id) {
  return FIELDS.find((f) => f.id === id) || FIELDS[0];
}

// Crater villages: supply-pod targets and winch sites. `need` is flavour the
// briefing quotes; `people` is who is waiting when the eruption front arrives.
export const VILLAGES = [
  { id: 'v-sari', name: 'Sari Ash Village', x: -8000, y: 7150, people: 84, need: 'water filters' },
  { id: 'v-tembu', name: 'Tembu Crater Village', x: -5000, y: 4050, people: 61, need: 'rice and lamp oil' },
  { id: 'v-kaldera', name: 'Kaldera Bowl Village', x: -2050, y: 1250, people: 132, need: 'medicine crates' },
  { id: 'v-roko', name: 'Roko Slope Village', x: 1250, y: -1150, people: 47, need: 'tarpaulins' },
  { id: 'v-wena', name: 'Wena Crater Village', x: 4150, y: -3550, people: 98, need: 'baby formula' },
  { id: 'v-palu', name: 'Palu Ash Village', x: 6950, y: -6150, people: 53, need: 'radio batteries' },
  { id: 'v-nira', name: 'Nira Bowl Village', x: 9250, y: -8850, people: 76, need: 'blankets' },
  { id: 'v-lagoon', name: 'Lagoon Stilt Village', x: 2600, y: 1200, people: 39, need: 'fishing nets' },
];

export function villageById(id) {
  return VILLAGES.find((v) => v.id === id) || VILLAGES[0];
}

// 28 thermal columns — four named columns per volcano (crater heart, sun-baked
// east flank, lava-field south, lagoon-edge west). These are the actual lift
// sources thermalLift() sums, the columns the scanner paints, and the habits
// Caldera Memory learns: ride the same column twice and its mountain notices.
const THERMAL_FLANKS = [
  { suffix: 'Crater Heart', angle: 0.4, dist: 0.12, strength: 1.0 },
  { suffix: 'East Flank', angle: 1.65, dist: 0.52, strength: 0.72 },
  { suffix: 'Lava Field', angle: 3.3, dist: 0.62, strength: 0.85 },
  { suffix: 'Lagoon Edge', angle: 5.0, dist: 0.78, strength: 0.55 },
];
export const THERMAL_COLUMNS = VOLCANOES.flatMap((v) =>
  THERMAL_FLANKS.map((flank, i) => ({
    id: v.name.replace('Mount ', '').toLowerCase() + '-thermal-' + (i + 1),
    name: v.name.replace('Mount ', '') + ' ' + flank.suffix + ' Thermal',
    volcano: v.name,
    x: Math.round(v.x + Math.sin(flank.angle + v.x * 0.0001) * v.radius * flank.dist),
    y: Math.round(v.y + Math.cos(flank.angle + v.x * 0.0001) * v.radius * flank.dist),
    radius: 460 + v.activity * 340,
    strength: (3.4 + v.activity * 6.2) * flank.strength,
    ceiling: v.height + 1450 + v.activity * 850,
  })),
);

// 108 plume gates: twelve around each volcano's plume (84) plus twenty-four
// lagoon gates strung between the islands. Threading one pays marks and is a
// route habit Caldera Memory records per mountain — the same sector twice
// thickens that volcano's ash; a fresh sector pays fresh-sky marks.
export const PLUME_GATES = (() => {
  const gates = [];
  for (const v of VOLCANOES) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + v.x * 0.00007;
      const r = v.radius * (0.42 + (i % 3) * 0.17);
      gates.push({
        id: 'gate-' + gates.length,
        volcano: v.name,
        sector: i % 8,
        x: Math.round(v.x + Math.sin(a) * r),
        y: Math.round(v.y + Math.cos(a) * r),
        alt: Math.round(v.height + 320 + (i % 4) * 260),
        radius: 115,
        label: v.name.replace('Mount ', '') + ' plume gate ' + (i + 1),
      });
    }
  }
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const x = Math.round(-6800 + t * 15200 + Math.sin(i * 1.7) * 900);
    const y = Math.round(6200 - t * 13800 + Math.cos(i * 2.3) * 800);
    const nearest = VOLCANOES.reduce((best, v) =>
      Math.hypot(x - v.x, y - v.y) < Math.hypot(x - best.x, y - best.y) ? v : best, VOLCANOES[0]);
    gates.push({
      id: 'gate-' + gates.length,
      volcano: nearest.name,
      sector: i % 8,
      x, y,
      alt: 620 + (i % 5) * 190,
      radius: 125,
      label: 'Lagoon plume gate ' + (i + 1),
    });
  }
  return gates;
})();

// Lava rivers: two glowing flow lines per active volcano, crater to shore,
// following deterministic gully paths. The renderer strokes them with a hot
// core over a cooling crust; photo sorties are briefed over these seams.
export const LAVA_RIVERS = VOLCANOES.filter((v) => v.activity >= 0.35).flatMap((v) =>
  [0.9, 3.6].map((baseAngle, river) => {
    const points = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const a = baseAngle + v.x * 0.0001 + Math.sin(t * 5.2 + river * 2.1) * 0.22;
      const r = v.radius * (0.1 + t * 0.82);
      points.push({ x: Math.round(v.x + Math.sin(a) * r), y: Math.round(v.y + Math.cos(a) * r), t });
    }
    return { volcano: v.name, activity: v.activity, points };
  }),
);

// Height of the ground at a world position. Volcano cones with crater bowls,
// ridged basalt spines between them, and a lagoon floor that shallows near shore.
export function terrainHeight(x, y) {
  let h = -26; // lagoon floor
  for (const v of VOLCANOES) {
    const dx = x - v.x;
    const dy = y - v.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > v.radius * 1.45) continue;
    const t = clamp(1 - d / v.radius, 0, 1);
    // Cone profile: steep near the rim, apron of ash at the foot.
    let cone = v.height * Math.pow(t, 1.35);
    // Crater bowl carved into the summit.
    const craterR = v.radius * 0.16;
    if (d < craterR) {
      const ct = d / craterR;
      cone -= v.crater * (1 - ct * ct);
    }
    // Gully erosion running down the flanks.
    const angle = Math.atan2(dy, dx);
    const gully = ridged(Math.cos(angle) * 3.1 + v.x * 0.0001, Math.sin(angle) * 3.1 + t * 4.2, STREAMS.terrain, 3);
    cone *= 0.86 + 0.28 * gully;
    // Ash apron spreading into the lagoon.
    const apron = 34 * clamp(1 - d / (v.radius * 1.45), 0, 1);
    h = Math.max(h, cone - 18 + apron * t);
  }
  // Basalt spines linking the islands, mostly awash, breaking the surface as reefs.
  const spine = ridged(x * 0.00016 + 7.3, y * 0.00016 - 2.1, STREAMS.terrain + 5, 3);
  const chainDist = Math.abs((x + y) * 0.42 + 900);
  const spineLift = Math.max(0, spine - 0.62) * 260 * clamp(1 - chainDist / 5200, 0, 1);
  h = Math.max(h, -24 + spineLift);
  // Detail so low passes feel textured, scaled down near the waterline.
  const detail = (fbm(x * 0.0016, y * 0.0016, STREAMS.terrain + 9, 3) - 0.5) * 46;
  if (h > 4) h += detail * clamp(h / 220, 0.15, 1);
  return h;
}

// Slope estimate for colouring and for hard-landing checks on open ground.
export function terrainSlope(x, y) {
  const e = 26;
  const hx = terrainHeight(x + e, y) - terrainHeight(x - e, y);
  const hy = terrainHeight(x, y + e) - terrainHeight(x, y - e);
  return Math.sqrt(hx * hx + hy * hy) / (2 * e);
}

// Is this point on a prepared strip? Returns the field and the along/across
// offsets in strip coordinates, or null. Landing logic lives off this.
export function stripAt(x, y) {
  for (const f of FIELDS) {
    const dx = x - f.x;
    const dy = y - f.y;
    const sin = Math.sin(f.heading);
    const cos = Math.cos(f.heading);
    const along = dx * sin + dy * cos;
    const across = dx * cos - dy * sin;
    if (Math.abs(along) <= f.length / 2 && Math.abs(across) <= f.width / 2) {
      return { field: f, along, across };
    }
  }
  return null;
}

export function fieldElevation(field) {
  if (field.kind === 'pontoon') return SEA_LEVEL;
  return terrainHeight(field.x, field.y);
}

// Lava seams: bright cracks that follow gullies on active volcanoes. The noise
// threshold is tuned so seams read as glowing veins from altitude, not polka dots.
export function lavaSeam(x, y, h) {
  if (h < 180) return 0;
  let best = 0;
  for (const v of VOLCANOES) {
    if (v.activity < 0.4) continue;
    const dx = x - v.x;
    const dy = y - v.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > v.radius * 0.72) continue;
    const vein = ridged(x * 0.0016, y * 0.0016, STREAMS.terrain + 21, 3);
    const heat = clamp((vein - 0.9) * 11, 0, 1) * v.activity;
    const craterGlow = d < v.radius * 0.055 ? 0.9 * v.activity : 0;
    best = Math.max(best, heat, craterGlow);
  }
  return best;
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

// Colour of the ground at a point, given height and slope. Dusk light comes from
// the west, so west faces warm up and east faces fall into violet shadow.
export function terrainColor(x, y, h, slope, sunAmount) {
  if (h < SEA_LEVEL - 14) return mixHex(PALETTE.seaDeep, PALETTE.seaLagoon, clamp((h + 26) / 14, 0, 1));
  if (h < SEA_LEVEL + 1.5) {
    const foam = valueNoise(x * 0.01, y * 0.01, STREAMS.terrain + 31);
    if (h > SEA_LEVEL - 2.2 && foam > 0.62) return PALETTE.seaFoam;
    return mixHex(PALETTE.seaLagoon, PALETTE.seaShallow, clamp((h + 14) / 15, 0, 1));
  }
  const lava = lavaSeam(x, y, h);
  if (lava > 0.55) return mixHex(PALETTE.lava, PALETTE.lavaHot, clamp((lava - 0.55) * 2.2, 0, 1));
  if (lava > 0.22) return mixHex(PALETTE.craterRock, PALETTE.lavaCool, clamp(lava * 1.6, 0, 1));
  let base;
  if (h < 26) base = mixHex(PALETTE.sandAsh, PALETTE.scrubDry, clamp(h / 26, 0, 1));
  else if (h < 210) base = mixHex(PALETTE.scrub, PALETTE.scrubDry, clamp((h - 26) / 184, 0, 1));
  else if (h < 520) base = mixHex(PALETTE.ashSlope, PALETTE.basaltLight, clamp((h - 210) / 310, 0, 1));
  else if (h < 900) base = mixHex(PALETTE.basaltLight, PALETTE.basalt, clamp((h - 520) / 380, 0, 1));
  else base = mixHex(PALETTE.basalt, PALETTE.craterRock, clamp((h - 900) / 420, 0, 1));
  if (slope > 0.85) base = mixHex(base.startsWith('#') ? base : '#4a3a3a', PALETTE.craterRock, 0.45);
  // Dusk shading: warm the lit side, violet the shadow side.
  if (sunAmount > 0.55) return mixHex(rgbToHex(base), '#e8875a', (sunAmount - 0.55) * 0.5);
  if (sunAmount < 0.38) return mixHex(rgbToHex(base), '#3a2440', (0.38 - sunAmount) * 0.9);
  return base;
}

function rgbToHex(c) {
  if (c.startsWith('#')) return c;
  const m = c.match(/\d+/g);
  if (!m) return '#666666';
  return '#' + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

// Thermal lift from the 28 named columns: Gaussian cores with ceilings, plus
// weak evening thermals over dark ash aprons. The flight model adds this to
// vertical speed; Caldera Memory scales it down when a column is milked.
export function thermalLift(x, y, alt) {
  let lift = 0;
  for (const c of THERMAL_COLUMNS) {
    const dx = x - c.x;
    const dy = y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > c.radius * c.radius * 2.6) continue;
    const core = Math.exp(-d2 / (c.radius * c.radius));
    const fade = clamp(1 - Math.max(0, alt - c.ceiling) / 700, 0, 1);
    lift += core * fade * c.strength;
  }
  const h = terrainHeight(x, y);
  if (h > 60 && h < 700) {
    const n = valueNoise(x * 0.0004, y * 0.0004, STREAMS.weather);
    if (n > 0.66) lift += (n - 0.66) * 7 * clamp(1 - alt / 2600, 0, 1);
  }
  return lift;
}

// Ash density 0..1: inside a plume the air is grit, turbulence and engine wear.
// Plumes lean with the wind, so the dirty air is offset from the crater.
export function ashDensity(x, y, alt, windX, windY, time) {
  let density = 0;
  for (const v of VOLCANOES) {
    if (v.activity < 0.42) continue;
    const rise = clamp((alt - v.height) / 1600, 0, 1);
    const cx = v.x + windX * rise * 1500 + Math.sin(time * 0.05 + v.x) * 90;
    const cy = v.y + windY * rise * 1500;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const radius = 340 + rise * 980;
    const core = Math.exp(-(d * d) / (radius * radius));
    const band = clamp(1 - Math.abs(alt - (v.height + 780)) / 1250, 0, 1);
    density = Math.max(density, core * band * v.activity * 1.25);
  }
  return clamp(density, 0, 1);
}

// Where the ash plumes are, for the renderer to billboard.
export function plumeSources(windX, windY, time) {
  return VOLCANOES.filter((v) => v.activity >= 0.42).map((v) => ({
    volcano: v,
    x: v.x + windX * 620,
    y: v.y + windY * 620,
    baseAlt: v.height - 60,
    topAlt: v.height + 1750 + v.activity * 700,
    radius: 420 + v.activity * 380,
    sway: Math.sin(time * 0.07 + v.x * 0.001) * 120,
  }));
}

export function nearestField(x, y, excludeId) {
  let best = null;
  let bestD = Infinity;
  for (const f of FIELDS) {
    if (f.id === excludeId) continue;
    const d = Math.hypot(x - f.x, y - f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return { field: best, distance: bestD };
}

export function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
