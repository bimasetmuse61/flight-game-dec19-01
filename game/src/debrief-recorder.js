// The flight recorder and the debrief. Every sortie is sampled once a second —
// position, altitude, speed, ash, heat — and the debrief draws the trace over
// the chain, grades the landing, lists what bent and why, and pays the marks.

import { clamp, formatClock } from './config.js';
import { SURFACES, surfaceStatus, overallHealth } from './damage-surfaces.js';

export class FlightRecorder {
  constructor() {
    this.reset();
  }
  reset() {
    this.samples = [];
    this.events = [];
    this.lastSample = -1;
    this.maxAlt = 0;
    this.maxSpeed = 0;
    this.minFuel = Infinity;
    this.ashSeconds = 0;
    this.thermalGain = 0;
  }
  sample(plane, time, dt) {
    if (plane.ash > 0.3) this.ashSeconds += dt;
    if (plane.thermal > 1.5 && plane.throttle < 0.35 && plane.verticalSpeed > 0) {
      this.thermalGain += plane.verticalSpeed * dt;
    }
    this.maxAlt = Math.max(this.maxAlt, plane.alt);
    this.maxSpeed = Math.max(this.maxSpeed, plane.speed);
    this.minFuel = Math.min(this.minFuel, plane.fuel);
    if (time - this.lastSample >= 1) {
      this.lastSample = time;
      this.samples.push({
        t: time,
        x: plane.x,
        y: plane.y,
        alt: plane.alt,
        speed: plane.speed,
        ash: plane.ash,
        heat: plane.engineHeat,
      });
      if (this.samples.length > 1800) this.samples.shift();
    }
  }
  note(time, text) {
    this.events.push({ t: time, text });
  }
}

// Score a finished sortie into marks and a one-line verdict.
export function scoreSortie({ objectivesDone, objectivesTotal, landing, elapsed, parTime, damage, diverted, pushed, timed, freshSkyMarks, gateMarks, scoreMul }) {
  const lines = [];
  let marks = 0;
  const completion = objectivesTotal ? objectivesDone / objectivesTotal : 0;
  const objectiveMarks = Math.round(420 * completion);
  marks += objectiveMarks;
  lines.push(['Objectives ' + objectivesDone + '/' + objectivesTotal, objectiveMarks]);
  if (landing) {
    const landingMarks = Math.round(240 * landing.score);
    marks += landingMarks;
    lines.push(['Landing: ' + landing.grade, landingMarks]);
  }
  if (elapsed <= parTime && completion >= 1) {
    const timeBonus = Math.round(clamp((parTime - elapsed) / parTime, 0, 1) * (timed ? 320 : 160));
    marks += timeBonus;
    lines.push([timed ? 'Medevac clock beaten' : 'Inside par time', timeBonus]);
  }
  if (pushed) {
    marks += 300;
    lines.push(['Pushed through the front', 300]);
  }
  if (diverted) {
    marks += 150;
    lines.push(['Diverted and lived', 150]);
  }
  const health = overallHealth(damage);
  if (health >= 99) {
    marks += 140;
    lines.push(['Brought her home unbent', 140]);
  } else if (health < 55) {
    const penalty = -Math.round((55 - health) * 3);
    marks += penalty;
    lines.push(['Airframe abuse', penalty]);
  }
  if (freshSkyMarks) {
    marks += freshSkyMarks;
    lines.push(['Caldera Memory fresh-sky bonuses', freshSkyMarks]);
  }
  if (gateMarks) {
    marks += gateMarks;
    lines.push(['Plume gates threaded', gateMarks]);
  }
  if (scoreMul && scoreMul !== 1) {
    const scaled = Math.round(marks * scoreMul);
    lines.push(['Difficulty multiplier ×' + scoreMul, scaled - marks]);
    marks = scaled;
  }
  marks = Math.max(0, marks);
  let verdict;
  if (completion >= 1 && landing && landing.score >= 0.95) verdict = 'A sortie they will tell stories about in the hangar.';
  else if (completion >= 1) verdict = 'Job done, chain kept. The villages send thanks.';
  else if (completion >= 0.6) verdict = 'Most of the job done. The ash took its share.';
  else if (completion > 0) verdict = 'A hard day over the calderas. Fly it again.';
  else verdict = 'Nothing delivered — but the recorder remembers, and so will you.';
  return { marks, lines, verdict, completion };
}

