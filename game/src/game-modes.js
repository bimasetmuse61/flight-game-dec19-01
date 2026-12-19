// Modes and difficulty. The 18-sortie season is the story; beside it sit
// three more ways to fly the chain — Endless Eruption (procedural waves that
// escalate until the ash wins), Time Trial (a 12-gate clock course) and
// Free Flight (the whole chain, no objectives, land where you like) — and
// three difficulties that really move wind, ash, gust and damage numbers.
// The rival ash-runner also lives here: Captain Vessa Marr of the Ember
// Post, who flies the same thermals you do and is not shy about it.

import { clamp } from './config.js';
import { VOLCANOES, FIELDS, fieldById, villageById } from './terrain-volcano.js';

export const MODES = [
  { id: 'season', name: 'Season', blurb: 'The 18-sortie rescue season, in order.' },
  { id: 'endless', name: 'Endless Eruption', blurb: 'Procedural waves. Each wave: thicker ash, stronger wind, one more job. Survive the chain.' },
  { id: 'time-trial', name: 'Time Trial', blurb: 'Twelve gates against the clock, then land. Fresh-sky lines shave seconds.' },
  { id: 'free-flight', name: 'Free Flight', blurb: 'No objectives. The whole chain at dawn, land anywhere, chase thermals.' },
];

export function modeById(id) {
  return MODES.find((m) => m.id === id) || MODES[0];
}

export const DIFFICULTIES = [
  {
    id: 'calm', name: 'Lagoon Calm',
    blurb: 'Gentle wind, thin ash, forgiving airframe.',
    windMul: 0.55, gustMul: 0.5, ashMul: 0.55, damageMul: 0.6, scoreMul: 0.8,
  },
  {
    id: 'ash-runner', name: 'Ash-Runner',
    blurb: 'The chain as written. Wind, ash and damage at full strength.',
    windMul: 1, gustMul: 1, ashMul: 1, damageMul: 1, scoreMul: 1,
  },
  {
    id: 'caldera-wrath', name: 'Caldera Wrath',
    blurb: 'Storm wind, choking ash, brittle surfaces — and marks to match.',
    windMul: 1.55, gustMul: 1.7, ashMul: 1.5, damageMul: 1.6, scoreMul: 1.6,
  },
];

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
}

// Difficulty is not a label: it scales the sortie weather the flight model
// actually flies, and the damage the surfaces actually take.
export function applyDifficulty(weather, difficulty) {
  return {
    windDir: weather.windDir,
    windSpeed: weather.windSpeed * difficulty.windMul,
    gust: weather.gust * difficulty.gustMul,
    ash: clamp(weather.ash * difficulty.ashMul, 0.05, 1.6),
  };
}

function ring(x, y, alt, label) { return { kind: 'ring', x, y, alt, radius: 100, label }; }
function ashgate(x, y, alt, label) { return { kind: 'ashgate', x, y, alt, radius: 110, label }; }
function land(fieldId, label) {
  const f = fieldById(fieldId);
  return { kind: 'land', x: f.x, y: f.y, alt: 0, radius: 0, fieldId, label };
}

