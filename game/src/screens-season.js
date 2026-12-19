// Screens between the flying: the season map over the chain (18 sorties, mode
// and difficulty selectors), the briefing with its fuel planner, the 24-refit
// hangar, the 36-feat wall, and the debrief with its Caldera Memory ledger.
// Each draw registers its buttons so clicks land where the paint is.

import { VIEW_W, VIEW_H, PALETTE, WORLD_HALF, clamp, formatClock, KEYS_HELP } from './config.js';
import { SORTIES, planFuel } from './missions-season.js';
import { REFITS, FEATS, careerRank } from './refits-hangar.js';
import { MODES, DIFFICULTIES, modeById, difficultyById } from './game-modes.js';
import { FIELDS, VILLAGES, VOLCANOES } from './terrain-volcano.js';
import { getMinimapCanvas } from './render-terrain.js';
import { drawButton, roundRect } from './input-controls.js';
import { drawRecorderTrace } from './debrief-recorder.js';
import { repairBill } from './damage-surfaces.js';

function backdrop(ctx, title, subtitle) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#2b1030');
  grad.addColorStop(0.55, '#5c1e33');
  grad.addColorStop(1, '#8a3418');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Ember motes drifting up.
  ctx.fillStyle = 'rgba(255,180,90,0.5)';
  for (let i = 0; i < 46; i++) {
    const x = (i * 173.3) % VIEW_W;
    const y = VIEW_H - ((i * 97.7) % VIEW_H);
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 40px Georgia, serif';
  ctx.fillText(title, 44, 62);
  if (subtitle) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 17px Georgia, serif';
    ctx.fillText(subtitle, 46, 92);
  }
  ctx.fillStyle = 'rgba(255,179,71,0.7)';
  ctx.fillRect(44, 104, VIEW_W - 88, 2);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

