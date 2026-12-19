// EMBERLINE — main loop and sortie engine. Eighteen sorties over the Caldera
// Chain plus Endless Eruption, Time Trial and Free Flight modes, three
// difficulties, 108 plume gates, 28 thermal columns, Captain Vessa the rival
// ash-runner, and Caldera Memory: every mountain remembers your thermal and
// route habits, thickens its ash when you repeat them, and pays fresh-sky
// marks when you vary the line. This file owns state; modules own crafts.

import { VIEW_W, VIEW_H, PALETTE, SCORE, clamp, wrapAngle } from './config.js';
import { InputControls, Buttons } from './input-controls.js';
import { AudioEngine } from './audio-engine.js';
import { SORTIES, sortieByIndex, planFuel } from './missions-season.js';
import { freshCareer, combineEffects, buyRefit, awardFeats } from './refits-hangar.js';
import { freshDamage, gradeLanding, landingDamage, damageSurface, repairAll, repairBill, isClean } from './damage-surfaces.js';
import { freshPlane, placeAirborne, stepFlight, tryLiftOff, settleOnGround } from './flight-model.js';
import { fieldById, terrainHeight, stripAt, fieldElevation, nearestField, PLUME_GATES } from './terrain-volcano.js';
import { CalderaMemory } from './caldera-memory.js';
import { MODES, DIFFICULTIES, modeById, difficultyById, applyDifficulty, sortieForMode, RivalAshRunner } from './game-modes.js';
import {
  buildTerrainGrid, makeCamera, drawSky, drawTerrain, drawAshPlumes, drawStrips,
  drawVillages, drawRing, drawGroundTarget, drawEruptionFront, drawMarkerLabel, project, gridHeight,
  drawLavaRivers, drawPlumeGates, drawThermalColumns, drawAshDrift,
} from './render-terrain.js';
import { drawChaseAircraft, drawCockpitFrame, drawAshStreaks, drawRivalAircraft } from './render-aircraft.js';
import { drawTopHud, drawGaugePanel, drawMinimap, drawDamageDiagram, drawWarnings, drawObjectiveArrow, drawCalderaMemoryHud, drawModeRibbon } from './hud-gauges.js';
import { drawSeasonMap, drawBriefing, drawHangar, drawFeats, drawDebrief, drawHelp, drawPause } from './screens-season.js';
import { FlightRecorder, scoreSortie, debriefLines } from './debrief-recorder.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const input = new InputControls(canvas);
const buttons = new Buttons();
const audio = new AudioEngine();

const state = {
  screen: 'map', // map | briefing | hangar | feats | help | flight | debrief
  career: loadCareer(),
  damage: freshDamage(),
  selectedSortie: 0,
  fuelChoice: 'fuel:plan',
  hangarMessage: '',
  effects: null,
  plane: null,
  sortie: null,
  objectiveIndex: 0,
  objectivesDone: 0,
  pods: [],
  podsLeft: 0,
  winch: { lowered: false, progress: 0 },
  elapsed: 0,
  time: 0,
  camera: 'chase',
  minimapLarge: false,
  paused: false,
  message: null,
  landing: null,
  landedField: null,
  diverted: false,
  pushed: false,
  front: null,
  closedFieldIds: [],
  recorder: new FlightRecorder(),
  debrief: null,
  finished: false,
  finishTimer: 0,
  demo: null,
  stallHornTimer: 0,
  crosswindAtLanding: 0,
  mode: 'season', // season | endless | time-trial | free-flight
  difficulty: 'ash-runner', // calm | ash-runner | caldera-wrath
  endlessWave: 1,
  previewSortie: null,
  weather: null, // sortie weather after difficulty scaling
  memory: null, // CalderaMemory, restored from the career log below
  rival: new RivalAshRunner(),
  gatesThisSortie: new Set(),
  gateMarks: 0,
};
state.memory = new CalderaMemory(state.career.calderaMemory);
state.effects = combineEffects(state.career.refitsOwned);
state.selectedSortie = Math.min(state.career.unlockedSortie, SORTIES.length - 1);

function loadCareer() {
  try {
    const raw = localStorage.getItem('emberline-career-v1');
    if (raw) return { ...freshCareer(), ...JSON.parse(raw) };
  } catch (e) { /* private mode: fly without a logbook */ }
  return freshCareer();
}

function saveCareer() {
  try {
    localStorage.setItem('emberline-career-v1', JSON.stringify(state.career));
  } catch (e) { /* ignore */ }
}

function say(text, colour, seconds) {
  state.message = { text, colour: colour || PALETTE.hudText, until: state.time + (seconds || 3.2) };
}

function currentObjective() {
  if (!state.sortie) return null;
  return state.sortie.objectives[state.objectiveIndex] || null;
}

function fuelForChoice(sortie) {
  const plan = planFuel(sortie, state.effects);
  const cap = 420 + state.effects.fuelCapacityBonus;
  if (state.fuelChoice === 'fuel:light') return Math.max(140, plan.recommended - 110);
  if (state.fuelChoice === 'fuel:full') return cap;
  return Math.min(cap, plan.recommended);
}