// Deterministic pseudo-random from a wave seed — same wave, same jobs,
// every machine, no Math.random in the course builder.
function seeded(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// One Endless Eruption wave: jobs scattered over volcanoes that get angrier
// every wave, weather that thickens, a front that closes a field sooner.
export function makeEndlessSortie(wave) {
  const rand = seeded(wave * 7919 + 13);
  const objectives = [];
  const jobs = Math.min(3 + wave, 9);
  for (let i = 0; i < jobs; i++) {
    const v = VOLCANOES[Math.floor(rand() * VOLCANOES.length)];
    const a = rand() * Math.PI * 2;
    const r = v.radius * (0.35 + rand() * 0.5);
    const x = Math.round(v.x + Math.cos(a) * r);
    const y = Math.round(v.y + Math.sin(a) * r);
    const alt = Math.round(v.height + 260 + rand() * 900);
    if (i % 3 === 2) objectives.push(ashgate(x, y, alt, 'Wave ' + wave + ' ash gate over ' + v.name));
    else objectives.push(ring(x, y, alt, 'Wave ' + wave + ' gate over ' + v.name));
  }
  const home = FIELDS[Math.floor(rand() * FIELDS.length)];
  objectives.push(land(home.id, 'Land at ' + home.name + ' — wave ' + wave + ' survived'));
  return {
    id: 'endless-wave-' + wave,
    title: 'Endless Eruption — Wave ' + wave,
    kind: 'endless eruption',
    mode: 'endless',
    wave,
    light: wave % 3 === 0 ? 'dawn' : 'dusk',
    startField: 'kaldera-lagoon',
    briefing: 'Wave ' + wave + '. The chain is angrier than last time: ash thicker, wind stronger, ' +
      jobs + ' jobs before you may land. Caldera Memory still applies — do not fly the line you flew last wave.',
    weather: {
      windDir: 4.4 + rand() * 1.2,
      windSpeed: Math.min(6 + wave * 1.1, 17),
      gust: Math.min(0.8 + wave * 0.16, 2.4),
      ash: Math.min(0.55 + wave * 0.09, 1.35),
    },
    parTime: 300 + jobs * 55,
    timed: true,
    objectives,
  };
}

// Time Trial: twelve gates strung down the chain, clock running, land at
// Nira. The course is fixed so times compare honestly between pilots.
export function makeTimeTrialSortie() {
  const gates = [
    [-4200, 5400, 620], [-2900, 4200, 840], [-1700, 2600, 1180], [-700, 1500, 1420],
    [300, 400, 980], [1300, -500, 860], [2400, -1300, 760], [3500, -2200, 1040],
    [4600, -3100, 1220], [5600, -4200, 900], [6600, -5300, 820], [7400, -6500, 640],
  ];
  return {
    id: 'time-trial-chain',
    title: 'Time Trial: the Chain Sprint',
    kind: 'time trial',
    mode: 'time-trial',
    light: 'dawn',
    startField: 'tembu-lagoon',
    briefing: 'Twelve gates from Tembu to Nira against the clock, then land on the pontoons. ' +
      'Ride a thermal twice and Caldera Memory thickens the ash on your line — the fast line is the fresh line.',
    weather: { windDir: 4.6, windSpeed: 5, gust: 0.7, ash: 0.55 },
    parTime: 420,
    timed: true,
    objectives: [
      ...gates.map(([x, y, alt], i) => ring(x, y, alt, 'Trial gate ' + (i + 1) + ' of 12')),
      land('nira-lagoon', 'Land at Nira Lagoon Pontoons — stop the clock'),
    ],
  };
}

// Free Flight: dawn over the whole chain, full tanks, one gentle objective —
// come home when you feel like it. Plume gates and thermals still count.
export function makeFreeFlightSortie() {
  return {
    id: 'free-flight-dawn',
    title: 'Free Flight: Dawn over the Chain',
    kind: 'free flight',
    mode: 'free-flight',
    light: 'dawn',
    startField: 'kaldera-lagoon',
    briefing: 'No jobs, no clock. Thread plume gates for marks, ride the 28 thermal columns, ' +
      'watch Captain Vessa work the same sky, and land anywhere when the light goes. ' +
      'The mountains still remember your habits.',
    weather: { windDir: 4.3, windSpeed: 3.5, gust: 0.45, ash: 0.4 },
    parTime: 3600,
    pods: 2,
    objectives: [land('kaldera-lagoon', 'Land anywhere — Kaldera pontoons to finish')],
  };
}

export function sortieForMode(modeId, wave) {
  if (modeId === 'endless') return makeEndlessSortie(wave || 1);
  if (modeId === 'time-trial') return makeTimeTrialSortie();
  if (modeId === 'free-flight') return makeFreeFlightSortie();
  return null; // season sorties come from missions-season.js
}

// Captain Vessa Marr, Ember Post rival ash-runner. She flies a working
// circuit of the chain — thermal to thermal, village to village — on a
// deterministic schedule, crosses your sky, and remembers nothing: the
// mountains do the remembering for both of you. Pure state, no randomness.
export class RivalAshRunner {
  constructor() {
    this.name = 'Captain Vessa Marr';
    this.callsign = 'EMBER POST 2';
    this.x = -2600;
    this.y = 3300;
    this.alt = 1650;
    this.heading = 2.4;
    this.bank = 0.3;
    this.speed = 64;
    this.waypoint = 0;
    this.sightings = 0;
    this.announced = false;
    // Her circuit: thermal columns and villages, NW to SE and back.
    this.circuit = [
      { x: -7600, y: 7000, alt: 1500 }, { x: -5000, y: 4300, alt: 1350 },
      { x: -1900, y: 1900, alt: 1950 }, { x: 1400, y: -600, alt: 1250 },
      { x: 4300, y: -3000, alt: 1600 }, { x: 7000, y: -5600, alt: 1150 },
      { x: 9200, y: -8400, alt: 1400 }, { x: 5600, y: -2600, alt: 1500 },
      { x: 900, y: 2900, alt: 1100 }, { x: -3600, y: 5600, alt: 950 },
    ];
  }

  update(dt, player) {
    const target = this.circuit[this.waypoint % this.circuit.length];
    const bearing = Math.atan2(target.x - this.x, target.y - this.y);
    let err = bearing - this.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    this.bank += (clamp(err * 1.2, -0.62, 0.62) - this.bank) * Math.min(1, dt * 1.8);
    this.heading += clamp(Math.tan(this.bank) * 9.81 / this.speed, -0.5, 0.5) * dt;
    const climb = clamp((target.alt - this.alt) * 0.06, -4.5, 4.5);
    this.alt += climb * dt;
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.y += Math.cos(this.heading) * this.speed * dt;
    if (Math.hypot(target.x - this.x, target.y - this.y) < 650) this.waypoint += 1;
    // A sighting: she crosses within sight of the player.
    let sighting = false;
    if (player && !player.onGround) {
      const d = Math.hypot(this.x - player.x, this.y - player.y, this.alt - player.alt);
      if (d < 2600 && !this.announced) {
        this.announced = true;
        this.sightings += 1;
        sighting = true;
      } else if (d > 5200) {
        this.announced = false;
      }
    }
    return sighting;
  }

  // Put her on a photogenic crossing line ahead of the player (screenshots,
  // and the first minute of Free Flight so the sky is never empty).
  placeAheadOf(player, distance) {
    const d = distance || 1500;
    this.x = player.x + Math.sin(player.heading) * d - Math.cos(player.heading) * 300;
    this.y = player.y + Math.cos(player.heading) * d + Math.sin(player.heading) * 300;
    this.alt = player.alt + 90;
    this.heading = player.heading + 2.55; // crossing, nose toward frame-left
    this.bank = -0.42;
  }
}

export { villageById };