// Title + season map: the chain, eighteen sorties, mode + difficulty, career.
export function drawSeasonMap(ctx, state, buttons, mouse) {
  backdrop(ctx, 'EMBERLINE', 'Caldera Memory: the mountains remember your line — 18 sorties, 24 refits, 36 feats, 108 plume gates, 28 thermals');
  const career = state.career;
  // Map panel.
  const mapX = 44;
  const mapY = 126;
  const mapS = 420;
  ctx.fillStyle = 'rgba(20,12,10,0.72)';
  roundRect(ctx, mapX - 10, mapY - 10, mapS + 20, mapS + 20, 14);
  ctx.fill();
  ctx.drawImage(getMinimapCanvas(), mapX, mapY, mapS, mapS);
  ctx.strokeStyle = 'rgba(255,179,71,0.6)';
  ctx.strokeRect(mapX, mapY, mapS, mapS);
  const toMap = (wx, wy) => [
    mapX + ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * mapS,
    mapY + (1 - (wy + WORLD_HALF) / (WORLD_HALF * 2)) * mapS,
  ];
  for (const v of VOLCANOES) {
    const [mx, my] = toMap(v.x, v.y);
    ctx.fillStyle = 'rgba(255,240,220,0.92)';
    ctx.font = '700 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(v.name, mx, my - 12);
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath();
    ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of FIELDS) {
    const [mx, my] = toMap(f.x, f.y);
    ctx.fillStyle = f.kind === 'rim' ? '#ffd23e' : '#3ec6b8';
    ctx.beginPath();
    ctx.arc(mx, my, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,8,0.85)';
    ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('● rim strip   ● lagoon pontoons   ● volcano', mapX, mapY + mapS + 34);

  // Sortie list.
  const listX = 616;
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 21px Georgia, serif';
  ctx.fillText('THE SEASON — pick a sortie', listX, 142);
  SORTIES.forEach((sortie, i) => {
    const y = 154 + i * 27;
    const unlocked = i <= career.unlockedSortie;
    const done = career.bestGrades[sortie.id];
    const selected = state.selectedSortie === i;
    const b = buttons.add('sortie:' + i, listX, y, 616, 24, '', { disabled: !unlocked });
    ctx.fillStyle = selected ? 'rgba(255,140,66,0.9)' : unlocked ? 'rgba(36,22,18,0.82)' : 'rgba(40,30,28,0.55)';
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,179,71,0.4)';
    ctx.lineWidth = selected ? 2.2 : 1.2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = selected ? '#2a1408' : unlocked ? PALETTE.hudText : '#8a7458';
    ctx.font = '700 14px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText((i + 1) + '. ' + sortie.title, listX + 12, y + 17);
    ctx.textAlign = 'right';
    ctx.font = '600 12px Georgia, serif';
    ctx.fillText(unlocked ? sortie.kind + (sortie.light ? ' · ' + sortie.light : '') + (done ? '  ✓ ' + done : '') : 'locked', listX + 602, y + 17);
  });

  // Career strip + actions.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(careerRank(career) + '  ·  ◆ ' + career.marks + ' ember marks  ·  ' +
    career.sortiesDone + '/18 sorties  ·  ' + career.featsEarned.length + '/36 feats  ·  ' +
    (career.gatesThreaded || 0) + '/108 gates', 44, VIEW_H - 116);
  // Mode + difficulty selectors: Season / Endless Eruption / Time Trial /
  // Free Flight, and Lagoon Calm / Ash-Runner / Caldera Wrath.
  const mode = modeById(state.mode);
  const difficulty = difficultyById(state.difficulty);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 13.5px Georgia, serif';
  ctx.fillText(mode.blurb + '  ' + difficulty.blurb, 44, VIEW_H - 92);
  const modeBtn = buttons.add('cycle-mode', 44, VIEW_H - 82, 400, 34,
    'MODE: ' + mode.name.toUpperCase() + '  ▸', { fontSize: 16 });
  const diffBtn = buttons.add('cycle-difficulty', 458, VIEW_H - 82, 400, 34,
    'DIFFICULTY: ' + difficulty.name.toUpperCase() + '  ▸', { fontSize: 16 });
  drawButton(ctx, modeBtn, mouse);
  drawButton(ctx, diffBtn, mouse);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('Endless · Trial · Free Flight in MODE ▸', 872, VIEW_H - 68);
  ctx.fillText('Calm · Ash-Runner · Wrath in DIFFICULTY ▸', 872, VIEW_H - 50);
  const fly = buttons.add('briefing', 44, VIEW_H - 40, 300, 34, mode.id === 'season' ? 'BRIEFING →' : 'FLY ' + mode.name.toUpperCase() + ' →', { primary: true, fontSize: 17 });
  const hangar = buttons.add('hangar', 358, VIEW_H - 40, 260, 34, 'REFIT HANGAR (24)', { fontSize: 17 });
  const help = buttons.add('help', 632, VIEW_H - 40, 220, 34, 'HOW TO FLY', { fontSize: 17 });
  drawButton(ctx, fly, mouse);
  drawButton(ctx, hangar, mouse);
  drawButton(ctx, help, mouse);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('W/S pitch · A/D bank · Shift/Ctrl throttle · Space drop/winch/shutter · C camera', 866, VIEW_H - 18);
}

