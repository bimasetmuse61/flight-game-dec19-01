// The season: twelve sorties over the Caldera Chain, each a different job.
// Ring runs teach the wing, then pods, winches, crosswind strips, ash threading,
// a timed medevac, photo passes, and a final evacuation ahead of the front.
// Objectives are plain data; main.js flies them, the briefing quotes them.

import { fieldById, villageById } from './terrain-volcano.js';

// Objective kinds the engine knows how to judge:
//   ring    — thread a floating ring (position + altitude + radius)
//   drop    — release a supply pod that lands near a village marker
//   winch   — hover slow and low over a stranded party, hold to lift them
//   photo   — fly a steady pass through a photo gate at the asked altitude
//   land    — put the plane down on a named field and stop
//   ashgate — thread a ring inside an ash plume (turbulence, grit, heat)

function ring(x, y, alt, label) {
  return { kind: 'ring', x, y, alt, radius: 95, label };
}
function ashgate(x, y, alt, label) {
  return { kind: 'ashgate', x, y, alt, radius: 105, label };
}
function drop(villageId, label) {
  const v = villageById(villageId);
  return { kind: 'drop', x: v.x, y: v.y, alt: 0, radius: 240, villageId, label };
}
function winch(x, y, label, party) {
  return { kind: 'winch', x, y, alt: 0, radius: 150, label, party };
}
function photo(x, y, alt, label) {
  return { kind: 'photo', x, y, alt, radius: 170, label };
}
function land(fieldId, label) {
  const f = fieldById(fieldId);
  return { kind: 'land', x: f.x, y: f.y, alt: 0, radius: 0, fieldId, label };
}