function launchSortie(index) {
  state.sortie = state.mode === 'season'
    ? sortieByIndex(index)
    : sortieForMode(state.mode, state.endlessWave);
  state.previewSortie = state.sortie;
  state.selectedSortie = index;
  state.weather = applyDifficulty(state.sortie.weather, difficultyById(state.difficulty));
  state.memory.beginSortie();
  state.rival = new RivalAshRunner();
  state.gatesThisSortie = new Set();
  state.gateMarks = 0;
  state.effects = combineEffects(state.career.refitsOwned);
  const field = fieldById(state.sortie.startField);
  state.plane = freshPlane(field, fuelForChoice(state.sortie));
  state.plane.alt = fieldElevation(field);
  state.objectiveIndex = 0;
  state.objectivesDone = 0;
  state.pods = [];
  state.podsLeft = (state.sortie.pods || 0) + state.effects.extraPods;
  state.winch = { lowered: false, progress: 0 };
  state.elapsed = 0;
  state.landing = null;
  state.landedField = null;
  state.diverted = false;
  state.pushed = false;
  state.closedFieldIds = [];
  state.front = null;
  state.finished = false;
  state.finishTimer = 0;
  state.paused = false;
  state.recorder.reset();
  state.screen = 'flight';
  state.career.sortiesFlown += 1;
  say(state.sortie.title + ' · ' + difficultyById(state.difficulty).name + ' — full throttle, rotate at 70 kt', '#ffd23e', 4.5);
  audio.ensure();
}

function completeObjective(note) {
  const objective = currentObjective();
  if (!objective) return;
  state.objectivesDone += 1;
  state.recorder.note(state.elapsed, objective.label);
  if (objective.kind === 'ring' || objective.kind === 'ashgate') state.career.rings += 1;
  if (objective.kind === 'winch') state.career.winches += 1;
  if (objective.kind === 'photo') state.career.photos += 1;
  state.objectiveIndex += 1;
  state.winch = { lowered: false, progress: 0 };
  audio.objectiveDone();
  say(note || ('✓ ' + objective.label), '#7ee787', 3.4);
  if (objective.kind === 'land') finishSortie(true);
}

function missObjective(note) {
  const objective = currentObjective();
  if (!objective) return;
  state.objectiveIndex += 1;
  state.winch = { lowered: false, progress: 0 };
  say(note || ('Missed: ' + objective.label), '#ff8a5e', 3.6);
  audio.warning();
}

function finishSortie(landedHome) {
  if (state.finished) return;
  state.finished = true;
  const sortie = state.sortie;
  const result = scoreSortie({
    objectivesDone: state.objectivesDone,
    objectivesTotal: sortie.objectives.length,
    landing: state.landing,
    elapsed: state.elapsed,
    parTime: sortie.parTime,
    damage: state.damage,
    diverted: state.diverted,
    pushed: state.pushed,
    timed: sortie.timed,
    freshSkyMarks: 0, // fresh-sky marks are paid live, in flight
    gateMarks: state.gateMarks,
    scoreMul: difficultyById(state.difficulty).scoreMul,
  });
  const career = state.career;
  career.marks += result.marks;
  career.marksEarned += result.marks;
  career.flightSeconds += state.elapsed;
  career.bestFuelRemaining = Math.max(career.bestFuelRemaining, state.plane.fuel);
  if (isClean(state.damage)) career.cleanSorties += 1;
  if (state.pushed) career.pushThroughs += 1;
  if (state.diverted) career.diverts += 1;
  if (state.crosswindAtLanding > 10) career.crosswindLandings += 1;
  if ((sortie.light || 'dusk') === 'dawn') career.dawnLandings = (career.dawnLandings || 0) + 1;
  else career.duskLandings += 1;
  if (state.difficulty === 'caldera-wrath') career.wrathSorties = (career.wrathSorties || 0) + 1;
  const completed = landedHome && state.objectivesDone >= sortie.objectives.length - 0 && result.completion > 0.55;
  if (completed && state.mode === 'season') {
    career.sortiesDone = Math.max(career.sortiesDone, state.selectedSortie + 1);
    career.unlockedSortie = Math.min(SORTIES.length - 1, Math.max(career.unlockedSortie, state.selectedSortie + 1));
    career.bestGrades[sortie.id] = state.landing ? state.landing.word : 'DONE';
  }
  if (completed && state.mode === 'endless') {
    career.endlessBestWave = Math.max(career.endlessBestWave || 0, state.endlessWave);
    state.endlessWave += 1;
  }
  if (completed && state.mode === 'time-trial') {
    career.timeTrialsDone = (career.timeTrialsDone || 0) + 1;
    career.bestTrialSeconds = Math.min(career.bestTrialSeconds || 9999, Math.round(state.elapsed));
  }
  if (state.mode === 'free-flight') career.freeFlightSeconds = (career.freeFlightSeconds || 0) + state.elapsed;
  career.thermalVolcanoes = state.memory.ledger().filter((r) => r.thermalUses > 0).length;
  career.calderaMemory = state.memory.serialize();
  const newFeats = awardFeats(career);
  saveCareer();
  state.debrief = {
    sortie,
    result,
    landing: state.landing,
    recorder: state.recorder,
    newFeats,
    lines: [
      ...debriefLines(sortie, result, state.landing, state.damage, state.recorder, state.elapsed, state.plane.fuel),
      state.memory.summaryLine(),
    ],
    memoryLedger: state.memory.ledger(),
    memorySummary: state.memory.summaryLine(),
  };
  state.screen = 'debrief';
  if (result.completion >= 1) audio.fanfare();
}

