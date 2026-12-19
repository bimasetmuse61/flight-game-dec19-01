// Instruments. A seven-gauge lit panel — airspeed, altitude, heading, vertical
// speed, fuel, engine heat, ash density — plus the always-on HUD trio
// (altitude, speed, heading), the objective banner, the chain minimap with
// fields, eruption front, thermal columns and Captain Vessa, the per-surface
// damage diagram, and the Caldera Memory panel: which mountain is watching
// you, how well it knows your line, and what fresh sky is paying.

import { VIEW_W, VIEW_H, PALETTE, WORLD_HALF, clamp, headingDeg, compassPoint, formatClock } from './config.js';
import { FIELDS, VOLCANOES, THERMAL_COLUMNS } from './terrain-volcano.js';
import { SURFACES, surfaceStatus } from './damage-surfaces.js';
import { getMinimapCanvas } from './render-terrain.js';
import { roundRect } from './input-controls.js';

export function drawTopHud(ctx, plane, sortie, objective, objectiveIndex, elapsed, marks) {
  ctx.save();
  // Left block: altitude / speed / heading, big enough to read shrunk.
  panel(ctx, 18, 16, 332, 104);
  const deg = headingDeg(plane.heading);
  hudLine(ctx, 36, 44, 'ALT', Math.round(plane.alt).toLocaleString('en-US') + ' m', plane.alt < 160 ? PALETTE.gaugeRed : PALETTE.hudText);
  hudLine(ctx, 36, 76, 'SPD', Math.round(plane.speed * 1.94384) + ' kt', plane.stalled ? PALETTE.gaugeRed : PALETTE.hudText);
  hudLine(ctx, 196, 44, 'HDG', String(deg).padStart(3, '0') + '° ' + compassPoint(deg), PALETTE.hudText);
  hudLine(ctx, 196, 76, 'V/S', (plane.verticalSpeed >= 0 ? '+' : '') + plane.verticalSpeed.toFixed(1) + ' m/s',
    plane.verticalSpeed < -6 ? PALETTE.gaugeRed : PALETTE.hudText);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('THR ' + Math.round(plane.throttle * 100) + '%   FLAPS ' + ['UP', 'T/O', 'LAND'][plane.flaps] +
    '   GEAR ' + (plane.gearDown ? 'DOWN' : 'UP') + '   FUEL ' + Math.round(plane.fuel) + ' L', 36, 106);

  // Centre: objective banner.
  if (objective) {
    const label = objective.label;
    ctx.font = '700 21px Georgia, serif';
    const w = Math.min(620, ctx.measureText(label).width + 150);
    panel(ctx, VIEW_W / 2 - w / 2, 16, w, 62);
    ctx.fillStyle = PALETTE.gaugeGreen;
    ctx.textAlign = 'center';
    ctx.fillText(label, VIEW_W / 2, 44);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 14px Georgia, serif';
    const dist = Math.round(Math.hypot(objective.x - plane.x, objective.y - plane.y));
    const bearing = headingDeg(Math.atan2(objective.x - plane.x, objective.y - plane.y));
    ctx.fillText('objective ' + (objectiveIndex + 1) + ' · ' + (dist / 1000).toFixed(1) + ' km · bearing ' +
      String(bearing).padStart(3, '0') + '°', VIEW_W / 2, 66);
  }

  // Right: sortie clock and ember marks.
  panel(ctx, VIEW_W - 252, 16, 234, 76);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText(formatClock(elapsed), VIEW_W - 36, 48);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText(sortie ? sortie.title : '', VIEW_W - 36, 70);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('◆ ' + marks + ' ember marks', VIEW_W - 36, 88);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(24,14,12,0.78)';
  ctx.strokeStyle = 'rgba(255,179,71,0.55)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 11);
  ctx.fill();
  ctx.stroke();
}

function hudLine(ctx, x, y, label, value, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 14px Georgia, serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour;
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText(value, x + 52, y + 1);
}