export const SORTIES = [
  {
    id: 's01-first-light',
    title: 'First Light over Sari',
    kind: 'ring run',
    startField: 'tembu-lagoon',
    briefing: 'Dawn patrol. Thread the three survey rings over the lagoon, then put her down on the Sari rim strip. Gentle air, no ash — learn what the wing wants.',
    weather: { windDir: 4.2, windSpeed: 3, gust: 0.4, ash: 0.2 },
    parTime: 300,
    objectives: [
      ring(-4700, 5900, 420, 'Lagoon survey ring'),
      ring(-5900, 6500, 560, 'Reef survey ring'),
      ring(-6900, 6750, 780, 'Sari shoulder ring'),
      land('sari-rim', 'Land on Sari Rim Strip'),
    ],
  },
  {
    id: 's02-water-filters',
    title: 'Water Filters for Sari Village',
    kind: 'supply-pod airdrop',
    startField: 'sari-rim',
    briefing: 'Sari Ash Village is drinking grit. Carry two filter pods over the crater shoulder and drop them on the orange marker. Lead the target — pods fall with your speed.',
    weather: { windDir: 4.6, windSpeed: 4, gust: 0.6, ash: 0.3 },
    parTime: 330,
    pods: 3,
    objectives: [
      ring(-7900, 7300, 980, 'Crater shoulder ring'),
      drop('v-sari', 'Drop filter pod on Sari marker'),
      drop('v-sari', 'Drop second filter pod'),
      land('tembu-lagoon', 'Land at Tembu Lagoon Pontoons'),
    ],
  },
  {
    id: 's03-climbers-tembu',
    title: 'Climbers on the Tembu Flank',
    kind: 'winch rescue',
    startField: 'tembu-lagoon',
    briefing: 'Two climbers are stranded on a ledge above the ash gullies. Slow to a hover over the flare, hold her steady, and the winch does the rest. Too fast and the cable swings them into the rock.',
    weather: { windDir: 3.9, windSpeed: 5, gust: 0.8, ash: 0.4 },
    parTime: 360,
    objectives: [
      ring(-4500, 4900, 700, 'Flank approach ring'),
      winch(-5050, 4520, 'Winch the climbers off the ledge', 'two climbers'),
      land('kaldera-lagoon', 'Land at Kaldera Lagoon Pontoons'),
    ],
  },
  {
    id: 's04-crosswind-kaldera',
    title: 'Crosswind at Kaldera Rim',
    kind: 'crosswind strip landing',
    startField: 'kaldera-lagoon',
    briefing: 'The rim strip wind is across the strip and gusting off the crater. Crab into it, kick her straight with rudder at the flare, and mind the drop beyond the far threshold.',
    weather: { windDir: 2.1, windSpeed: 11, gust: 1.6, ash: 0.5 },
    parTime: 300,
    objectives: [
      ring(-300, 2700, 620, 'Downwind ring'),
      ring(-900, 2520, 900, 'Final approach ring'),
      land('kaldera-rim', 'Land on Kaldera Rim Strip in the crosswind'),
    ],
  },
  {
    id: 's05-medicine-bowl',
    title: 'Medicine for the Bowl Village',
    kind: 'supply-pod airdrop',
    startField: 'kaldera-rim',
    briefing: 'Kaldera Bowl Village needs medicine crates before the plume thickens. Two drops into the bowl, then out over the lagoon. The crater thermal will try to lift you — use it or fight it.',
    weather: { windDir: 4.9, windSpeed: 5, gust: 0.9, ash: 0.7 },
    parTime: 380,
    pods: 4,
    objectives: [
      ashgate(-1650, 1900, 1500, 'Ash gate over the bowl'),
      drop('v-kaldera', 'Drop medicine crate into the bowl'),
      drop('v-kaldera', 'Drop second medicine crate'),
      land('kaldera-lagoon', 'Land at Kaldera Lagoon Pontoons'),
    ],
  },
  {
    id: 's06-ash-thread',
    title: 'Threading the Kaldera Plume',
    kind: 'ash-plume threading',
    startField: 'kaldera-lagoon',
    briefing: 'The survey team wants plume samples: three gates inside the ash column itself. Grit eats engines and turbulence eats altitude. Ash filters earn their keep today.',
    weather: { windDir: 5.3, windSpeed: 6, gust: 1.1, ash: 1.0 },
    parTime: 400,
    objectives: [
      ashgate(-1500, 1750, 1650, 'Plume gate one, lower ash'),
      ashgate(-2050, 1350, 2050, 'Plume gate two, the column heart'),
      ashgate(-2600, 900, 1750, 'Plume gate three, downwind edge'),
      land('roko-rim', 'Land on Roko Rim Strip'),
    ],
  },
  {
    id: 's07-tarpaulins-roko',
    title: 'Tarpaulins for Roko Slope',
    kind: 'supply-pod airdrop',
    startField: 'roko-rim',
    briefing: 'Rain is coming behind the ash. Roko Slope Village needs tarpaulins over the roofs before dark. One careful drop, then a lagoon landing among the stilt houses.',
    weather: { windDir: 4.0, windSpeed: 6, gust: 0.9, ash: 0.5 },
    parTime: 340,
    pods: 3,
    objectives: [
      ring(1500, -700, 760, 'Slope approach ring'),
      drop('v-roko', 'Drop tarpaulin pod on Roko marker'),
      ring(2100, 500, 520, 'Lagoon return ring'),
      land('wena-lagoon', 'Land at Wena Lagoon Pontoons'),
    ],
  },
  {
    id: 's08-medevac-wena',
    title: 'Medevac: the Wena Crater',
    kind: 'timed medevac',
    startField: 'wena-lagoon',
    briefing: 'A crater guide has a broken leg and the light is going. Winch him off the Wena rim and race the clock back to the pontoons. Every minute counts; so does a gentle touchdown.',
    weather: { windDir: 4.4, windSpeed: 7, gust: 1.0, ash: 0.8 },
    parTime: 300,
    timed: true,
    objectives: [
      ring(5000, -2600, 900, 'Rim approach ring'),
      winch(4380, -3220, 'Winch the injured guide off the rim', 'the injured guide'),
      ring(5400, -2300, 640, 'Lagoon sprint ring'),
      land('wena-lagoon', 'Land at Wena Lagoon Pontoons, gently'),
    ],
  },
  {
    id: 's09-photo-lava',
    title: 'Photo Pass: the Lava Seams',
    kind: 'photo passes',
    startField: 'wena-lagoon',
    briefing: 'Geologists want the Wena lava seams photographed at dusk, low and steady. Three photo gates at the asked heights. Wings level, speed steady, shutter on Space.',
    weather: { windDir: 4.7, windSpeed: 4, gust: 0.5, ash: 0.6 },
    parTime: 420,
    objectives: [
      photo(4650, -2950, 1180, 'Photo gate: north seams at 1,180 m'),
      photo(4000, -3600, 1050, 'Photo gate: crater bowl at 1,050 m'),
      photo(4650, -3750, 1250, 'Photo gate: south seams at 1,250 m'),
      land('palu-rim', 'Land on Palu Rim Strip'),
    ],
  },
  {
    id: 's10-front-closes-palu',
    title: 'The Front Closes Palu',
    kind: 'divert-or-push',
    startField: 'palu-rim',
    briefing: 'An eruption front is crawling down the chain and Palu will close behind you. Deliver batteries to Palu village, then choose: divert to the lagoon, or push through the ash to Nira. Both pay; only one is wise.',
    weather: { windDir: 5.0, windSpeed: 8, gust: 1.4, ash: 1.0 },
    parTime: 460,
    pods: 3,
    front: { fromField: 'palu-rim', closesAt: 150, pushField: 'nira-lagoon', divertField: 'wena-lagoon' },
    objectives: [
      drop('v-palu', 'Drop battery pod on Palu marker'),
      ashgate(7600, -6400, 1100, 'Ash gate on the push route'),
      land('nira-lagoon', 'Land at Nira Lagoon Pontoons — or divert'),
    ],
  },
  {
    id: 's11-blankets-nira',
    title: 'Blankets for the Nira Bowl',
    kind: 'winch + airdrop',
    startField: 'nira-lagoon',
    briefing: 'Nira Bowl Village is cold and a surveyor is stuck on the outer rim. Drop the blankets, winch the surveyor, and bring everyone home before the plume leans over the lagoon.',
    weather: { windDir: 4.1, windSpeed: 6, gust: 1.0, ash: 0.7 },
    parTime: 480,
    pods: 3,
    objectives: [
      ring(8600, -8200, 900, 'Bowl approach ring'),
      drop('v-nira', 'Drop blanket pod into the Nira bowl'),
      winch(9050, -8450, 'Winch the surveyor off the outer rim', 'the surveyor'),
      land('nira-lagoon', 'Land at Nira Lagoon Pontoons'),
    ],
  },
  {
    id: 's12-evacuation',
    title: 'Evacuation: the Last Light',
    kind: 'eruption evacuation',
    startField: 'kaldera-lagoon',
    briefing: 'Kaldera is going up. The bowl village is evacuating to the rim strip and the front will close it. Winch the last family off the bowl floor, thread the ash, and land on the rim before it closes — or divert and live.',
    weather: { windDir: 5.2, windSpeed: 9, gust: 1.7, ash: 1.0 },
    parTime: 540,
    timed: true,
    front: { fromField: 'kaldera-rim', closesAt: 330, pushField: 'kaldera-rim', divertField: 'kaldera-lagoon' },
    objectives: [
      ashgate(-1400, 2100, 1550, 'Ash gate into the bowl'),
      winch(-1980, 1180, 'Winch the last family off the bowl floor', 'the last family'),
      ashgate(-1200, 2250, 1400, 'Ash gate out, front behind you'),
      land('kaldera-rim', 'Land on Kaldera Rim Strip before it closes — or divert'),
    ],
  },
];