function dropPod() {
  const objective = currentObjective();
  if (!objective || objective.kind !== 'drop') {
    say('No pod target on this objective', '#ffb347', 2);
    return;
  }
  if (state.podsLeft <= 0) {
    say('Pod bay empty', '#ff8a5e', 2.4);
    return;
  }
  state.podsLeft -= 1;
  state.career.podsDropped += 1;
  const plane = state.plane;
  state.pods.push({
    x: plane.x,
    y: plane.y,
    alt: plane.alt - 3,
    vx: Math.sin(plane.heading) * plane.speed,
    vy: Math.cos(plane.heading) * plane.speed,
    vz: plane.verticalSpeed,
    objective,
    landed: false,
  });
  audio.podDropped();
  say('Pod away — ' + state.podsLeft + ' left in the bay', '#ffd23e', 2.2);
  if (state.effects.trimAfterDrop) plane.pitch *= 0.6;
}

function updatePods(dt, wind) {
  for (const pod of state.pods) {
    if (pod.landed) continue;
    pod.vz -= 9.81 * dt;
    pod.vx += (wind.wx - pod.vx) * dt * 0.22;
    pod.vy += (wind.wy - pod.vy) * dt * 0.22;
    if (state.effects.podGuide) {
      pod.vx += clamp(pod.objective.x - pod.x, -60, 60) * dt * 0.35;
      pod.vy += clamp(pod.objective.y - pod.y, -60, 60) * dt * 0.35;
    }
    pod.x += pod.vx * dt;
    pod.y += pod.vy * dt;
    pod.alt += pod.vz * dt;
    const ground = Math.max(0, gridHeight(pod.x, pod.y));
    if (pod.alt <= ground + 1) {
      pod.landed = true;
      pod.alt = ground + 1;
      const dist = Math.hypot(pod.x - pod.objective.x, pod.y - pod.objective.y);
      if (currentObjective() === pod.objective) {
        if (dist <= pod.objective.radius) {
          state.career.podsOnTarget += 1;
          audio.podLanded(true);
          completeObjective('✓ Pod on the marker — ' + Math.round(dist) + ' m from centre');
        } else if (dist <= pod.objective.radius * 1.9) {
          audio.podLanded(true);
          completeObjective('✓ Pod near enough — villagers will fetch it (' + Math.round(dist) + ' m)');
        } else {
          audio.podLanded(false);
          say('Pod down ' + Math.round(dist) + ' m off — ' + state.podsLeft + ' left', '#ff8a5e', 3);
          if (state.podsLeft <= 0) missObjective('Out of pods — that delivery is missed');
        }
      }
    }
  }
}

function updateWinch(dt) {
  const objective = currentObjective();
  if (!objective || objective.kind !== 'winch' || !state.winch.lowered) return;
  const plane = state.plane;
  const ground = Math.max(0, gridHeight(objective.x, objective.y));
  const dist = Math.hypot(plane.x - objective.x, plane.y - objective.y);
  const heightAbove = plane.alt - ground;
  const steady = dist < objective.radius && heightAbove > 22 && heightAbove < 105 && plane.speed < 24 && !plane.onGround;
  if (steady) {
    state.winch.progress += (dt * state.effects.winchSpeedMul) / 6;
    if (Math.random() < dt * 1.4) audio.winchWhine();
    if (state.winch.progress >= 1) {
      completeObjective('✓ ' + objective.party + ' aboard — climb away gently');
    }
  } else {
    state.winch.progress = Math.max(0, state.winch.progress - dt * 0.06);
  }
}

function takePhoto() {
  const objective = currentObjective();
  if (!objective || objective.kind !== 'photo') return false;
  const plane = state.plane;
  const dist = Math.hypot(plane.x - objective.x, plane.y - objective.y);
  const altErr = Math.abs(plane.alt - objective.alt);
  audio.shutter();
  if (dist < objective.radius && altErr < 150 && Math.abs(plane.bank) < 0.38 && plane.speed > 32 && plane.speed < 86) {
    completeObjective('✓ Photo pass sharp — geologists will frame that one');
  } else if (dist < objective.radius * 1.6) {
    say('Photo blurred: ' + (altErr >= 150 ? 'wrong height' : Math.abs(plane.bank) >= 0.38 ? 'wings not level' : 'speed unsteady'), '#ffb347', 2.8);
  } else {
    say('Shutter clicked at empty ash — get to the gate', '#ffb347', 2.4);
  }
  return true;
}

function updateFront() {
  const sortie = state.sortie;
  if (!sortie.front) return;
  const closing = fieldById(sortie.front.fromField);
  const warnAt = sortie.front.closesAt - 75;
  if (state.elapsed > warnAt && !state.front) {
    state.front = { active: true, x: closing.x, y: closing.y, alt: fieldElevation(closing) + 320, radius: 900 };
    say('⚠ Eruption front closing on ' + closing.name, '#ff8a5e', 4.5);
    audio.warning();
  }
  if (state.front) {
    state.front.radius = 900 + Math.max(0, state.elapsed - warnAt) * 7;
  }
  if (state.elapsed >= sortie.front.closesAt && !state.closedFieldIds.includes(closing.id)) {
    state.closedFieldIds.push(closing.id);
    say('✕ ' + closing.name + ' is CLOSED by ash', '#ff5a4a', 4.5);
    audio.warning();
  }
}

function surfaceUnder(plane) {
  const strip = stripAt(plane.x, plane.y);
  if (strip) return { alt: fieldElevation(strip.field), strip: strip.field, kind: strip.field.kind };
  const ground = gridHeight(plane.x, plane.y);
  if (ground <= 0.5) return { alt: 0, strip: null, kind: 'water' };
  return { alt: ground, strip: null, kind: 'land' };
}

