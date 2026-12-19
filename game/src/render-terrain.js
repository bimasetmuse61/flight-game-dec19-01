// Rendering the Caldera Chain. A heightfield raycaster in the old voxel-flight
// tradition: for each screen column, march a ray over the precomputed island
// grid and paint basalt, ash, lagoon and lava seams back to front. Sky (dawn,
// day and dusk variants), sun, ash plumes, glowing lava rivers, the 108 plume
// gates, 28 thermal columns, rings, strips and villages project through the
// same camera, so the world the pilot sees is the world the model flies.

import { VIEW_W, VIEW_H, PALETTE, WORLD_HALF, clamp, lerp } from './config.js';
import { terrainHeight, terrainColor, terrainSlope, FIELDS, VILLAGES, plumeSources, fieldElevation, PLUME_GATES, THERMAL_COLUMNS, LAVA_RIVERS } from './terrain-volcano.js';
import { valueNoise, STREAMS } from './random-seeded.js';

const GRID_STEP = 50;
const GRID_N = Math.floor((WORLD_HALF * 2) / GRID_STEP) + 1;
let heightGrid = null;
let colorGrid = null;
let minimapCanvas = null;

export function buildTerrainGrid() {
  if (heightGrid) return;
  heightGrid = new Float32Array(GRID_N * GRID_N);
  colorGrid = new Array(GRID_N * GRID_N);
  for (let gy = 0; gy < GRID_N; gy++) {
    const y = -WORLD_HALF + gy * GRID_STEP;
    for (let gx = 0; gx < GRID_N; gx++) {
      const x = -WORLD_HALF + gx * GRID_STEP;
      const h = terrainHeight(x, y);
      const idx = gy * GRID_N + gx;
      heightGrid[idx] = h;
      // Dusk sun from the west: slope facing west catches ember light.
      const hx = terrainHeight(x + 40, y) - h;
      const sun = clamp(0.5 - hx / 90, 0, 1);
      const slope = terrainSlope(x, y);
      let colour = terrainColor(x, y, h, slope, sun);
      // Sun glints scattered on the lagoon.
      if (h < 0 && valueNoise(x * 0.004, y * 0.004, STREAMS.terrain + 77) > 0.86) colour = '#ffd9a0';
      colorGrid[idx] = colour;
    }
  }
  buildMinimapCanvas();
}

function buildMinimapCanvas() {
  minimapCanvas = document.createElement('canvas');
  minimapCanvas.width = GRID_N;
  minimapCanvas.height = GRID_N;
  const mctx = minimapCanvas.getContext('2d');
  for (let gy = 0; gy < GRID_N; gy++) {
    for (let gx = 0; gx < GRID_N; gx++) {
      mctx.fillStyle = colorGrid[gy * GRID_N + gx];
      // North up: grid y grows north, canvas y grows down.
      mctx.fillRect(gx, GRID_N - 1 - gy, 1, 1);
    }
  }
}