// The seven-gauge panel across the bottom. In cockpit view it is the panel
// itself; in chase view it rides as a lit strip so instruments always show.
export function drawGaugePanel(ctx, plane, damage, effects, time) {
  const panelH = 148;
  const y0 = VIEW_H - panelH;
  ctx.save();
  const grad = ctx.createLinearGradient(0, y0, 0, VIEW_H);
  grad.addColorStop(0, '#33241c');
  grad.addColorStop(0.12, PALETTE.panelDark);
  grad.addColorStop(1, '#150d0a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y0, VIEW_W, panelH);
  ctx.fillStyle = 'rgba(255,179,71,0.65)';
  ctx.fillRect(0, y0, VIEW_W, 2.5);
  // Rivets.
  ctx.fillStyle = '#6e5232';
  for (let x = 26; x < VIEW_W; x += 86) {
    ctx.beginPath();
    ctx.arc(x, y0 + 13, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const gauges = [
    { label: 'AIRSPEED', unit: 'kt', value: plane.speed * 1.94384, min: 0, max: 240, redFrom: 215, text: Math.round(plane.speed * 1.94384) },
    { label: 'ALTITUDE', unit: 'm', value: plane.alt, min: 0, max: 3000, text: Math.round(plane.alt) },
    { label: 'HEADING', unit: '°', value: headingDeg(plane.heading), min: 0, max: 360, compass: true, text: String(headingDeg(plane.heading)).padStart(3, '0') },
    { label: 'VERT SPEED', unit: 'm/s', value: plane.verticalSpeed, min: -15, max: 15, text: plane.verticalSpeed.toFixed(1) },
    { label: 'FUEL', unit: 'L', value: plane.fuel, min: 0, max: 420 + effects.fuelCapacityBonus, redTo: 70, text: Math.round(plane.fuel) },
    { label: 'ENG HEAT', unit: '°', value: plane.engineHeat, min: 0, max: 120, redFrom: 98, text: Math.round(plane.engineHeat) },
    { label: 'ASH DENSITY', unit: '%', value: plane.ash * 100, min: 0, max: 100, redFrom: 62, text: Math.round(plane.ash * 100) },
  ];
  const startX = 118;
  const spacing = 148;
  gauges.forEach((g, i) => {
    drawGauge(ctx, startX + i * spacing, y0 + 66, 52, g, effects.brightGauges, time);
  });

  // Warning lamps at the panel's right end.
  const lamps = [
    { label: 'STALL', on: plane.stalled || plane.buffet > 0.55, colour: '#ff5a4a' },
    { label: 'ASH', on: plane.ash > 0.45, colour: '#ffb347' },
    { label: 'HEAT', on: plane.engineHeat > 96, colour: '#ff5a4a' },
    { label: 'FUEL', on: plane.fuel < 70, colour: '#ffb347' },
    { label: 'GEAR', on: plane.gearDown, colour: '#7ee787' },
  ];
  lamps.forEach((lamp, i) => {
    const lx = VIEW_W - 196 + (i % 3) * 62;
    const ly = y0 + 42 + Math.floor(i / 3) * 56;
    ctx.fillStyle = lamp.on ? lamp.colour : 'rgba(90,70,54,0.55)';
    if (lamp.on && (lamp.label === 'STALL' || lamp.label === 'HEAT')) {
      ctx.globalAlpha = Math.sin(time * 9) > 0 ? 1 : 0.35;
    }
    roundRect(ctx, lx, ly, 54, 30, 6);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = lamp.on ? '#241208' : '#8a7458';
    ctx.font = '800 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lamp.label, lx + 27, ly + 16);
  });
  ctx.restore();
}

function drawGauge(ctx, cx, cy, r, g, bright, time) {
  ctx.save();
  // Brass rim and lit face.
  const rim = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r + 5);
  rim.addColorStop(0, '#c99a52');
  rim.addColorStop(0.75, PALETTE.gaugeRim);
  rim.addColorStop(1, '#4a341e');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fill();
  const face = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
  face.addColorStop(0, bright ? '#2e2118' : '#241a12');
  face.addColorStop(1, PALETTE.gaugeFace);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // Amber backlight wash.
  ctx.fillStyle = `rgba(255,170,70,${bright ? 0.16 : 0.1})`;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  const frac = clamp((g.value - g.min) / (g.max - g.min), 0, 1);
  // Red arc.
  if (g.redFrom !== undefined) {
    const rf = (g.redFrom - g.min) / (g.max - g.min);
    ctx.strokeStyle = PALETTE.gaugeRed;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, a0 + (a1 - a0) * rf, a1);
    ctx.stroke();
  }
  if (g.redTo !== undefined) {
    const rf = (g.redTo - g.min) / (g.max - g.min);
    ctx.strokeStyle = PALETTE.gaugeRed;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, a0, a0 + (a1 - a0) * rf);
    ctx.stroke();
  }
  // Ticks and numbers.
  ctx.fillStyle = PALETTE.gaugeCream;
  ctx.strokeStyle = 'rgba(255,232,196,0.8)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 10; i++) {
    const a = a0 + ((a1 - a0) * i) / 10;
    const inner = i % 5 === 0 ? r - 17 : r - 12;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
    ctx.stroke();
    if (i % 2 === 0 && !g.compass) {
      const val = g.min + ((g.max - g.min) * i) / 10;
      ctx.font = '700 10.5px Georgia, serif';
      ctx.fillText(String(Math.round(val)), cx + Math.cos(a) * (r - 27), cy + Math.sin(a) * (r - 27));
    }
  }
  if (g.compass) {
    const letters = ['N', 'E', 'S', 'W'];
    letters.forEach((letter, i) => {
      const a = a0 + ((a1 - a0) * (i * 90)) / 360;
      ctx.font = '800 14px Georgia, serif';
      ctx.fillStyle = letter === 'N' ? PALETTE.gaugeRed : PALETTE.gaugeCream;
      ctx.fillText(letter, cx + Math.cos(a) * (r - 26), cy + Math.sin(a) * (r - 26));
    });
  }
  // Needle.
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3.4;
  ctx.shadowColor = 'rgba(255,170,70,0.8)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
  ctx.lineTo(cx + Math.cos(na) * (r - 13), cy + Math.sin(na) * (r - 13));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#c99a52';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  // Digital readout and label.
  ctx.fillStyle = 'rgba(10,6,4,0.85)';
  roundRect(ctx, cx - 27, cy + r * 0.34, 54, 19, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.gaugeAmber;
  ctx.font = '800 14px Georgia, serif';
  ctx.fillText(String(g.text), cx, cy + r * 0.34 + 10);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 10.5px Georgia, serif';
  ctx.fillText(g.label + ' ' + g.unit, cx, cy + r + 13);
  ctx.restore();
}