function handleTouchdown(surface) {
  const plane = state.plane;
  const alignment = surface.strip
    ? Math.abs(((wrapAngle(plane.heading - surface.strip.heading) * 180) / Math.PI + 540) % 360 - 180)
    : 0;
  const alignErr = Math.min(alignment, Math.abs(180 - alignment));
  const landing = gradeLanding({
    sinkRate: plane.verticalSpeed,
    speed: plane.speed,
    alignmentDeg: alignErr,
    onStrip: Boolean(surface.strip) || surface.kind === 'water',
    gearDown: plane.gearDown,
    surface: surface.kind,
  });
  state.landing = landing;
  state.crosswindAtLanding = Math.abs(plane.crosswind);
  const dmg = landingDamage(landing.word, plane.verticalSpeed, alignErr, state.effects);
  for (const [surfaceId, amount] of Object.entries(dmg)) {
    if (amount > 0) damageSurface(state.damage, surfaceId, amount, 'touchdown: ' + landing.grade, state.elapsed);
  }
  if (surface.kind === 'water') audio.splash();
  audio.thump(landing.score < 0.45);
  settleOnGround(plane, surface.alt);
  state.landedField = surface.strip;
  say('Touchdown: ' + landing.word + ' — ' + landing.reason,
    landing.score >= 0.7 ? '#7ee787' : landing.score >= 0.35 ? '#ffb347' : '#ff5a4a', 4.2);
  state.recorder.note(state.elapsed, 'Touchdown ' + landing.word);
  if (landing.word === 'GREASER') state.career.greasers += 1;
  if (landing.word === 'FIRM') state.career.firmLandings += 1;
  if (landing.word === 'HARD' || landing.word === 'HEAVY') state.career.hardLandings += 1;
  if (landing.word === 'CRASH') {
    state.career.crashes += 1;
    state.finishTimer = 2.2;
  }
  checkLandingObjective(surface);
}

function checkLandingObjective(surface) {
  const objective = currentObjective();
  if (!objective || objective.kind !== 'land' || !surface.strip) return;
  const sortie = state.sortie;
  if (state.closedFieldIds.includes(surface.strip.id)) {
    say('That strip is closed — ash and rock on the surface. Take off if you can.', '#ff5a4a', 4);
    return;
  }
  if (surface.strip.id === objective.fieldId) {
    if (sortie.front && surface.strip.id === sortie.front.pushField && state.front) state.pushed = true;
    if (state.plane.speed < 14) completeObjective('✓ Down at ' + surface.strip.name);
    else say('Rolling out at ' + surface.strip.name + ' — brake to a stop', '#ffd23e', 3);
  } else if (sortie.front && surface.strip.id === sortie.front.divertField) {
    state.diverted = true;
    if (state.plane.speed < 14) {
      state.objectivesDone += 1;
      state.objectiveIndex += 1;
      say('✓ Diverted to ' + surface.strip.name + ' — wise flying', '#7ee787', 4);
      finishSortie(true);
    } else say('Divert field — brake to a stop', '#ffd23e', 3);
  } else {
    say('Down at ' + surface.strip.name + ' — objective field is ' + fieldById(objective.fieldId).name, '#ffb347', 3.6);
  }
}

function updateFlight(dt) {
  const plane = state.plane;
  const sortie = state.sortie;
  state.elapsed += dt;
  const axes = input.axes(dt);
  if (state.demo) applyDemoPilot(axes, dt);
  const difficulty = difficultyById(state.difficulty);
  const { events, wind } = stepFlight(plane, axes, state.weather || sortie.weather, state.damage, state.effects, state.time, dt,
    { memory: state.memory, damageMul: difficulty.damageMul });
  // Caldera Memory watches every thermal ridden and route flown.
  for (const event of state.memory.observe(plane, dt, state.effects.freshSkyMul)) {
    if (event.kind === 'fresh') {
      state.career.marks += event.marks;
      state.career.marksEarned += event.marks;
      state.career.freshSkyBonuses = (state.career.freshSkyBonuses || 0) + 1;
      say('✦ ' + event.text, '#7ee787', 3.6);
      audio.objectiveDone();
    } else {
      say('⚠ ' + event.text, '#ffb347', 3.8);
      audio.warning();
    }
  }
  updatePlumeGates(dt);
  if (state.rival.update(dt, plane)) {
    state.career.rivalSightings = (state.career.rivalSightings || 0) + 1;
    say('EMBER POST 2 crossing — Captain Vessa is working your sky', '#3ec6b8', 3.4);
  }
  for (const event of events) {
    if (event === 'stall-start') say('STALL — nose down, power on', '#ff5a4a', 2.4);
    if (event === 'stall-recovered') {
      state.career.stallRecoveries += 1;
      say('Recovered — fly the wing, not the hope', '#7ee787', 2.4);
    }
    if (event === 'spin-recovered') say('Spin recovered. The recorder saw everything.', '#ffd23e', 3);
    if (event === 'fuel-empty') say('Tanks dry — glide her home', '#ff5a4a', 3.4);
    if (event === 'engine-overheat') say('Engine cooking — throttle back', '#ff8a5e', 2.6);
    if (event === 'overspeed') say('Overspeed — flaps are fluttering', '#ffb347', 2.4);
  }
  if (plane.buffet > 0.5 && !plane.onGround) {
    state.stallHornTimer -= dt;
    if (state.stallHornTimer <= 0) {
      audio.stallHorn();
      state.stallHornTimer = 0.55;
    }
  }
  state.recorder.sample(plane, state.elapsed, dt);
  state.career.ashSeconds += plane.ash > 0.3 ? dt : 0;
  if (plane.thermal > 1.5 && plane.throttle < 0.35 && plane.verticalSpeed > 0) {
    state.career.thermalGain += plane.verticalSpeed * dt;
  }
  audio.update(plane, plane.ash);

  // Ground interaction.
  const surface = surfaceUnder(plane);
  if (plane.onGround) {
    plane.alt = surface.alt;
    if (tryLiftOff(plane, surface.alt)) {
      say('Airborne — gear up (G), climb over the lagoon', '#7ee787', 2.8);
      state.landedField = null;
    }
    // Braking to a stop on the objective field finishes the sortie.
    if (plane.speed < 6 && state.landing) checkLandingObjective(surface);
    if (plane.speed < 2 && plane.throttle < 0.05 && state.elapsed > 20 && currentObjective() &&
        currentObjective().kind !== 'land' && surface.strip && surface.strip.id !== sortie.startField) {
      say('Stopped at ' + surface.strip.name + ' with objectives outstanding — take off again', '#ffb347', 3.4);
    }
  } else if (plane.alt <= surface.alt + 1.2 && plane.verticalSpeed <= 1.5) {
    handleTouchdown(surface);
  }

  // Objectives.
  const objective = currentObjective();
  if (objective && !plane.onGround) {
    if (objective.kind === 'ring' || objective.kind === 'ashgate') {
      const d = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.alt - objective.alt);
      if (d < objective.radius) {
        audio.ringThreaded();
        completeObjective(objective.kind === 'ashgate'
          ? '✓ Ash gate threaded — samples secured (+' + SCORE.ringThreaded + ')'
          : '✓ Ring threaded clean (+' + SCORE.ringThreaded + ')');
      }
    }
  }
  updatePods(dt, wind);
  updateWinch(dt);
  updateFront();

  if (state.finishTimer > 0) {
    state.finishTimer -= dt;
    if (state.finishTimer <= 0) finishSortie(false);
  }
  // Out of fuel and stopped nowhere useful: end the sortie honestly.
  if (plane.onGround && plane.fuel <= 0 && plane.speed < 2 && state.elapsed > 30) {
    finishSortie(Boolean(state.landedField));
  }
}