// Briefing: the job, the weather, the fuel planner, the loadout.
export function drawBriefing(ctx, state, buttons, mouse) {
  const sortie = state.previewSortie || SORTIES[state.selectedSortie];
  backdrop(ctx, sortie.title, (state.mode === 'season' ? 'Sortie ' + (state.selectedSortie + 1) + ' of 18' : modeById(state.mode).name) + ' — ' + sortie.kind + ' · ' + (sortie.light || 'dusk') + ' · ' + difficultyById(state.difficulty).name);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 19px Georgia, serif';
  let y = wrapText(ctx, sortie.briefing, 48, 150, 700, 27);
  y += 12;
  ctx.font = '800 18px Georgia, serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('OBJECTIVES', 48, y);
  y += 28;
  ctx.font = '600 17px Georgia, serif';
  ctx.fillStyle = PALETTE.hudText;
  sortie.objectives.forEach((o, i) => {
    ctx.fillText((i + 1) + '.  ' + o.label, 66, y);
    y += 26;
  });
  y += 10;
  const w = sortie.weather;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 16px Georgia, serif';
  const windDeg = Math.round((w.windDir * 180) / Math.PI) % 360;
  ctx.fillText('Wind ' + String(windDeg).padStart(3, '0') + '° at ' + w.windSpeed + ' m/s · gusts ' +
    (w.gust > 1.2 ? 'severe' : w.gust > 0.8 ? 'fresh' : 'gentle') + ' · ash ' +
    (w.ash >= 0.9 ? 'thick — filters advised' : w.ash > 0.55 ? 'moderate' : 'thin'), 48, y);
  y += 26;
  ctx.fillText('Par time ' + formatClock(sortie.parTime) + (sortie.timed ? ' — the clock pays' : '') +
    (sortie.pods ? ' · supply pods aboard: ' + (sortie.pods + state.effects.extraPods) : ''), 48, y);
  y += 26;
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 15.5px Georgia, serif';
  y = wrapText(ctx, 'Caldera Memory: repeat a thermal or route and that mountain thickens its ash and leans its plume across your line. Vary the route for fresh-sky marks.', 48, y, 700, 21);
  if (sortie.front) {
    y += 30;
    ctx.fillStyle = '#ff8a5e';
    ctx.font = '700 17px Georgia, serif';
    ctx.fillText('⚠ Eruption front: a field will close mid-sortie. Divert or push — your call, pilot.', 48, y);
  }

  // Fuel planner panel.
  const plan = planFuel(sortie, state.effects);
  const px = 800;
  const py = 132;
  ctx.fillStyle = 'rgba(20,12,10,0.8)';
  ctx.strokeStyle = 'rgba(255,179,71,0.6)';
  roundRect(ctx, px, py, 436, 330, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 20px Georgia, serif';
  ctx.fillText('FUEL PLANNER', px + 24, py + 38);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 17px Georgia, serif';
  const rows = [
    ['Route through objectives', plan.routeKm.toFixed(1) + ' km'],
    ['Expected airborne time', plan.minutes.toFixed(0) + ' min'],
    ['Trip fuel at cruise', Math.round(plan.tripLitres) + ' L'],
    ['Reserve (divert + hold)', plan.reserveLitres + ' L'],
    ['Recommended uplift', plan.recommended + ' L'],
    ['Tank capacity', (420 + state.effects.fuelCapacityBonus) + ' L'],
  ];
  rows.forEach(([label, value], i) => {
    const ry = py + 78 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(label, px + 24, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '700 17px Georgia, serif';
    ctx.fillText(value, px + 412, ry);
    ctx.font = '600 17px Georgia, serif';
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = plan.tight ? '#ff8a5e' : '#7ee787';
  ctx.font = '700 15.5px Georgia, serif';
  wrapText(ctx, plan.tight
    ? 'Tight. Long-range tanks or lean mixture would ease this leg.'
    : 'Comfortable. The planner assumes ash detours and one go-around.', px + 24, py + 292, 390, 21);

  // Fuel choice buttons.
  const choices = [
    ['fuel:light', 'LIGHT ' + Math.max(140, plan.recommended - 110) + ' L'],
    ['fuel:plan', 'PLANNED ' + plan.recommended + ' L'],
    ['fuel:full', 'FULL ' + (420 + state.effects.fuelCapacityBonus) + ' L'],
  ];
  choices.forEach(([id, label], i) => {
    const b = buttons.add(id, px + i * 148, py + 348, 140, 44, label, {
      primary: state.fuelChoice === id,
      fontSize: 15,
    });
    drawButton(ctx, b, mouse);
  });

  const launch = buttons.add('launch', 48, VIEW_H - 74, 360, 54, '▶  LAUNCH SORTIE', { primary: true, fontSize: 21 });
  const back = buttons.add('map', 428, VIEW_H - 74, 220, 54, '← SEASON MAP', { fontSize: 18 });
  drawButton(ctx, launch, mouse);
  drawButton(ctx, back, mouse);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 14.5px Georgia, serif';
  ctx.fillText('Takeoff: Shift for throttle, S to rotate at 70 kt, G gear up, F flaps.', 672, VIEW_H - 42);
}

// Hangar: twenty-four refits, repair bill, feats wall, career log.
export function drawHangar(ctx, state, buttons, mouse) {
  backdrop(ctx, 'REFIT HANGAR', '24 refits. Spend ember marks — every refit changes how she flies, none is decoration.');
  const career = state.career;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 21px Georgia, serif';
  ctx.fillText('◆ ' + career.marks + ' ember marks', 48, 140);
  const bill = repairBill(state.damage);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 16px Georgia, serif';
  ctx.fillText(bill > 0 ? 'Airframe repair bill: ' + bill + ' marks (flying bent is allowed, and felt)' : 'Airframe sound.', 330, 140);
  if (bill > 0) {
    const b = buttons.add('repair', 900, 112, 220, 42, 'REPAIR ALL', { fontSize: 16 });
    drawButton(ctx, b, mouse);
  }

  REFITS.forEach((refit, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 48 + col * 414;
    const y = 156 + row * 57;
    const owned = career.refitsOwned.includes(refit.id);
    const afford = career.marks >= refit.cost;
    const b = buttons.add('refit:' + refit.id, x, y, 398, 51, '', { disabled: owned || !afford });
    ctx.fillStyle = owned ? 'rgba(46,74,44,0.85)' : afford ? 'rgba(36,22,18,0.88)' : 'rgba(40,30,28,0.6)';
    ctx.strokeStyle = owned ? '#7ee787' : 'rgba(255,179,71,0.45)';
    ctx.lineWidth = 1.3;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = owned ? '#b8ffc0' : PALETTE.hudText;
    ctx.font = '700 15px Georgia, serif';
    ctx.fillText(refit.name, x + 12, y + 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? '#7ee787' : afford ? '#ffd23e' : '#8a7458';
    ctx.fillText(owned ? 'FITTED ✓' : '◆ ' + refit.cost, x + 386, y + 20);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 11.5px Georgia, serif';
    wrapText(ctx, refit.blurb, x + 12, y + 37, 376, 13);
  });

  const back = buttons.add('map', 48, VIEW_H - 62, 260, 48, '← SEASON MAP', { fontSize: 18 });
  const feats = buttons.add('feats', 328, VIEW_H - 62, 300, 48, 'FEATS + CAREER LOG', { fontSize: 18 });
  drawButton(ctx, back, mouse);
  drawButton(ctx, feats, mouse);
  if (state.hangarMessage) {
    ctx.fillStyle = '#7ee787';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(state.hangarMessage, 660, VIEW_H - 32);
  }
}

// Feats wall + career log.
export function drawFeats(ctx, state, buttons, mouse) {
  backdrop(ctx, 'FEATS + CAREER LOG', careerRank(state.career) + ' — ' + state.career.featsEarned.length + ' of 36 feats pinned to the wall');
  FEATS.forEach((feat, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 40 + col * 408;
    const y = 126 + row * 40;
    const earned = state.career.featsEarned.includes(feat.id);
    ctx.fillStyle = earned ? 'rgba(46,74,44,0.8)' : 'rgba(36,22,18,0.7)';
    ctx.strokeStyle = earned ? '#7ee787' : 'rgba(255,179,71,0.3)';
    roundRect(ctx, x, y, 396, 35, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = earned ? '#ffd23e' : '#8a7458';
    ctx.font = '800 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(earned ? '★' : '☆', x + 10, y + 23);
    ctx.fillStyle = earned ? PALETTE.hudText : '#b89a78';
    ctx.font = '700 13.5px Georgia, serif';
    ctx.fillText(feat.name, x + 34, y + 16);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 10.5px Georgia, serif';
    ctx.fillText(feat.blurb.length > 58 ? feat.blurb.slice(0, 57) + '…' : feat.blurb, x + 34, y + 30);
  });
  const back = buttons.add('hangar', 48, VIEW_H - 62, 280, 48, '← REFIT HANGAR', { fontSize: 18 });
  const map = buttons.add('map', 348, VIEW_H - 62, 260, 48, 'SEASON MAP', { fontSize: 18 });
  drawButton(ctx, back, mouse);
  drawButton(ctx, map, mouse);
  const c = state.career;
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 15.5px Georgia, serif';
  ctx.fillText('Career: ' + c.rings + ' rings · ' + c.winches + ' winches · ' + c.podsOnTarget + ' pods on target · ' +
    c.greasers + ' greasers · ' + c.crashes + ' crashes · ' + Math.round(c.flightSeconds / 60) + ' min flown', 640, VIEW_H - 32);
}

// Debrief after a sortie.
export function drawDebrief(ctx, state, buttons, mouse) {
  const d = state.debrief;
  backdrop(ctx, 'DEBRIEF', d ? d.sortie.title : '');
  if (!d) return;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 17.5px Georgia, serif';
  let y = 152;
  for (const line of d.lines) {
    if (ctx.measureText(line).width > 472) {
      y = wrapText(ctx, line, 52, y, 472, 23);
    } else {
      ctx.fillText(line, 52, y);
      y += 27;
    }
  }
  y += 8;
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 19px Georgia, serif';
  ctx.fillText('EMBER MARKS', 52, y);
  y += 30;
  ctx.font = '600 16.5px Georgia, serif';
  for (const [label, value] of d.result.lines) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(label, 70, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = value >= 0 ? '#7ee787' : '#ff8a5e';
    ctx.fillText((value >= 0 ? '+' : '') + value, 470, y);
    ctx.textAlign = 'left';
    y += 25;
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 20px Georgia, serif';
  ctx.fillText('Total  ◆ ' + d.result.marks, 70, y + 6);
  if (d.newFeats && d.newFeats.length) {
    y += 44;
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 16.5px Georgia, serif';
    for (const feat of d.newFeats) {
      ctx.fillText('★ New feat: ' + feat.name + ' (+100)', 52, y);
      y += 25;
    }
  }
  drawRecorderTrace(ctx, d.recorder, 560, 132, 672, 252);
  drawMemoryLedger(ctx, d, 560, 398, 672);
  // Landing grade stamp.
  if (d.landing) {
    ctx.save();
    ctx.translate(408, 552);
    ctx.rotate(-0.09);
    ctx.strokeStyle = d.landing.score >= 0.7 ? '#7ee787' : d.landing.score >= 0.35 ? '#ffb347' : '#ff5a4a';
    ctx.lineWidth = 3.4;
    roundRect(ctx, -124, -29, 248, 58, 12);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = '800 29px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.landing.word, 0, 10);
    ctx.restore();
  }
  const again = buttons.add('briefing', 52, VIEW_H - 74, 300, 54, 'FLY IT AGAIN', { fontSize: 19 });
  const next = buttons.add('next-sortie', 372, VIEW_H - 74, 320, 54, 'NEXT SORTIE →', { primary: true, fontSize: 19 });
  const hangar = buttons.add('hangar', 712, VIEW_H - 74, 280, 54, 'REFIT HANGAR', { fontSize: 19 });
  const map = buttons.add('map', 1012, VIEW_H - 74, 220, 54, 'SEASON MAP', { fontSize: 19 });
  drawButton(ctx, again, mouse);
  drawButton(ctx, next, mouse);
  drawButton(ctx, hangar, mouse);
  drawButton(ctx, map, mouse);
}


// Caldera Memory ledger in the debrief: one row per volcano — visits, thermal
// and route habits, repeats punished, fresh-sky earned, and its mood now.
function drawMemoryLedger(ctx, d, x, y, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,10,0.85)';
  ctx.strokeStyle = 'rgba(255,179,71,0.55)';
  ctx.lineWidth = 1.3;
  roundRect(ctx, x, y, w, 212, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb347';
  ctx.font = '800 15px Georgia, serif';
  ctx.fillText('CALDERA MEMORY LEDGER — what the mountains learned', x + 14, y + 24);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 11.5px Georgia, serif';
  const cols = [14, 178, 252, 330, 420, 500];
  ['VOLCANO', 'VISITS', 'THERMALS', 'ROUTES', 'REP / FRESH', 'MOOD'].forEach((h, i) => {
    ctx.fillText(h, x + cols[i], y + 44);
  });
  const rows = d.memoryLedger || [];
  rows.forEach((row, i) => {
    const ry = y + 64 + i * 18.5;
    ctx.fillStyle = i % 2 ? 'rgba(255,232,196,0.05)' : 'rgba(0,0,0,0)';
    ctx.fillRect(x + 8, ry - 13, w - 16, 17);
    ctx.font = '700 12.5px Georgia, serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(row.name, x + cols[0], ry);
    ctx.font = '600 12.5px Georgia, serif';
    ctx.fillText(String(row.visits), x + cols[1], ry);
    ctx.fillText(String(row.thermalUses), x + cols[2], ry);
    ctx.fillText(String(row.routeUses), x + cols[3], ry);
    ctx.fillText(row.repeats + ' / ' + row.freshSky, x + cols[4], ry);
    // Familiarity bar + mood word.
    ctx.fillStyle = 'rgba(255,232,196,0.16)';
    roundRect(ctx, x + cols[5], ry - 10, 74, 9, 4);
    ctx.fill();
    if (row.familiarity > 0.02) {
      ctx.fillStyle = row.familiarity > 0.55 ? '#ff5a4a' : row.familiarity > 0.25 ? '#ffb347' : '#7ee787';
      roundRect(ctx, x + cols[5], ry - 10, 74 * row.familiarity, 9, 4);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'italic 600 11.5px Georgia, serif';
    ctx.fillText(row.mood, x + cols[5] + 82, ry);
  });
  if (d.memorySummary) {
    ctx.fillStyle = '#7ee787';
    ctx.font = '700 12px Georgia, serif';
    wrapText(ctx, d.memorySummary, x + 14, y + 64 + rows.length * 18.5 + 4, w - 28, 15);
  }
  ctx.restore();
}

export function drawHelp(ctx, state, buttons, mouse) {
  backdrop(ctx, 'HOW TO FLY', 'The Cinder Moth is a heavy twin. She rewards discipline and forgives honesty.');
  ctx.textAlign = 'left';
  let y = 156;
  for (const [key, what] of KEYS_HELP) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 16.5px Georgia, serif';
    ctx.fillText(key, 64, y);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '600 16.5px Georgia, serif';
    ctx.fillText(what, 330, y);
    y += 31;
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 16px Georgia, serif';
  y += 8;
  y = wrapText(ctx, 'Takeoff: full throttle, rotate gently at 70 kt, gear up, flaps up at 200 m. ' +
    'Landing: flaps landing, gear down, 75 kt over the fence, crab into crosswind and kick straight with rudder. ' +
    'Pods fall with your speed — drop early. Winches want a slow hover. Ash eats engines; the 28 lava thermal columns give altitude back. ' +
    'Caldera Memory: repeat a thermal or route and that mountain thickens its ash, leans its plume across your line and lets the thermal go stale; vary the route for fresh-sky marks. ' +
    'Thread the 108 plume gates, pick Season, Endless Eruption, Time Trial or Free Flight on the map, and mind Captain Vessa — she flies the same thermals. ' +
    'When the front closes a field, diverting pays less than pushing through, and crashing pays nothing.', 64, y, 1150, 24);
  const back = buttons.add('map', 64, VIEW_H - 74, 280, 54, '← SEASON MAP', { primary: true, fontSize: 19 });
  drawButton(ctx, back, mouse);
}

export function drawPause(ctx, state, buttons, mouse) {
  ctx.fillStyle = 'rgba(16,8,10,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 240);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText('The ash waits for no one — except now.', VIEW_W / 2, 276);
  const resume = buttons.add('resume', VIEW_W / 2 - 170, 320, 340, 54, 'RESUME FLIGHT', { primary: true, fontSize: 20 });
  const restart = buttons.add('restart-sortie', VIEW_W / 2 - 170, 392, 340, 54, 'RESTART SORTIE', { fontSize: 20 });
  const quit = buttons.add('quit-sortie', VIEW_W / 2 - 170, 464, 340, 54, 'ABANDON TO MAP', { fontSize: 20 });
  drawButton(ctx, resume, mouse);
  drawButton(ctx, restart, mouse);
  drawButton(ctx, quit, mouse);
}

export function villageCount() {
  return VILLAGES.length;
}

export function clamp01(v) {
  return clamp(v, 0, 1);
}