// Minimap: the whole chain, fields, villages' volcanoes, front, objective, you.
export function drawMinimap(ctx, plane, objective, front, closedFieldIds, effects, large, time, rival) {
  const size = large ? 330 : 196;
  const x0 = VIEW_W - size - 18;
  const y0 = 104;
  ctx.save();
  panel(ctx, x0 - 8, y0 - 8, size + 16, size + 34);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('CALDERA CHAIN', x0, y0 + size + 20);
  ctx.drawImage(getMinimapCanvas(), x0, y0, size, size);
  ctx.strokeStyle = 'rgba(255,179,71,0.5)';
  ctx.strokeRect(x0, y0, size, size);
  const toMap = (wx, wy) => [
    x0 + ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * size,
    y0 + (1 - (wy + WORLD_HALF) / (WORLD_HALF * 2)) * size,
  ];
  // Thermal scanner refit paints all 28 thermal columns as rising air.
  if (effects.thermalScanner) {
    for (const c of THERMAL_COLUMNS) {
      const [mx, my] = toMap(c.x, c.y);
      ctx.strokeStyle = `rgba(126,231,135,${0.4 + 0.25 * Math.sin(time * 3 + c.x * 0.01)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 3 + c.strength * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Captain Vessa, if the transponder refit is fitted (or she is close).
  if (rival && (effects.rivalTransponder ||
      Math.hypot(rival.x - plane.x, rival.y - plane.y) < 4200)) {
    const [rx, ry] = toMap(rival.x, rival.y);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rival.heading);
    ctx.fillStyle = '#3ec6b8';
    ctx.strokeStyle = '#0b2a2e';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#b8fff4';
    ctx.font = '700 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('VESSA', rx, ry - 12);
  }
  for (const f of FIELDS) {
    const [mx, my] = toMap(f.x, f.y);
    const closed = closedFieldIds && closedFieldIds.includes(f.id);
    ctx.fillStyle = closed ? '#ff5a4a' : f.kind === 'rim' ? '#ffd23e' : '#3ec6b8';
    ctx.beginPath();
    ctx.arc(mx, my, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,8,0.8)';
    ctx.stroke();
  }
  if (front && front.active) {
    const [mx, my] = toMap(front.x, front.y);
    ctx.strokeStyle = 'rgba(255,90,50,0.9)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(mx, my, (front.radius / (WORLD_HALF * 2)) * size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (objective) {
    const [mx, my] = toMap(objective.x, objective.y);
    ctx.fillStyle = PALETTE.gaugeGreen;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    const s = 6 + Math.sin(time * 5) * 1.6;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }
  // You: an arrow on your heading.
  const [px, py] = toMap(plane.x, plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2a1408';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Per-surface damage diagram, left side under the HUD block.
export function drawDamageDiagram(ctx, damage) {
  const x0 = 18;
  const y0 = 132;
  ctx.save();
  panel(ctx, x0, y0, 196, 128);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('AIRFRAME', x0 + 12, y0 + 20);
  SURFACES.forEach((s, i) => {
    const y = y0 + 40 + i * 18;
    const health = damage[s.id];
    const status = surfaceStatus(health);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '600 12px Georgia, serif';
    ctx.fillText(s.short, x0 + 12, y);
    ctx.fillStyle = 'rgba(255,232,196,0.16)';
    roundRect(ctx, x0 + 76, y - 9, 72, 10, 4);
    ctx.fill();
    ctx.fillStyle = status.colour;
    if (health > 1) {
      roundRect(ctx, x0 + 76, y - 9, (72 * health) / 100, 10, 4);
      ctx.fill();
    }
    ctx.fillStyle = status.colour;
    ctx.font = '700 11px Georgia, serif';
    ctx.fillText(Math.round(health) + '', x0 + 154, y);
  });
  ctx.restore();
}


// Caldera Memory panel, under the damage diagram: the nearest mountain, how
// well it knows your habits, the ash penalty that buys, and fresh-sky pay.
export function drawCalderaMemoryHud(ctx, memory, effects) {
  if (!memory) return;
  const hud = memory.hudState();
  if (!hud) return;
  const x0 = 18;
  const y0 = 272;
  const w = 292;
  const h = 118;
  ctx.save();
  panel(ctx, x0, y0, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb347';
  ctx.font = '800 13px Georgia, serif';
  ctx.fillText('CALDERA MEMORY', x0 + 12, y0 + 21);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText(hud.name, x0 + 12, y0 + 42);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 12px Georgia, serif';
  ctx.fillText((hud.distance / 1000).toFixed(1) + ' km', x0 + w - 12, y0 + 42);
  // Familiarity bar: green fresh sky -> amber learning -> red knows your line.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,232,196,0.16)';
  roundRect(ctx, x0 + 12, y0 + 52, w - 24, 12, 5);
  ctx.fill();
  const famColour = hud.familiarity > 0.55 ? '#ff5a4a' : hud.familiarity > 0.25 ? '#ffb347' : '#7ee787';
  if (hud.familiarity > 0.02) {
    ctx.fillStyle = famColour;
    roundRect(ctx, x0 + 12, y0 + 52, (w - 24) * hud.familiarity, 12, 5);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 12.5px Georgia, serif';
  const exact = effects && effects.memoryLedger;
  ctx.fillText(
    exact || hud.familiarity > 0.05
      ? 'knows your line ' + Math.round(hud.familiarity * 100) + '% · ash +' + hud.ashBonusPct + '% · stale ' + hud.thermalStalePct + '%'
      : 'fresh sky — it has not learned you yet',
    x0 + 12, y0 + 82,
  );
  ctx.fillStyle = '#7ee787';
  ctx.font = '700 12.5px Georgia, serif';
  ctx.fillText('fresh sky +' + hud.freshSkyMarks + ' marks (' + hud.freshSkyCount + ')', x0 + 12, y0 + 100);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'italic 600 11.5px Georgia, serif';
  ctx.fillText(hud.advice, x0 + 12, y0 + 114);
  ctx.restore();
}

// Mode + difficulty ribbon under the top-right clock panel.
export function drawModeRibbon(ctx, modeName, difficultyName, wave) {
  ctx.save();
  panel(ctx, VIEW_W - 252, 100, 234, 34);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = '800 13.5px Georgia, serif';
  ctx.fillText(
    (modeName + (wave ? ' · WAVE ' + wave : '') + '  ·  ' + difficultyName).toUpperCase(),
    VIEW_W - 135, 122,
  );
  ctx.restore();
}

// Centre-screen warnings and transient messages.
export function drawWarnings(ctx, plane, message, time) {
  ctx.save();
  ctx.textAlign = 'center';
  if (plane.spinning) {
    banner(ctx, 'SPIN — nose down, rudder neutral', '#ff5a4a', time);
  } else if (plane.stalled) {
    banner(ctx, 'STALL — nose down, power on', '#ff5a4a', time);
  } else if (plane.buffet > 0.45) {
    banner(ctx, 'BUFFET — near the stall', '#ffb347', time);
  } else if (plane.engineHeat > 102) {
    banner(ctx, 'ENGINE OVERHEATING — throttle back, speed up', '#ff5a4a', time);
  } else if (plane.fuel < 45 && !plane.onGround) {
    banner(ctx, 'FUEL LOW — plan the landing now', '#ffb347', time);
  }
  if (message && message.until > time) {
    ctx.font = '700 24px Georgia, serif';
    const w = ctx.measureText(message.text).width + 44;
    panel(ctx, VIEW_W / 2 - w / 2, 196, w, 46);
    ctx.fillStyle = message.colour || PALETTE.hudText;
    ctx.textBaseline = 'middle';
    ctx.fillText(message.text, VIEW_W / 2, 220);
  }
  ctx.restore();
}

function banner(ctx, text, colour, time) {
  if (Math.sin(time * 7) < -0.55) return;
  ctx.font = '800 27px Georgia, serif';
  const w = ctx.measureText(text).width + 52;
  ctx.fillStyle = 'rgba(40,10,8,0.85)';
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  roundRect(ctx, VIEW_W / 2 - w / 2, 96, w, 50, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW_W / 2, 122);
}

// Off-screen objective arrow at the frame edge.
export function drawObjectiveArrow(ctx, plane, objective) {
  if (!objective) return;
  const bearing = Math.atan2(objective.x - plane.x, objective.y - plane.y);
  let rel = bearing - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 0.62) return;
  const edge = clamp(rel, -1.25, 1.25);
  const x = VIEW_W / 2 + Math.sin(edge) * 520;
  const y = 250 + (Math.abs(rel) > 2.4 ? 130 : 0);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rel > 0 ? Math.PI / 2 : -Math.PI / 2);
  if (Math.abs(rel) > 2.4) ctx.rotate(Math.PI);
  ctx.fillStyle = PALETTE.gaugeGreen;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(15, 14);
  ctx.lineTo(0, 6);
  ctx.lineTo(-15, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