// Threading any of the 108 plume gates pays marks once per sortie and is a
// route habit Caldera Memory records against that gate's mountain.
function updatePlumeGates(dt) {
  const plane = state.plane;
  if (!plane || plane.onGround) return;
  for (const gate of PLUME_GATES) {
    if (state.gatesThisSortie.has(gate.id)) continue;
    const dx = plane.x - gate.x;
    const dy = plane.y - gate.y;
    if (dx * dx + dy * dy > 240 * 240) continue;
    const d = Math.hypot(dx, dy, plane.alt - gate.alt);
    if (d < gate.radius) {
      state.gatesThisSortie.add(gate.id);
      state.gateMarks += SCORE.plumeGate;
      state.career.rings += 1;
      if (!state.career.gatesThreadedIds) state.career.gatesThreadedIds = [];
      if (!state.career.gatesThreadedIds.includes(gate.id)) {
        state.career.gatesThreadedIds.push(gate.id);
        state.career.gatesThreaded = state.career.gatesThreadedIds.length;
      }
      const event = state.memory.noteGateThreaded(gate, state.effects.freshSkyMul);
      audio.ringThreaded();
      if (event && event.kind === 'fresh') {
        state.career.marks += event.marks;
        state.career.marksEarned += event.marks;
        state.career.freshSkyBonuses = (state.career.freshSkyBonuses || 0) + 1;
        say('✦ ' + gate.label + ' threaded (+' + SCORE.plumeGate + ') — ' + event.text, '#7ee787', 3.8);
      } else if (event && event.kind === 'repeat') {
        say('⚠ ' + gate.label + ' threaded — ' + event.text, '#ffb347', 3.8);
      } else {
        say('✓ ' + gate.label + ' threaded (+' + SCORE.plumeGate + ') — ' +
          state.career.gatesThreaded + '/108 gates', '#ffd23e', 3);
      }
    }
  }
}

function applyDemoPilot(axes, dt) {
  // Screenshot attract mode: a calm, competent pilot flying the cover shot.
  const plane = state.plane;
  const objective = currentObjective();
  if (!objective) return;
  const bearing = Math.atan2(objective.x - plane.x, objective.y - plane.y);
  const err = wrapAngle(bearing - plane.heading);
  axes.bank = clamp(err * 1.4, -0.55, 0.55);
  const targetAlt = objective.alt || plane.alt;
  axes.pitch = clamp((targetAlt - plane.alt) * 0.00045, -0.05, 0.07);
  axes.throttleSet = 0.74;
  axes.throttleDelta = 0;
}

function handleAction(action) {
  audio.ensure();
  if (state.screen !== 'flight') return;
  const plane = state.plane;
  if (action === 'pause') state.paused = !state.paused;
  if (state.paused) return;
  if (action === 'flaps') {
    plane.flaps = (plane.flaps + 1) % 3;
    say('Flaps ' + ['up', 'takeoff', 'landing'][plane.flaps], PALETTE.hudText, 1.6);
  } else if (action === 'gear') {
    plane.gearDown = !plane.gearDown;
    say(plane.gearDown ? 'Gear / pontoons down' : 'Gear up — cleaner, faster', PALETTE.hudText, 1.6);
  } else if (action === 'camera') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    say(state.camera === 'cockpit' ? 'Cockpit view' : 'Chase view', PALETTE.hudText, 1.6);
  } else if (action === 'minimap') {
    state.minimapLarge = !state.minimapLarge;
  } else if (action === 'restart') {
    launchSortie(state.selectedSortie);
  } else if (action === 'mute') {
    say(audio.toggleMute() ? 'Sound on' : 'Sound muted', PALETTE.hudText, 1.6);
  } else if (action.startsWith('throttle:')) {
    plane.throttle = Number(action.split(':')[1]) / 10;
  } else if (action === 'action') {
    const objective = currentObjective();
    if (!objective) return;
    if (objective.kind === 'drop') dropPod();
    else if (objective.kind === 'photo') takePhoto();
    else if (objective.kind === 'winch') {
      state.winch.lowered = !state.winch.lowered;
      say(state.winch.lowered ? 'Winch lowered — hover slow over the flare' : 'Winch raised', '#ffd23e', 2.4);
      if (state.winch.lowered) audio.winchWhine();
    } else say('Space works on drop, winch and photo objectives', PALETTE.hudDim, 2);
  }
}

