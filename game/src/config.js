// EMBERLINE — shared constants: the Caldera Chain at dusk, one palette, one set of
// flight numbers every other module agrees on. Nothing here mutates at runtime.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The world is a square of open sea with a chain of volcanic islands running
// north-west to south-east. Units are metres; altitude is metres above the lagoon.
export const WORLD_SIZE = 24000;
export const WORLD_HALF = WORLD_SIZE / 2;
export const SEA_LEVEL = 0;

// Dusk palette. Ember orange sky, basalt ridges, teal lagoon, amber instruments.
// Every renderer pulls from here so the whole game reads as one place at one hour.
export const PALETTE = {
  skyTop: '#2b1030',
  skyMid: '#7a2440',
  skyLow: '#e85d2a',
  skyHorizon: '#ffb347',
  sunCore: '#fff3c4',
  sunGlow: '#ff8c42',
  cloudDark: '#3a1630',
  cloudLit: '#c94f38',
  seaDeep: '#0b3d4a',
  seaLagoon: '#12808a',
  seaShallow: '#3ec6b8',
  seaFoam: '#d8fff4',
  sandAsh: '#8a7a68',
  scrub: '#4a5d3a',
  scrubDry: '#7a6a3a',
  basalt: '#3a3238',
  basaltLight: '#5c4a4a',
  ashSlope: '#6e5a52',
  craterRock: '#2a2026',
  lavaHot: '#ffd23e',
  lava: '#ff6a1a',
  lavaCool: '#c22e12',
  ashPlume: '#4a3a42',
  ashPlumeLit: '#9a6a5e',
  gaugeFace: '#17120e',
  gaugeRim: '#8a6a3a',
  gaugeAmber: '#ffb347',
  gaugeGreen: '#7ee787',
  gaugeRed: '#ff5a4a',
  gaugeCream: '#ffe8c4',
  panelDark: '#241a16',
  panelEdge: '#4a3428',
  hudText: '#ffe8c4',
  hudDim: '#c9a87a',
  ringGold: '#ffd23e',
  ringNext: '#7ee787',
  markerRed: '#ff5a4a',
  markerTeal: '#3ec6b8',
  paper: '#f2e3c8',
  ink: '#2a1c14',
};

// Flight numbers for the twin-prop rescue plane "Cinder Moth".
export const PLANE = {
  name: 'Cinder Moth',
  stallSpeed: 26,        // m/s indicated; below this the wing lets go
  cruiseSpeed: 62,       // m/s at climb power
  maxSpeed: 96,          // m/s flat out, clean
  neverExceed: 118,      // m/s; surfaces start complaining past this
  maxThrottle: 1,
  idleThrottle: 0.08,
  climbRateBest: 9.5,    // m/s at best-climb speed, full power, sea level
  turnRateMax: 0.62,     // rad/s at full bank, cruise speed
  bankMax: 1.05,         // rad
  pitchMax: 0.52,        // rad up
  pitchMin: -0.46,       // rad down
  fuelCapacity: 420,     // litres
  fuelBurnCruise: 0.62,  // litres per second at cruise power
  engineHeatMax: 100,
  gearDrag: 0.16,
  flapLift: 0.22,
  flapDrag: 0.2,
};

// Weather numbers: ash, thermals, crosswind. Sorties scale these, never replace them.
export const WEATHER = {
  thermalStrength: 7.5,    // m/s of lift at the heart of a lava thermal
  thermalRadius: 520,      // metres
  ashTurbulence: 1.0,      // multiplier inside a plume
  gustBase: 2.2,           // m/s crosswind wander
  frontSpeed: 14,          // m/s an eruption front crawls across the chain
};

// Scoring: a sortie pays in "ember marks", spent in the refit hangar.
export const SCORE = {
  ringThreaded: 120,
  podOnTarget: 260,
  podNear: 120,
  winchRescue: 340,
  photoPass: 200,
  greaserBonus: 180,
  firmBonus: 80,
  divertSafe: 150,
  pushThrough: 300,
  featBonus: 100,
  freshSky: 45,       // Caldera Memory: a route the mountain has not learned
  plumeGate: 60,      // threading one of the 108 plume gates
};

// Camera. Chase sits behind and above the tail; cockpit sits at the pilot's eyes
// with the panel filling the lower frame. C toggles, and the game remembers.
export const CAMERA = {
  chaseBack: 26,
  chaseUp: 7,
  cockpitForward: 2.2,
  fov: 1.15,             // radians, horizontal
  horizonBase: 0.42,     // fraction of screen height where the horizon rests level
};

export const KEYS_HELP = [
  ['W / S or ↑ / ↓', 'pitch nose down / up (stick)'],
  ['A / D or ← / →', 'bank left / right, turns the plane'],
  ['Q / E', 'rudder yaw, sideslip for crosswind'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['1–0', 'throttle detents 10%…100%'],
  ['F', 'flaps cycle up → takeoff → landing'],
  ['G', 'gear / pontoons up-down'],
  ['Space', 'drop supply pod / lower winch / shutter'],
  ['C', 'cockpit ↔ chase camera'],
  ['M', 'minimap large / small'],
  ['P or Esc', 'pause'],
  ['R', 'restart sortie'],
  ['Mouse', 'click buttons; drag in flight to look around'],
  ['Menu', 'mode + difficulty buttons on the season map'],
];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingDeg(rad) {
  let d = Math.round((rad * 180) / Math.PI) % 360;
  if (d < 0) d += 360;
  return d === 0 ? 360 : d;
}

export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}

export function formatAlt(metres) {
  return Math.round(metres).toLocaleString('en-US') + ' m';
}

export function formatSpeed(ms) {
  return Math.round(ms * 1.94384) + ' kt';
}