export function debriefLines(sortie, result, landing, damage, recorder, elapsed, fuelLeft) {
  const lines = [];
  lines.push(sortie.title + ' — ' + sortie.kind);
  lines.push('Flight time ' + formatClock(elapsed) + ' · par ' + formatClock(sortie.parTime) +
    ' · fuel remaining ' + Math.round(fuelLeft) + ' L');
  lines.push('Highest ' + Math.round(recorder.maxAlt).toLocaleString('en-US') + ' m · fastest ' +
    Math.round(recorder.maxSpeed * 1.94384) + ' kt · ash time ' + Math.round(recorder.ashSeconds) + ' s');
  if (landing) lines.push('Touchdown: ' + landing.word + ' — ' + landing.reason);
  for (const s of SURFACES) {
    const status = surfaceStatus(damage[s.id]);
    if (damage[s.id] < 99) lines.push(s.name + ': ' + Math.round(damage[s.id]) + '% (' + status.word + ')');
  }
  for (const e of damage.events.slice(-4)) {
    lines.push('  ' + formatClock(e.time) + ' — ' + e.cause + ' (-' + e.amount + '%)');
  }
  lines.push(result.verdict);
  return lines;
}

// Draw the recorder trace: altitude ribbon over time, ash shading, events.
export function drawRecorderTrace(ctx, recorder, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,10,0.85)';
  ctx.strokeStyle = 'rgba(255,179,71,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c9a87a';
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('FLIGHT RECORDER — altitude trace, ash shaded', x + 12, y + 20);
  const samples = recorder.samples;
  if (samples.length < 2) {
    ctx.fillStyle = '#ffe8c4';
    ctx.fillText('No trace recorded.', x + 12, y + 48);
    ctx.restore();
    return;
  }
  const tMax = Math.max(30, samples[samples.length - 1].t);
  const altMax = Math.max(600, recorder.maxAlt * 1.12);
  const plotX = x + 14;
  const plotY = y + 30;
  const plotW = w - 28;
  const plotH = h - 48;
  // Ash shading columns.
  for (const s of samples) {
    if (s.ash < 0.25) continue;
    const sx = plotX + (s.t / tMax) * plotW;
    ctx.fillStyle = `rgba(255,110,60,${s.ash * 0.34})`;
    ctx.fillRect(sx, plotY, Math.max(2, plotW / samples.length), plotH);
  }
  // Altitude ribbon.
  ctx.beginPath();
  samples.forEach((s, i) => {
    const sx = plotX + (s.t / tMax) * plotW;
    const sy = plotY + plotH - (s.alt / altMax) * plotH;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.lineTo(plotX, plotY + plotH);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,170,70,0.16)';
  ctx.fill();
  // Speed trace.
  ctx.beginPath();
  samples.forEach((s, i) => {
    const sx = plotX + (s.t / tMax) * plotW;
    const sy = plotY + plotH - clamp(s.speed / 110, 0, 1) * plotH;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.strokeStyle = 'rgba(62,198,184,0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('— altitude', plotX + 6, plotY + 16);
  ctx.fillStyle = '#3ec6b8';
  ctx.fillText('— speed', plotX + 92, plotY + 16);
  ctx.fillStyle = '#c9a87a';
  ctx.textAlign = 'right';
  ctx.fillText(formatClock(tMax), plotX + plotW, plotY + plotH + 15);
  ctx.restore();
}