function handleButton(id) {
  audio.ensure();
  if (id.startsWith('sortie:')) {
    state.selectedSortie = Number(id.split(':')[1]);
    state.mode = 'season';
  } else if (id === 'cycle-mode') {
    const i = MODES.findIndex((m) => m.id === state.mode);
    state.mode = MODES[(i + 1) % MODES.length].id;
    state.previewSortie = state.mode === 'season' ? null : sortieForMode(state.mode, state.endlessWave);
  } else if (id === 'cycle-difficulty') {
    const i = DIFFICULTIES.findIndex((d) => d.id === state.difficulty);
    state.difficulty = DIFFICULTIES[(i + 1) % DIFFICULTIES.length].id;
  } else if (id === 'briefing') {
    state.previewSortie = state.mode === 'season' ? null : sortieForMode(state.mode, state.endlessWave);
    state.screen = 'briefing';
  }
  else if (id === 'hangar') { state.screen = 'hangar'; state.hangarMessage = ''; }
  else if (id === 'feats') state.screen = 'feats';
  else if (id === 'help') state.screen = 'help';
  else if (id === 'map') state.screen = 'map';
  else if (id.startsWith('fuel:')) state.fuelChoice = id;
  else if (id === 'launch') launchSortie(state.selectedSortie);
  else if (id === 'repair') {
    const bill = repairBill(state.damage);
    if (state.career.marks >= bill) {
      state.career.marks -= bill;
      repairAll(state.damage);
      state.hangarMessage = 'Airframe repaired for ' + bill + ' marks.';
      saveCareer();
    } else state.hangarMessage = 'Not enough marks to repair (' + bill + ' needed).';
  } else if (id.startsWith('refit:')) {
    const result = buyRefit(state.career, id.split(':')[1]);
    state.hangarMessage = result.reason;
    state.effects = combineEffects(state.career.refitsOwned);
    saveCareer();
  } else if (id === 'next-sortie') {
    if (state.mode === 'season') {
      state.selectedSortie = Math.min(SORTIES.length - 1, state.selectedSortie + 1);
      state.previewSortie = null;
    } else {
      state.previewSortie = sortieForMode(state.mode, state.endlessWave);
    }
    state.screen = 'briefing';
  } else if (id === 'resume') state.paused = false;
  else if (id === 'restart-sortie') { state.paused = false; launchSortie(state.selectedSortie); }
  else if (id === 'quit-sortie') { state.paused = false; state.screen = 'map'; }
}