export function gridHeight(x, y) {
  if (!heightGrid) buildTerrainGrid();
  const gx = clamp((x + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1.001);
  const gy = clamp((y + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1.001);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const i = y0 * GRID_N + x0;
  const a = heightGrid[i];
  const b = heightGrid[i + 1];
  const c = heightGrid[i + GRID_N];
  const d = heightGrid[i + GRID_N + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function gridColor(x, y) {
  const gx = clamp(Math.round((x + WORLD_HALF) / GRID_STEP), 0, GRID_N - 1);
  const gy = clamp(Math.round((y + WORLD_HALF) / GRID_STEP), 0, GRID_N - 1);
  return colorGrid[gy * GRID_N + gx];
}

export function makeCamera(plane, mode, lookYaw, lookPitch) {
  const heading = plane.heading + (lookYaw || 0);
  if (mode === 'cockpit') {
    return {
      x: plane.x + Math.sin(plane.heading) * 2.4,
      y: plane.y + Math.cos(plane.heading) * 2.4,
      alt: plane.alt + 2.6,
      heading,
      pitch: plane.pitch + (lookPitch || 0),
      bank: plane.bank,
      mode,
    };
  }
  const back = 30;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y - Math.cos(plane.heading) * back,
    alt: plane.alt + 8.5,
    heading,
    pitch: plane.pitch * 0.72 + (lookPitch || 0),
    bank: plane.bank,
    mode,
  };
}

const FOCAL = 980;

export function project(cam, x, y, alt) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  const fwd = dx * sin + dy * cos;
  const right = dx * cos - dy * sin;
  if (fwd < 6) return null;
  const horizon = VIEW_H * 0.44 + cam.pitch * 560;
  const sx = VIEW_W / 2 + (right / fwd) * FOCAL;
  const sy = horizon - ((alt - cam.alt) / fwd) * FOCAL + (sx - VIEW_W / 2) * Math.tan(-cam.bank * 0.62);
  return { x: sx, y: sy, dist: fwd, scale: FOCAL / fwd };
}

// Sky by sortie light: dawn is rose-gold in the east, day is teal and bright,
// dusk is the ember violet the chain is famous for.
const SKY_LIGHTS = {
  dawn: { top: '#3a2a52', mid: '#a04a63', low: '#f28a5e', horizon: '#ffd9a0', sunBearing: Math.PI / 2, cloudLit: 'rgba(255,190,150,0.5)' },
  day: { top: '#2e6f8e', mid: '#5aa7b8', low: '#a8d8c8', horizon: '#ffe8c4', sunBearing: 0.6, cloudLit: 'rgba(255,255,255,0.55)' },
  dusk: { top: PALETTE.skyTop, mid: PALETTE.skyMid, low: PALETTE.skyLow, horizon: PALETTE.skyHorizon, sunBearing: -Math.PI / 2, cloudLit: 'rgba(255,150,80,0.35)' },
};

export function drawSky(ctx, cam, time, sunSink, light) {
  const sky = SKY_LIGHTS[light] || SKY_LIGHTS.dusk;
  const horizon = VIEW_H * 0.44 + cam.pitch * 560;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizon + 190));
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.42, sky.mid);
  grad.addColorStop(0.74, sky.low);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // The sun sits in the west; where it falls in frame depends on heading.
  const sunBearing = sky.sunBearing; // east at dawn, west at dusk
  let rel = sunBearing - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = VIEW_W / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * FOCAL;
  const sunY = horizon - 46 + (sunSink || 0) * 90;
  if (Math.abs(rel) < 1.25) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 330);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.16, 'rgba(255,170,80,0.55)');
    glow.addColorStop(0.55, 'rgba(255,110,50,0.16)');
    glow.addColorStop(1, 'rgba(255,110,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 340, sunY - 340, 680, 680);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Streaked dusk clouds, parallaxed by heading, lit from below.
  for (let i = 0; i < 26; i++) {
    const seed = i * 137.5;
    const bearing = ((seed % 360) * Math.PI) / 180;
    let r = bearing - cam.heading;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    if (Math.abs(r) > 1.15) continue;
    const cx = VIEW_W / 2 + Math.tan(r) * FOCAL + Math.sin(time * 0.008 + i) * 14;
    const cy = 36 + (seed % 190) + cam.pitch * 300;
    const w = 130 + (seed % 260);
    const hgt = 9 + (seed % 15);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(201,79,56,0.5)' : 'rgba(58,22,48,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, hgt, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sky.cloudLit;
    ctx.beginPath();
    ctx.ellipse(cx, cy + hgt * 0.75, w * 0.82, hgt * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Early stars in the violet overhead.
  ctx.fillStyle = 'rgba(255,240,220,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173.3 + cam.heading * -260) % VIEW_W;
    const sy = (i * 61.7) % 150;
    if (sy < horizon - 130) ctx.fillRect(((sx % VIEW_W) + VIEW_W) % VIEW_W, sy, 1.7, 1.7);
  }
  return horizon;
}

export function drawTerrain(ctx, cam, horizon) {
  if (!heightGrid) buildTerrainGrid();
  const colW = 4;
  const cols = Math.ceil(VIEW_W / colW);
  const yBuffer = new Float32Array(cols).fill(VIEW_H + 40);
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  const rollSlope = Math.tan(-cam.bank * 0.62);
  const maxDist = 11500;
  let dist = 46;
  let step = 22;
  while (dist < maxDist) {
    const halfWidth = dist * (VIEW_W / 2 / FOCAL) * 1.08;
    const fog = clamp((dist - 2600) / 8200, 0, 0.72);
    for (let c = 0; c < cols; c++) {
      if (yBuffer[c] <= 0) continue;
      const t = c / (cols - 1) - 0.5;
      const right = t * 2 * halfWidth;
      const wx = cam.x + sin * dist + cos * right;
      const wy = cam.y + cos * dist - sin * right;
      const h = gridHeight(wx, wy);
      const sx = c * colW;
      let sy = horizon - ((h - cam.alt) / dist) * FOCAL + (sx - VIEW_W / 2) * rollSlope;
      if (sy < yBuffer[c]) {
        const top = Math.max(-30, sy);
        ctx.fillStyle = gridColor(wx, wy);
        ctx.fillRect(sx, top, colW + 0.6, yBuffer[c] - top + 1);
        if (fog > 0.03) {
          ctx.fillStyle = `rgba(232,110,64,${fog * 0.55})`;
          ctx.fillRect(sx, top, colW + 0.6, yBuffer[c] - top + 1);
        }
        yBuffer[c] = sy;
      }
    }
    dist += step;
    step *= 1.045;
  }
}

// Ash plumes as stacked, leaning billboard puffs, lit ember on the sun side.
export function drawAshPlumes(ctx, cam, wind, time, ashScale) {
  const sources = plumeSources(wind.wx * 0.05, wind.wy * 0.05, time);
  const sorted = sources
    .map((s) => ({ s, d: Math.hypot(s.x - cam.x, s.y - cam.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { s } of sorted) {
    const puffs = 15;
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1);
      const alt = lerp(s.baseAlt, s.topAlt, t);
      const lean = t * t * 1500;
      const px = s.x + wind.wx * 0.05 * lean + Math.sin(time * 0.12 + i * 1.7 + s.x) * (40 + t * 130);
      const py = s.y + wind.wy * 0.05 * lean + Math.cos(time * 0.1 + i * 2.3) * (30 + t * 90);
      const p = project(cam, px, py, alt);
      if (!p || p.x < -420 || p.x > VIEW_W + 420) continue;
      const radius = (s.radius * (0.36 + t * 0.95)) * p.scale;
      if (radius < 3) continue;
      const alpha = (0.5 - t * 0.2) * (ashScale || 1);
      const grad = ctx.createRadialGradient(p.x - radius * 0.3, p.y - radius * 0.25, radius * 0.1, p.x, p.y, radius);
      grad.addColorStop(0, `rgba(154,106,94,${alpha})`);
      grad.addColorStop(0.55, `rgba(74,58,66,${alpha * 0.92})`);
      grad.addColorStop(1, 'rgba(58,42,50,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      // Ember sparks near the crater mouth.
      if (i < 3) {
        ctx.fillStyle = 'rgba(255,170,60,0.8)';
        for (let k = 0; k < 5; k++) {
          const a = time * 2 + k * 2.4 + i;
          ctx.fillRect(p.x + Math.cos(a) * radius * 0.4, p.y + Math.sin(a * 1.3) * radius * 0.3 - (time * 30 + k * 37) % 60, 2.4, 2.4);
        }
      }
    }
  }
}

// Runway / pontoon strips: a pale ribbon with threshold bars and edge lights,
// projected as a quad so it reads as a place to land from miles out.
export function drawStrips(ctx, cam, closedFieldIds, time) {
  for (const f of FIELDS) {
    const elev = fieldElevation(f) + 1.2;
    const sin = Math.sin(f.heading);
    const cos = Math.cos(f.heading);
    const hl = f.length / 2;
    const hw = f.width / 2;
    const corners = [
      [f.x - sin * hl - cos * hw, f.y - cos * hl + sin * hw],
      [f.x - sin * hl + cos * hw, f.y - cos * hl - sin * hw],
      [f.x + sin * hl + cos * hw, f.y + cos * hl - sin * hw],
      [f.x + sin * hl - cos * hw, f.y + cos * hl + sin * hw],
    ].map(([x, y]) => project(cam, x, y, elev));
    if (corners.some((p) => !p)) continue;
    const closed = closedFieldIds && closedFieldIds.includes(f.id);
    ctx.beginPath();
    corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = closed ? 'rgba(120,60,50,0.92)' : f.kind === 'pontoon' ? 'rgba(214,196,164,0.95)' : 'rgba(96,82,74,0.96)';
    ctx.fill();
    ctx.strokeStyle = closed ? '#ff5a4a' : 'rgba(255,232,196,0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Centreline dashes and edge lights.
    for (let i = -4; i <= 4; i++) {
      const along = (i / 4.6) * hl;
      const p = project(cam, f.x + sin * along, f.y + cos * along, elev + 0.6);
      if (!p) continue;
      const s = clamp(p.scale * 9, 1, 15);
      ctx.fillStyle = 'rgba(255,240,210,0.9)';
      ctx.fillRect(p.x - s / 2, p.y - 1.2, s, 2.4);
    }
    for (let i = -5; i <= 5; i++) {
      const along = (i / 5) * hl;
      for (const side of [-1, 1]) {
        const p = project(cam, f.x + sin * along + cos * hw * side, f.y + cos * along - sin * hw * side, elev + 2);
        if (!p) continue;
        const blink = closed ? (Math.sin(time * 5 + i) > 0 ? 1 : 0.25) : 1;
        ctx.fillStyle = closed ? `rgba(255,70,50,${blink})` : 'rgba(255,190,90,0.95)';
        const r = clamp(p.scale * 3.4, 1, 5);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (closed) {
      const mid = project(cam, f.x, f.y, elev + 60);
      if (mid) drawMarkerLabel(ctx, mid.x, mid.y, f.name + ' CLOSED', '#ff7a5e');
    }
  }
}

// Villages: clusters of lit huts so drop targets read as inhabited places.
export function drawVillages(ctx, cam, time) {
  for (const v of VILLAGES) {
    const ground = Math.max(2, gridHeight(v.x, v.y));
    const centre = project(cam, v.x, v.y, ground);
    if (!centre || centre.dist > 7000) continue;
    const hutCount = 14;
    for (let i = 0; i < hutCount; i++) {
      const a = i * 2.399;
      const r = 26 + (i % 5) * 34;
      const hx = v.x + Math.cos(a) * r;
      const hy = v.y + Math.sin(a) * r;
      const hg = Math.max(2, gridHeight(hx, hy));
      const p = project(cam, hx, hy, hg);
      if (!p) continue;
      const w = clamp(p.scale * 17, 1.5, 26);
      const hgt = w * 0.72;
      ctx.fillStyle = '#2e2018';
      ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
      ctx.fillStyle = '#57402c';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - hgt);
      ctx.lineTo(p.x, p.y - hgt * 1.55);
      ctx.lineTo(p.x + w * 0.62, p.y - hgt);
      ctx.closePath();
      ctx.fill();
      // Lamplit window.
      ctx.fillStyle = `rgba(255,190,90,${0.75 + 0.25 * Math.sin(time * 3 + i * 2)})`;
      ctx.fillRect(p.x - w * 0.14, p.y - hgt * 0.62, Math.max(1.4, w * 0.28), Math.max(1.4, hgt * 0.3));
    }
  }
}

// A floating objective ring: gold torus with chevrons, pulsing when it is next.
export function drawRing(ctx, cam, objective, isNext, time) {
  const p = project(cam, objective.x, objective.y, objective.alt);
  if (!p) return null;
  const radius = clamp(objective.radius * p.scale, 7, 330);
  const pulse = isNext ? 1 + Math.sin(time * 4) * 0.045 : 1;
  ctx.save();
  ctx.strokeStyle = isNext ? PALETTE.ringNext : 'rgba(255,210,62,0.75)';
  ctx.lineWidth = clamp(radius * 0.09, 2.5, 13);
  ctx.shadowColor = isNext ? 'rgba(126,231,135,0.85)' : 'rgba(255,180,60,0.7)';
  ctx.shadowBlur = isNext ? 22 : 12;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = clamp(radius * 0.03, 1, 4);
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius * pulse * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  // Chevrons pointing through.
  if (isNext && radius > 26) {
    ctx.fillStyle = PALETTE.ringNext;
    for (const side of [-1, 1]) {
      const cx = p.x + side * radius * 1.22;
      ctx.beginPath();
      ctx.moveTo(cx - side * 13, p.y - 15);
      ctx.lineTo(cx + side * 7, p.y);
      ctx.lineTo(cx - side * 13, p.y + 15);
      ctx.lineTo(cx - side * 5, p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  return p;
}

// Ground target marker for drops and winches: smoke, flare, painted circle.
export function drawGroundTarget(ctx, cam, objective, isNext, time, hoistLight) {
  const ground = Math.max(1, gridHeight(objective.x, objective.y));
  const p = project(cam, objective.x, objective.y, ground);
  if (!p) return null;
  const radius = clamp(70 * p.scale, 6, 190);
  ctx.save();
  ctx.strokeStyle = isNext ? '#ffb347' : 'rgba(255,179,71,0.55)';
  ctx.lineWidth = clamp(radius * 0.07, 2, 8);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, radius, radius * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, radius * 0.45, radius * 0.17, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Orange smoke column so the marker shows over a ridge.
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const sp = project(cam, objective.x + Math.sin(time * 1.4 + i) * 14 * t, objective.y, ground + 24 + t * 190);
    if (!sp) continue;
    const r = clamp((16 + t * 42) * sp.scale, 2, 60);
    ctx.fillStyle = `rgba(255,${Math.round(120 + t * 60)},50,${0.5 - t * 0.32})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (hoistLight && objective.kind === 'winch') {
    ctx.fillStyle = 'rgba(255,240,190,0.22)';
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2, VIEW_H * 0.62);
    ctx.lineTo(p.x - radius * 0.5, p.y);
    ctx.lineTo(p.x + radius * 0.5, p.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return p;
}

export function drawMarkerLabel(ctx, x, y, text, colour) {
  ctx.save();
  ctx.font = '700 15px Georgia, serif';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(26,14,12,0.82)';
  ctx.strokeStyle = colour || 'rgba(255,179,71,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.rect(x - w / 2, y - 13, w, 26);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour || PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

// The eruption front: a crawling wall of ash and ember that closes fields.
export function drawEruptionFront(ctx, cam, front, time) {
  if (!front || !front.active) return;
  const p = project(cam, front.x, front.y, front.alt);
  if (!p) return;
  const radius = clamp(front.radius * p.scale, 30, 720);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + time * 0.05;
    const px = p.x + Math.cos(a) * radius * 0.72;
    const py = p.y + Math.sin(a) * radius * 0.4 - radius * 0.24;
    const grad = ctx.createRadialGradient(px, py, 4, px, py, radius * 0.42);
    grad.addColorStop(0, 'rgba(90,58,58,0.5)');
    grad.addColorStop(0.6, 'rgba(58,38,44,0.42)');
    grad.addColorStop(1, 'rgba(58,38,44,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,90,50,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, radius, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawMarkerLabel(ctx, p.x, p.y - radius * 0.55, 'ERUPTION FRONT', '#ff8a5e');
}


// Lava rivers: glowing flow lines from crater to shore, hot core over a
// cooling crust, pulsing slowly like the mountain is breathing.
export function drawLavaRivers(ctx, cam, time) {
  for (const river of LAVA_RIVERS) {
    const pts = [];
    for (const pt of river.points) {
      const ground = Math.max(2, gridHeight(pt.x, pt.y));
      const p = project(cam, pt.x, pt.y, ground + 6);
      if (p && p.dist < 9500) pts.push({ ...p, t: pt.t });
    }
    if (pts.length < 3) continue;
    for (const pass of [
      { width: 15, style: 'rgba(194,46,18,0.5)' },
      { width: 8, style: 'rgba(255,106,26,0.85)' },
      { width: 3.4, style: 'rgba(255,210,62,0.95)' },
    ]) {
      ctx.strokeStyle = pass.style;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const pulse = 0.85 + 0.3 * Math.sin(time * 1.6 + pts[i].t * 9 + river.activity * 7);
        ctx.lineWidth = clamp(pass.width * pts[i].scale * pulse, 0.8, 26);
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
    }
    // Ember pools where the river meets the shore.
    const mouth = pts[pts.length - 1];
    if (mouth) {
      const r = clamp(46 * mouth.scale, 2, 44);
      const glow = ctx.createRadialGradient(mouth.x, mouth.y, 1, mouth.x, mouth.y, r);
      glow.addColorStop(0, 'rgba(255,210,62,0.8)');
      glow.addColorStop(0.5, 'rgba(255,106,26,0.4)');
      glow.addColorStop(1, 'rgba(255,106,26,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mouth.x, mouth.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The 108 plume gates in the world: amber rings hanging in the ash, dim when
// threaded, brighter with the plume-gate radar refit. Only near gates draw.
export function drawPlumeGates(ctx, cam, threadedIds, time, scanner) {
  const range = scanner ? 8200 : 4600;
  for (const gate of PLUME_GATES) {
    const d = Math.hypot(gate.x - cam.x, gate.y - cam.y);
    if (d > range) continue;
    const p = project(cam, gate.x, gate.y, gate.alt);
    if (!p || p.x < -160 || p.x > VIEW_W + 160 || p.y < -160 || p.y > VIEW_H) continue;
    const done = threadedIds && threadedIds.includes(gate.id);
    const radius = clamp(gate.radius * p.scale, 4, 240);
    ctx.save();
    ctx.strokeStyle = done ? 'rgba(126,231,135,0.4)' : 'rgba(255,170,60,0.85)';
    ctx.lineWidth = clamp(radius * 0.07, 1.6, 9);
    ctx.shadowColor = done ? 'rgba(126,231,135,0.5)' : 'rgba(255,150,50,0.8)';
    ctx.shadowBlur = 14;
    ctx.setLineDash([radius * 0.55, radius * 0.3]);
    ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (d < 2600 && !done) drawMarkerLabel(ctx, p.x, p.y - radius - 16, gate.label, '#ffb347');
  }
}

// Thermal columns made visible: slow spirals of rising ember motes over the
// lava fields, so a pilot can see free altitude before the scanner refit.
export function drawThermalColumns(ctx, cam, time) {
  for (const c of THERMAL_COLUMNS) {
    const d = Math.hypot(c.x - cam.x, c.y - cam.y);
    if (d > 6800) continue;
    const base = Math.max(4, gridHeight(c.x, c.y));
    for (let i = 0; i < 9; i++) {
      const t = ((time * 0.09 + i / 9) % 1);
      const a = t * Math.PI * 5 + c.x * 0.001;
      const r = c.radius * 0.34 * (1 - t * 0.45);
      const p = project(cam, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, base + t * (c.ceiling - base) * 0.72);
      if (!p) continue;
      const s = clamp(p.scale * (10 + t * 26), 1, 30);
      ctx.fillStyle = `rgba(255,${Math.round(190 - t * 60)},90,${0.5 - t * 0.36})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    if (d < 3400) {
      const label = project(cam, c.x, c.y, c.ceiling * 0.82);
      if (label) drawMarkerLabel(ctx, label.x, label.y, '↑ ' + c.name, '#7ee787');
    }
  }
}

// Ash drift: grit streaming past the canopy, density following the plume you
// are in and the wind that carries it. Screen-space, deterministic in time.
export function drawAshDrift(ctx, ash, windSpeed, time, planeSpeed) {
  const count = Math.round(26 + ash * 150);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = i * 173.31;
    const speed = 60 + planeSpeed * 2.4 + windSpeed * 9;
    const x = ((seed * 7.3 - time * speed * (0.5 + (i % 5) * 0.16)) % (VIEW_W + 80) + VIEW_W + 80) % (VIEW_W + 80) - 40;
    const y = ((seed * 3.7 + Math.sin(time * 1.3 + i) * 26 + time * (14 + (i % 4) * 7)) % VIEW_H + VIEW_H) % VIEW_H;
    const len = 5 + (i % 4) * 4 + planeSpeed * 0.12;
    ctx.strokeStyle = `rgba(230,205,180,${0.14 + ash * 0.4})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + len * 0.22);
    ctx.stroke();
  }
  ctx.restore();
}

export function getMinimapCanvas() {
  if (!minimapCanvas) buildTerrainGrid();
  return minimapCanvas;
}
