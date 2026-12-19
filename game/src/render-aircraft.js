// The Cinder Moth herself: a twin-prop rescue plane drawn from behind in chase
// view — high wing, twin nacelles with blurred prop discs, pontoons, rescue
// orange cheatline, lit cabin windows, nav lights — and the cockpit frame with
// its glareshield when the pilot sits inside. Damage shows: a bent wing droops,
// a sick engine trails smoke, crushed pontoons hang crooked. Captain Vessa's
// Ember Post rival is drawn here too, teal-and-cream against your orange.

import { VIEW_W, VIEW_H, clamp } from './config.js';

export function drawChaseAircraft(ctx, plane, damage, time, buffetShake) {
  const cx = VIEW_W / 2;
  const cy = VIEW_H * 0.635 + Math.sin(time * 1.7) * 3 + (buffetShake || 0) * Math.sin(time * 47) * 4;
  const scale = 1.18;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.82);
  ctx.scale(scale, scale);

  const wingDroopL = (100 - damage.wingL) * 0.22;
  const wingDroopR = (100 - damage.wingR) * 0.22;
  const gearCrook = (100 - damage.gear) * 0.1;

  // Prop wash shimmer behind the nacelles.
  ctx.fillStyle = 'rgba(255,220,190,0.07)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 118, 26, 34, 74, side * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tailplane and fin first, behind the fuselage.
  ctx.fillStyle = '#7a3b2a';
  ctx.beginPath();
  ctx.moveTo(-86, 44);
  ctx.lineTo(-18, 30);
  ctx.lineTo(18, 30);
  ctx.lineTo(86, 44);
  ctx.lineTo(80, 58);
  ctx.lineTo(-80, 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a34a2e';
  ctx.beginPath();
  ctx.moveTo(-7, 38);
  ctx.lineTo(0, -34);
  ctx.lineTo(15, 30);
  ctx.lineTo(8, 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(2, -22, 6, 0, Math.PI * 2);
  ctx.fill();
  // Rudder stripes.
  ctx.fillStyle = '#f2e3c8';
  ctx.fillRect(-2, -8, 12, 5);
  ctx.fillRect(-2, 2, 12, 5);

  // Main wing: high-mounted, slight dihedral, droops when bent.
  drawWing(ctx, -1, wingDroopL, plane.flaps);
  drawWing(ctx, 1, wingDroopR, plane.flaps);

  // Engine nacelles with spinning prop discs.
  for (const side of [-1, 1]) {
    const nx = side * 118;
    const ny = -6 + (side < 0 ? wingDroopL : wingDroopR) * 0.4;
    ctx.fillStyle = '#5c3226';
    roundShape(ctx, nx - 17, ny - 13, 34, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#8a4a30';
    roundShape(ctx, nx - 17, ny - 13, 34, 20, 12);
    ctx.fill();
    // Exhaust stack and heat shimmer.
    ctx.fillStyle = '#33231c';
    ctx.fillRect(nx + side * 12, ny + 24, 7, 14);
    if (damage.engine < 62 || plane.engineHeat > 96) {
      drawSmokeTrail(ctx, nx, ny + 34, time, side);
    }
    // Prop disc: translucent ellipse, blades strobing.
    const discR = 44;
    ctx.fillStyle = 'rgba(240,230,220,0.13)';
    ctx.beginPath();
    ctx.ellipse(nx, ny - 4, discR, discR * 0.94, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(nx, ny - 4, discR, discR * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();
    const spin = time * (14 + plane.throttle * 46) * (side < 0 ? 1 : -1);
    ctx.strokeStyle = 'rgba(40,26,20,0.75)';
    ctx.lineWidth = 5;
    for (let b = 0; b < 3; b++) {
      const a = spin + (b * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(nx, ny - 4);
      ctx.lineTo(nx + Math.cos(a) * discR * 0.96, ny - 4 + Math.sin(a) * discR * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(nx, ny - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage from behind: rounded hull, rescue cheatline, cabin windows lit.
  const hullGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  hullGrad.addColorStop(0, '#6e3a28');
  hullGrad.addColorStop(0.32, '#c96a3e');
  hullGrad.addColorStop(0.5, '#e8875a');
  hullGrad.addColorStop(0.72, '#c96a3e');
  hullGrad.addColorStop(1, '#5c2e20');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(34, -56, 47, -28, 46, 6);
  ctx.bezierCurveTo(45, 42, 30, 66, 0, 70);
  ctx.bezierCurveTo(-30, 66, -45, 42, -46, 6);
  ctx.bezierCurveTo(-47, -28, -34, -56, 0, -58);
  ctx.fill();
  // Cheatline and belly pod bay doors.
  ctx.fillStyle = '#f2e3c8';
  ctx.beginPath();
  ctx.ellipse(0, 16, 45, 9, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#7a3b2a';
  roundShape(ctx, -19, 34, 38, 26, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,232,196,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(0, 60);
  ctx.stroke();
  // Cabin roof and windows.
  ctx.fillStyle = '#8a4a30';
  ctx.beginPath();
  ctx.ellipse(0, -40, 30, 17, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = i === 0 ? '#ffe8a8' : '#ffd98a';
    roundShape(ctx, i * 15 - 5.5, -34, 11, 13, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,32,20,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Rescue cross on the hull.
  ctx.fillStyle = '#fff4e0';
  ctx.fillRect(-4, -12, 8, 24);
  ctx.fillRect(-12, -4, 24, 8);

  // Pontoons on struts (or tucked when gear is up).
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      const px = side * 56;
      const py = 96 + (side < 0 ? gearCrook : gearCrook * 0.4);
      ctx.strokeStyle = '#4a2e22';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * 26, 44);
      ctx.lineTo(px, py - 12);
      ctx.moveTo(side * 40, 30);
      ctx.lineTo(px, py - 12);
      ctx.stroke();
      const pontGrad = ctx.createLinearGradient(px - 15, 0, px + 15, 0);
      pontGrad.addColorStop(0, '#7a3b2a');
      pontGrad.addColorStop(0.5, '#d97a4a');
      pontGrad.addColorStop(1, '#5c2e20');
      ctx.fillStyle = pontGrad;
      ctx.beginPath();
      ctx.moveTo(px - 14, py - 16);
      ctx.quadraticCurveTo(px, py - 26, px + 14, py - 16);
      ctx.lineTo(px + 12, py + 22);
      ctx.quadraticCurveTo(px, py + 32, px - 12, py + 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2e3c8';
      ctx.fillRect(px - 13, py + 2, 26, 5);
    }
  }

  // Nav lights: red left, green right, white tail strobe.
  navLight(ctx, -252, -2 + wingDroopL, '#ff4a3a', time, 0);
  navLight(ctx, 252, -2 + wingDroopR, '#3aff7a', time, 1.6);
  if (Math.sin(time * 6) > 0.82) navLight(ctx, 0, 68, '#ffffff', time, 0);

  ctx.restore();
}

function drawWing(ctx, side, droop, flaps) {
  const rootX = side * 30;
  const tipX = side * 256;
  const rootY = -30;
  const tipY = -46 + droop;
  const grad = ctx.createLinearGradient(rootX, 0, tipX, 0);
  grad.addColorStop(0, '#b45a34');
  grad.addColorStop(0.55, '#d97a4a');
  grad.addColorStop(1, '#8a452a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rootX, rootY - 13);
  ctx.lineTo(tipX, tipY - 7);
  ctx.quadraticCurveTo(tipX + side * 10, tipY + 2, tipX, tipY + 11);
  ctx.lineTo(rootX, rootY + 17);
  ctx.closePath();
  ctx.fill();
  // Panel lines and rescue stripes near the tips.
  ctx.strokeStyle = 'rgba(70,36,22,0.55)';
  ctx.lineWidth = 1.3;
  for (const t of [0.3, 0.55, 0.8]) {
    const x = rootX + (tipX - rootX) * t;
    const y = rootY + (tipY - rootY) * t;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x, y + 14);
    ctx.stroke();
  }
  ctx.fillStyle = '#f2e3c8';
  const sx = rootX + (tipX - rootX) * 0.86;
  const sy = rootY + (tipY - rootY) * 0.86;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(side * -0.07);
  ctx.fillRect(-9, -8, 18, 20);
  ctx.fillStyle = '#c22e12';
  ctx.fillRect(-9, -1, 18, 6);
  ctx.restore();
  // Flaps droop visibly when deployed; ailerons follow the bank.
  if (flaps > 0) {
    ctx.fillStyle = '#8a452a';
    const fx0 = rootX + (tipX - rootX) * 0.12;
    const fx1 = rootX + (tipX - rootX) * 0.44;
    const fy = rootY + 17 + flaps * 7;
    ctx.beginPath();
    ctx.moveTo(fx0, rootY + 15);
    ctx.lineTo(fx1, rootY + 12);
    ctx.lineTo(fx1, fy);
    ctx.lineTo(fx0, fy + 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSmokeTrail(ctx, x, y, time, side) {
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const px = x + Math.sin(time * 5 + i * 2 + side) * 7 * t;
    const py = y + t * 74;
    ctx.fillStyle = `rgba(52,40,42,${0.34 - t * 0.26})`;
    ctx.beginPath();
    ctx.arc(px, py, 7 + t * 17, 0, Math.PI * 2);
    ctx.fill();
  }
}

function navLight(ctx, x, y, colour, time, phase) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 17);
  glow.addColorStop(0, colour);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
}

function roundShape(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// Cockpit frame: pillars, glareshield, yoke, and the nose with prop blur at
// the edges. The seven gauges themselves live in hud-gauges.js.
export function drawCockpitFrame(ctx, plane, time) {
  ctx.save();
  // Nose cowling low in frame.
  const noseGrad = ctx.createLinearGradient(0, VIEW_H * 0.66, 0, VIEW_H);
  noseGrad.addColorStop(0, '#a34a2e');
  noseGrad.addColorStop(1, '#5c2e20');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(VIEW_W * 0.34, VIEW_H);
  ctx.quadraticCurveTo(VIEW_W * 0.42, VIEW_H * 0.7, VIEW_W * 0.5, VIEW_H * 0.685);
  ctx.quadraticCurveTo(VIEW_W * 0.58, VIEW_H * 0.7, VIEW_W * 0.66, VIEW_H);
  ctx.closePath();
  ctx.fill();
  // Prop discs at the frame edges.
  for (const side of [0, 1]) {
    const px = side === 0 ? 58 : VIEW_W - 58;
    const py = VIEW_H * 0.56;
    ctx.fillStyle = 'rgba(240,230,220,0.1)';
    ctx.beginPath();
    ctx.ellipse(px, py, 92, 150, 0, 0, Math.PI * 2);
    ctx.fill();
    const spin = time * (16 + plane.throttle * 44) * (side === 0 ? 1 : -1);
    ctx.strokeStyle = 'rgba(40,26,20,0.5)';
    ctx.lineWidth = 7;
    for (let b = 0; b < 3; b++) {
      const a = spin + (b * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * 86, py + Math.sin(a) * 144);
      ctx.stroke();
    }
    ctx.fillStyle = '#3a241a';
    ctx.beginPath();
    ctx.ellipse(px, py + 118, 52, 66, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Window pillars and roof.
  ctx.fillStyle = '#241612';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(150, 0);
  ctx.lineTo(66, VIEW_H * 0.72);
  ctx.lineTo(0, VIEW_H * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_W, 0);
  ctx.lineTo(VIEW_W - 150, 0);
  ctx.lineTo(VIEW_W - 66, VIEW_H * 0.72);
  ctx.lineTo(VIEW_W, VIEW_H * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, VIEW_W, 34);
  ctx.fillStyle = 'rgba(255,179,71,0.16)';
  ctx.fillRect(0, 34, VIEW_W, 3);
  // Centre pillar with compass card.
  ctx.fillStyle = '#241612';
  ctx.fillRect(VIEW_W / 2 - 7, 34, 14, 74);
  // Yoke, turning with bank input.
  const yokeX = VIEW_W / 2;
  const yokeY = VIEW_H - 96;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(-plane.bank * 0.55);
  ctx.strokeStyle = '#17100c';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(0, 16, 62, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(0, 66);
  ctx.stroke();
  ctx.fillStyle = '#8a6a3a';
  ctx.beginPath();
  ctx.arc(0, 14, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Throttle quadrant.
  const qx = VIEW_W / 2 + 330;
  const qy = VIEW_H - 118;
  ctx.fillStyle = '#1c120e';
  roundShape(ctx, qx, qy, 96, 104, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const lx = qx + 28 + i * 40;
    ctx.strokeStyle = '#0e0906';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(lx, qy + 88);
    ctx.lineTo(lx, qy + 18);
    ctx.stroke();
    const knobY = qy + 88 - plane.throttle * 64;
    ctx.fillStyle = i === 0 ? '#ffd23e' : '#ff8c42';
    ctx.beginPath();
    ctx.arc(lx, knobY, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c9a87a';
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', qx + 48, qy + 100);
  ctx.restore();
}

// Ash grit streaking past the canopy when inside a plume.
export function drawAshStreaks(ctx, ash, time, speed) {
  if (ash < 0.08) return;
  ctx.save();
  ctx.strokeStyle = `rgba(220,190,170,${0.12 + ash * 0.4})`;
  ctx.lineWidth = 1.6;
  const count = Math.floor(ash * 90);
  for (let i = 0; i < count; i++) {
    const seed = i * 97.31;
    const x = ((seed * 13.7 + time * (320 + speed * 6)) % (VIEW_W + 160)) - 80;
    const y = (seed * 7.9) % VIEW_H;
    const len = 14 + ash * 46;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + len * 0.14);
    ctx.stroke();
  }
  // Murk closing in at the edges.
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
  grad.addColorStop(0, 'rgba(58,42,44,0)');
  grad.addColorStop(1, `rgba(58,42,44,${ash * 0.62})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}


// Captain Vessa Marr's rival ash-runner, projected in the world: teal wing,
// cream fuselage, blinking beacon, callsign label when she is close. She
// flies her own circuit (game-modes.js) and crosses your sky uninvited.
export function drawRivalAircraft(ctx, cam, rival, time, project, transponder) {
  if (!rival) return;
  const p = project(cam, rival.x, rival.y, rival.alt);
  if (!p || p.dist > 9000) return;
  const s = clamp(p.scale * 30, 3, 120);
  // Relative bearing decides the silhouette: side view crossing, rear view away.
  let rel = rival.heading - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const side = Math.abs(Math.sin(rel));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-rival.bank * 0.7);
  // Wing.
  ctx.fillStyle = '#14666e';
  ctx.beginPath();
  ctx.moveTo(-s * (0.55 + side * 0.75), 0);
  ctx.lineTo(-s * 0.18, -s * 0.14);
  ctx.lineTo(s * 0.18, -s * 0.14);
  ctx.lineTo(s * (0.55 + side * 0.75), 0);
  ctx.lineTo(s * 0.3, s * 0.12);
  ctx.lineTo(-s * 0.3, s * 0.12);
  ctx.closePath();
  ctx.fill();
  // Fuselage, nose toward her heading's screen direction.
  const nose = Math.sin(rel) >= 0 ? 1 : -1;
  ctx.fillStyle = '#f2e3c8';
  ctx.beginPath();
  ctx.ellipse(nose * s * side * 0.34, -s * 0.02, s * (0.2 + side * 0.5), s * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c22e12';
  ctx.fillRect(-s * (0.2 + side * 0.5), -s * 0.05, s * (0.4 + side * 1.0), s * 0.07);
  // Twin nacelles + prop discs.
  for (const sideSign of [-1, 1]) {
    const nx = sideSign * s * (0.34 + side * 0.3);
    ctx.fillStyle = '#2a3238';
    ctx.beginPath();
    ctx.ellipse(nx, s * 0.03, s * 0.11, s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,230,210,0.5)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    ctx.ellipse(nx, s * 0.03, s * 0.2, s * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Tail + blinking beacon.
  ctx.fillStyle = '#14666e';
  ctx.beginPath();
  ctx.moveTo(-nose * s * side * 0.62, -s * 0.04);
  ctx.lineTo(-nose * s * side * 0.85, -s * 0.34);
  ctx.lineTo(-nose * s * side * 0.5, -s * 0.3);
  ctx.closePath();
  ctx.fill();
  if (Math.sin(time * 5.2) > 0.2) {
    ctx.fillStyle = '#ff5a4a';
    ctx.shadowColor = 'rgba(255,90,74,0.9)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, -s * 0.22, Math.max(1.6, s * 0.06), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  if (p.dist < 4200 || transponder) {
    ctx.save();
    ctx.font = '700 13px Georgia, serif';
    const label = rival.callsign + ' · ' + rival.name;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(16,34,38,0.85)';
    ctx.strokeStyle = 'rgba(62,198,184,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.rect(p.x - w / 2, p.y - s - 34, w, 23);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b8fff4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y - s - 22);
    ctx.restore();
  }
}

export function clamp01(v) {
  return clamp(v, 0, 1);
}