function drawFlight() {
  const plane = state.plane;
  const cam = makeCamera(plane, state.camera, input.lookYaw, input.lookPitch);
  const horizon = drawSky(ctx, cam, state.time, clamp(state.elapsed / 900, 0, 0.6), state.sortie.light || 'dusk');
  drawTerrain(ctx, cam, horizon);
  drawLavaRivers(ctx, cam, state.time);
  drawThermalColumns(ctx, cam, state.time);
  const weatherNow = state.weather || state.sortie.weather;
  const wind = { wx: Math.sin(weatherNow.windDir) * weatherNow.windSpeed,
    wy: Math.cos(weatherNow.windDir) * weatherNow.windSpeed };
  drawStrips(ctx, cam, state.closedFieldIds, state.time);
  drawVillages(ctx, cam, state.time);
  drawEruptionFront(ctx, cam, state.front, state.time);
  // Upcoming objectives faint, current one bright.
  state.sortie.objectives.forEach((objective, i) => {
    if (i < state.objectiveIndex) return;
    const isNext = i === state.objectiveIndex;
    if (objective.kind === 'ring' || objective.kind === 'ashgate' || objective.kind === 'photo') {
      drawRing(ctx, cam, objective, isNext, state.time);
    } else if (objective.kind === 'drop' || objective.kind === 'winch') {
      drawGroundTarget(ctx, cam, objective, isNext, state.time, state.effects.hoistLight);
    } else if (objective.kind === 'land' && isNext) {
      const f = fieldById(objective.fieldId);
      const p = project(cam, f.x, f.y, fieldElevation(f) + 130);
      if (p) drawMarkerLabel(ctx, p.x, p.y, '▼ ' + f.name, '#7ee787');
    }
  });
  // Falling pods.
  for (const pod of state.pods) {
    const p = project(cam, pod.x, pod.y, pod.alt);
    if (!p) continue;
    const s = clamp(p.scale * 7, 2, 22);
    ctx.fillStyle = '#ff8c42';
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.25);
    ctx.strokeStyle = 'rgba(255,240,220,0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x - s * 1.15, p.y - s * 1.5);
    ctx.quadraticCurveTo(p.x, p.y - s * 2.1, p.x + s * 1.15, p.y - s * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - s * 1.15, p.y - s * 1.5);
    ctx.lineTo(p.x, p.y - s * 0.6);
    ctx.moveTo(p.x + s * 1.15, p.y - s * 1.5);
    ctx.lineTo(p.x, p.y - s * 0.6);
    ctx.stroke();
  }
  // Winch cable and the party coming up.
  const objective = currentObjective();
  if (objective && objective.kind === 'winch' && state.winch.lowered && !plane.onGround) {
    const ground = Math.max(0, gridHeight(objective.x, objective.y));
    const top = project(cam, plane.x, plane.y, plane.alt - 4);
    const bottom = project(cam, objective.x, objective.y, ground + state.winch.progress * (plane.alt - ground - 8));
    if (top && bottom) {
      ctx.strokeStyle = 'rgba(255,240,220,0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(bottom.x, bottom.y, clamp(bottom.scale * 6, 3, 14), 0, Math.PI * 2);
      ctx.fill();
    }
    // Hover guidance bar.
    ctx.fillStyle = 'rgba(20,12,10,0.8)';
    ctx.fillRect(VIEW_W / 2 - 150, 150, 300, 30);
    ctx.strokeStyle = 'rgba(255,179,71,0.7)';
    ctx.strokeRect(VIEW_W / 2 - 150, 150, 300, 30);
    ctx.fillStyle = '#7ee787';
    ctx.fillRect(VIEW_W / 2 - 146, 154, 292 * state.winch.progress, 22);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('WINCH ' + Math.round(state.winch.progress * 100) + '% — hold her steady', VIEW_W / 2, 170);
  }
  drawPlumeGates(ctx, cam, state.career.gatesThreadedIds, state.time, state.effects.gateScanner);
  drawAshPlumes(ctx, cam, wind, state.time, weatherNow.ash);
  drawRivalAircraft(ctx, cam, state.rival, state.time, project, state.effects.rivalTransponder);
  if (state.camera === 'chase') {
    drawChaseAircraft(ctx, plane, state.damage, state.time, plane.buffet);
  } else {
    drawCockpitFrame(ctx, plane, state.time);
  }
  drawAshStreaks(ctx, plane.ash, state.time, plane.speed);
  drawAshDrift(ctx, plane.ash, weatherNow.windSpeed, state.time, plane.speed);
  drawTopHud(ctx, plane, state.sortie, objective, state.objectiveIndex, state.elapsed, state.career.marks);
  drawMinimap(ctx, plane, objective, state.front, state.closedFieldIds, state.effects, state.minimapLarge, state.time, state.rival);
  drawDamageDiagram(ctx, state.damage);
  drawCalderaMemoryHud(ctx, state.memory, state.effects);
  drawModeRibbon(ctx, modeById(state.mode).name, difficultyById(state.difficulty).name,
    state.mode === 'endless' ? state.endlessWave : 0);
  drawObjectiveArrow(ctx, plane, objective);
  drawWarnings(ctx, plane, state.message, state.time);
  drawGaugePanel(ctx, plane, state.damage, state.effects, state.time);
  if (plane.onGround && plane.speed < 4 && state.elapsed < 14 && !state.demo) {
    ctx.fillStyle = 'rgba(20,12,10,0.82)';
    ctx.fillRect(VIEW_W / 2 - 330, 250, 660, 44);
    ctx.strokeStyle = 'rgba(255,179,71,0.7)';
    ctx.strokeRect(VIEW_W / 2 - 330, 250, 660, 44);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '700 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Shift = throttle up · S = rotate at 70 kt · G = gear · F = flaps', VIEW_W / 2, 278);
  }
  if (state.paused) drawPause(ctx, state, buttons, input.mouse);
}

