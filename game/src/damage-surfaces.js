// Per-surface damage. Five surfaces — left wing, right wing, engine, gear and
// pontoons, flaps — each with its own health and its own way of ruining your
// day when bent. A bent left wing rolls you left; a sick engine loses power
// and overheats; crushed pontoons drag in the lagoon; jammed flaps land fast.

import { clamp } from './config.js';

export const SURFACES = [
  { id: 'wingL', name: 'Left wing', short: 'L WING' },
  { id: 'wingR', name: 'Right wing', short: 'R WING' },
  { id: 'engine', name: 'Engine', short: 'ENGINE' },
  { id: 'gear', name: 'Gear / pontoons', short: 'GEAR' },
  { id: 'flaps', name: 'Flaps', short: 'FLAPS' },
];

export function freshDamage() {
  return { wingL: 100, wingR: 100, engine: 100, gear: 100, flaps: 100, events: [] };
}

export function damageSurface(damage, surfaceId, amount, cause, time) {
  if (amount <= 0) return 0;
  const before = damage[surfaceId];
  damage[surfaceId] = clamp(before - amount, 0, 100);
  const dealt = before - damage[surfaceId];
  if (dealt >= 4) {
    damage.events.push({ surfaceId, amount: Math.round(dealt), cause, time });
  }
  return dealt;
}

export function worstSurface(damage) {
  let worst = SURFACES[0];
  for (const s of SURFACES) {
    if (damage[s.id] < damage[worst.id]) worst = s;
  }
  return worst;
}

export function overallHealth(damage) {
  let sum = 0;
  for (const s of SURFACES) sum += damage[s.id];
  return sum / SURFACES.length;
}

export function isClean(damage) {
  return SURFACES.every((s) => damage[s.id] >= 99);
}

// How the damage bends the flying. The flight model multiplies these in, so a
// sortie flown home on a bent wing genuinely flies differently.
export function handlingEffects(damage, effects) {
  const wingAsym = (damage.wingR - damage.wingL) / 100; // + rolls left
  return {
    rollBias: wingAsym * 0.34,
    liftMul: 0.72 + 0.28 * (Math.min(damage.wingL, damage.wingR) / 100),
    powerMul: (0.45 + 0.55 * (damage.engine / 100)) * (effects.powerMul || 1),
    heatMul: 1 + (1 - damage.engine / 100) * 0.9,
    gearDragMul: 1 + (1 - damage.gear / 100) * 1.4,
    flapAuthority: damage.flaps / 100,
    stallSpeedAdd: (1 - Math.min(damage.wingL, damage.wingR) / 100) * 7,
  };
}

export function surfaceStatus(health) {
  if (health >= 92) return { word: 'sound', colour: '#7ee787' };
  if (health >= 70) return { word: 'scuffed', colour: '#ffd23e' };
  if (health >= 45) return { word: 'bent', colour: '#ff9a3e' };
  if (health >= 20) return { word: 'badly bent', colour: '#ff5a4a' };
  return { word: 'wrecked', colour: '#ff2e2e' };
}

// Grade a touchdown. Sink rate, speed over the fence, alignment with the strip
// and surface all count; the debrief quotes the grade and the reason.
export function gradeLanding({ sinkRate, speed, alignmentDeg, onStrip, gearDown, surface }) {
  const sink = Math.abs(sinkRate);
  if (!gearDown && surface !== 'water') {
    return { grade: 'belly landing', score: 0.15, word: 'BELLY', reason: 'Gear was up. The hull took it.' };
  }
  if (sink > 6.5 || speed > 58) {
    return { grade: 'crash', score: 0, word: 'CRASH', reason: sink > 6.5 ? 'Arrived at ' + sink.toFixed(1) + ' m/s of sink.' : 'Touched down far too fast.' };
  }
  if (!onStrip && surface === 'land') {
    return { grade: 'off-strip arrival', score: 0.3, word: 'ROUGH', reason: 'Down on open ash, not a prepared strip.' };
  }
  if (sink <= 1.1 && alignmentDeg <= 9 && speed <= 40) {
    return { grade: 'greaser', score: 1, word: 'GREASER', reason: 'Silk. The pontoons barely sighed.' };
  }
  if (sink <= 2.4 && alignmentDeg <= 16) {
    return { grade: 'firm', score: 0.72, word: 'FIRM', reason: 'A honest arrival, well judged.' };
  }
  if (sink <= 4.2) {
    return { grade: 'hard', score: 0.42, word: 'HARD', reason: 'Thumped her on. The gear felt that.' };
  }
  return { grade: 'heavy', score: 0.22, word: 'HEAVY', reason: 'Heavy arrival; inspect before flying again.' };
}

// Damage dealt by a touchdown, spread across the surfaces that took it.
export function landingDamage(gradeWord, sinkRate, alignmentDeg, effects) {
  const sink = Math.abs(sinkRate);
  const out = { wingL: 0, wingR: 0, engine: 0, gear: 0, flaps: 0 };
  if (gradeWord === 'GREASER' || gradeWord === 'FIRM') return out;
  const base = gradeWord === 'CRASH' ? 55 : gradeWord === 'HEAVY' ? 26 : gradeWord === 'ROUGH' ? 18 : 11;
  out.gear = base / (effects.gearToughMul || 1);
  out.flaps = base * 0.4;
  if (alignmentDeg > 14) {
    // A ground-loop loads one wing.
    out.wingL = base * 0.5;
    out.wingR = base * 0.2;
  }
  if (sink > 5) out.engine = base * 0.45;
  return out;
}

// Repair bill between sorties, in ember marks. Flying bent is allowed; the
// hangar just makes you look at the number first.
export function repairBill(damage) {
  let bill = 0;
  for (const s of SURFACES) bill += (100 - damage[s.id]) * 1.6;
  return Math.round(bill);
}

export function repairAll(damage) {
  for (const s of SURFACES) damage[s.id] = 100;
  damage.events = [];
}