export function sortieByIndex(i) {
  return SORTIES[Math.max(0, Math.min(SORTIES.length - 1, i))];
}

// Fuel planner maths for the briefing screen: route length through every
// objective, burn at cruise with a reserve, and the honest recommendation.
export function planFuel(sortie, refitEffects) {
  const start = fieldById(sortie.startField);
  let dist = 0;
  let px = start.x;
  let py = start.y;
  for (const o of sortie.objectives) {
    dist += Math.hypot(o.x - px, o.y - py);
    px = o.x;
    py = o.y;
  }
  const detour = 1.35; // nobody flies the straight line in ash
  const cruiseMs = 62;
  const minutes = (dist * detour) / cruiseMs / 60;
  const burnPerMin = 37 * (refitEffects && refitEffects.fuelBurnMul ? refitEffects.fuelBurnMul : 1);
  const trip = minutes * burnPerMin;
  const reserve = 90;
  const recommended = Math.min(420, Math.ceil((trip + reserve) / 10) * 10);
  return {
    routeKm: dist / 1000,
    minutes,
    tripLitres: trip,
    reserveLitres: reserve,
    recommended,
    tight: recommended > 360,
  };
}

export const SORTIE_KINDS = [
  'ring run',
  'supply-pod airdrop',
  'winch rescue',
  'crosswind strip landing',
  'ash-plume threading',
  'timed medevac',
  'photo passes',
  'divert-or-push',
  'eruption evacuation',
];