// Deterministic screenshot setups: ?shot=cover|map|hangar|debrief
function setupShot(shot) {
  buildTerrainGrid();
  if (shot === 'map') {
    state.screen = 'map';
    state.career.unlockedSortie = 17;
    state.career.sortiesDone = 11;
    state.career.marks = 2840;
    state.career.featsEarned = ['first-greaser', 'ring-10', 'fresh-sky-1', 'gates-12'];
    state.career.gatesThreaded = 37;
    state.selectedSortie = 16; // The Caldera Memory Trial
    state.mode = 'season';
    state.difficulty = 'ash-runner';
    return;
  }
  if (shot === 'hangar') {
    state.screen = 'hangar';
    state.career.marks = 3210;
    state.career.refitsOwned = ['ash-filters', 'thermal-scanner', 'reinforced-pontoons', 'big-pod-bay',
      'memory-ledger', 'plume-gate-radar', 'rival-transponder'];
    state.effects = combineEffects(state.career.refitsOwned);
    state.damage.wingL = 78;
    state.damage.engine = 86;
    return;
  }
  if (shot === 'debrief') {
    launchSortie(5);
    state.demo = 'debrief';
    const plane = state.plane;
    placeAirborne(plane, -2300, 1050, 1780, 2.4, 58);
    state.elapsed = 342;
    state.objectivesDone = 4;
    state.objectiveIndex = 4;
    state.landing = { grade: 'greaser', score: 1, word: 'GREASER', reason: 'Silk. The pontoons barely sighed.' };
    for (let t = 0; t <= 342; t += 3) {
      state.recorder.samples.push({
        t,
        x: -800 + t * 4,
        y: 2900 - t * 6,
        alt: 120 + Math.sin(t / 46) * 620 + t * 3.4,
        speed: 52 + Math.sin(t / 31) * 14,
        ash: t > 150 && t < 255 ? 0.82 : 0.14,
        heat: 62 + Math.sin(t / 40) * 18,
      });
    }
    // Seed a lived-in Caldera Memory so the ledger tells the story.
    const seedMemory = {
      'Mount Sari': { visits: 3, thermalUses: 2, routeUses: 4, repeats: 1, freshSky: 2, familiarity: 0.18, lastSector: 2 },
      'Mount Tembu': { visits: 4, thermalUses: 3, routeUses: 5, repeats: 2, freshSky: 1, familiarity: 0.34, lastSector: 5 },
      'Mount Kaldera': { visits: 6, thermalUses: 7, routeUses: 9, repeats: 5, freshSky: 2, familiarity: 0.68, lastSector: 0 },
      'Mount Roko': { visits: 3, thermalUses: 2, routeUses: 4, repeats: 0, freshSky: 3, familiarity: 0.12, lastSector: 2 },
      'Mount Wena': { visits: 4, thermalUses: 4, routeUses: 6, repeats: 3, freshSky: 2, familiarity: 0.47, lastSector: 4 },
      'Mount Palu': { visits: 2, thermalUses: 1, routeUses: 3, repeats: 0, freshSky: 1, familiarity: 0.08, lastSector: 6 },
      'Mount Nira': { visits: 2, thermalUses: 2, routeUses: 3, repeats: 1, freshSky: 1, familiarity: 0.22, lastSector: 1 },
    };
    state.memory = new CalderaMemory(seedMemory);
    state.memory.freshSkyCount = 3;
    state.memory.freshSkyMarks = 135;
    state.memory.repeatWarnings = 2;
    state.gateMarks = 180;
    state.recorder.maxAlt = 2140;
    state.recorder.maxSpeed = 71;
    state.recorder.ashSeconds = 96;
    finishSortie(true);
    return;
  }
  // cover / play: mid-flight chase shot threading toward the Kaldera ash gate,
  // plume and lava ahead, ring in frame, gauges lit.
  launchSortie(5);
  state.demo = 'cover';
  state.camera = 'chase';
  const plane = state.plane;
  placeAirborne(plane, -260, 2620, 1460, 0, 63);
  plane.heading = Math.atan2(-1500 - plane.x, 1750 - plane.y);
  plane.bank = 0.2;
  plane.pitch = 0.02;
  plane.throttle = 0.76;
  plane.gearDown = false;
  plane.flaps = 0;
  plane.fuel = 286;
  plane.engineHeat = 74;
  state.elapsed = 128;
  state.career.marks = 2840;
  state.career.gatesThreaded = 37;
  state.career.gatesThreadedIds = PLUME_GATES.slice(0, 37).map((g) => g.id);
  state.effects = combineEffects(['ash-filters', 'thermal-scanner', 'memory-ledger', 'plume-gate-radar', 'rival-transponder']);
  // Kaldera has learned this pilot's line; the HUD panel says so.
  state.memory = new CalderaMemory({
    'Mount Kaldera': { visits: 6, thermalUses: 7, routeUses: 9, repeats: 5, freshSky: 2, familiarity: 0.62, lastSector: 0, lastThermalId: 'kaldera-thermal-1', streak: 2 },
    'Mount Wena': { visits: 4, thermalUses: 4, routeUses: 6, repeats: 3, freshSky: 2, familiarity: 0.47, lastSector: 4 },
  });
  state.memory.freshSkyCount = 2;
  state.memory.freshSkyMarks = 90;
  state.memory.observe(plane, 0.016, 1.5);
  // Captain Vessa crossing ahead, plume gates and lava rivers in frame.
  state.rival.placeAheadOf(plane, 950);
  state.rival.announced = true; // keep the fresh-sky banner in the cover shot
  state.message = {
    text: '✦ Fresh sky over Mount Kaldera — new route, +68 ember marks',
    colour: '#7ee787',
    until: state.time + 999,
  };
}

let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  state.time += dt;
  buttons.clear();
  for (const action of input.takeActions()) handleAction(action);
  const click = input.takeClick();
  if (click && state.screen !== 'flight') {
    // Buttons are registered during draw; test against last frame's list.
    const hit = buttons.hit(click.x, click.y);
    if (hit) handleButton(hit.id);
    else state.pendingClick = click;
  } else if (click && state.paused) {
    const hit = buttons.hit(click.x, click.y);
    if (hit) handleButton(hit.id);
    else state.pendingClick = click;
  }
  if (state.screen === 'flight' && !state.paused) updateFlight(dt);

  // Draw (registers buttons), then resolve a pending click against them.
  if (state.screen === 'map') drawSeasonMap(ctx, state, buttons, input.mouse);
  else if (state.screen === 'briefing') drawBriefing(ctx, state, buttons, input.mouse);
  else if (state.screen === 'hangar') drawHangar(ctx, state, buttons, input.mouse);
  else if (state.screen === 'feats') drawFeats(ctx, state, buttons, input.mouse);
  else if (state.screen === 'help') drawHelp(ctx, state, buttons, input.mouse);
  else if (state.screen === 'debrief') drawDebrief(ctx, state, buttons, input.mouse);
  else if (state.screen === 'flight') drawFlight();
  if (state.pendingClick) {
    const hit = buttons.hit(state.pendingClick.x, state.pendingClick.y);
    state.pendingClick = null;
    if (hit) handleButton(hit.id);
  }
  const status = document.getElementById('status');
  if (status && state.screen === 'flight') {
    const objective = currentObjective();
    status.textContent = 'Altitude ' + Math.round(state.plane.alt) + ' metres, speed ' +
      Math.round(state.plane.speed * 1.94) + ' knots. ' + (objective ? objective.label : 'Sortie complete');
  }
}

buildTerrainGrid();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) setupShot(shot);
requestAnimationFrame(frame);
