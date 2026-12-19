// The flight model. Throttle and turn discipline are the game: speed bleeds in
// a climb and builds in a dive, bank turns you but costs lift, flaps slow the
// stall but drag, ash shakes and chokes, the 28 lava thermal columns hand
// back altitude to pilots who notice them, and crosswind gusts shove you off
// the strip line. Caldera Memory bends the air here: a mountain that knows
// your habits thickens its ash, leans its plume across your old line and lets
// its milked thermals go stale. Difficulty scales the damage surfaces take.
// State is one plain object; stepFlight advances it and reports what happened.

import { PLANE, clamp, wrapAngle } from './config.js';
import { terrainHeight, thermalLift, ashDensity } from './terrain-volcano.js';
import { handlingEffects, damageSurface } from './damage-surfaces.js';

export function freshPlane(field, fuelLitres) {
  return {
    x: field.x,
    y: field.y,
    alt: 0,
    heading: field.heading,
    pitch: 0,
    bank: 0,
    yawRate: 0,
    speed: 0,
    verticalSpeed: 0,
    throttle: 0,
    fuel: fuelLitres,
    engineHeat: 34,
    flaps: 0, // 0 up, 1 takeoff, 2 landing
    gearDown: true,
    onGround: true,
    stalled: false,
    spinning: false,
    spinTime: 0,
    ash: 0,
    thermal: 0,
    crosswind: 0,
    buffet: 0,
    gLoad: 1,
    airborneTime: 0,
  };
}

export function placeAirborne(plane, x, y, alt, heading, speed) {
  plane.x = x;
  plane.y = y;
  plane.alt = alt;
  plane.heading = heading;
  plane.speed = speed;
  plane.throttle = 0.72;
  plane.onGround = false;
  plane.pitch = 0.02;
  plane.bank = 0;
  plane.verticalSpeed = 0;
  return plane;
}

// Wind at the plane: sortie base wind plus gust wander that grows near ridges
// and inside ash. Returns the wind vector and the crosswind component.
export function windAt(plane, weather, time) {
  const gustPhase = Math.sin(time * 0.7 + plane.x * 0.0004) + 0.6 * Math.sin(time * 1.9 + plane.y * 0.0006);
  const ground = terrainHeight(plane.x, plane.y);
  const ridgeBoost = clamp((plane.alt - ground) < 260 ? 1.5 : 1, 1, 1.5);
  const speed = weather.windSpeed * (1 + 0.22 * gustPhase * weather.gust) * ridgeBoost;
  const dir = weather.windDir + 0.14 * Math.sin(time * 0.23) * weather.gust;
  const wx = Math.sin(dir) * speed;
  const wy = Math.cos(dir) * speed;
  const cross = wx * Math.cos(plane.heading) - wy * Math.sin(plane.heading);
  return { wx, wy, speed, dir, cross };
}

export function stallSpeedFor(plane, damage, effects) {
  const handling = handlingEffects(damage, effects);
  const flapHelp = plane.flaps === 2 ? 6.5 * effects.flapLiftMul : plane.flaps === 1 ? 3.2 : 0;
  const bankLoad = 1 / Math.max(0.45, Math.cos(plane.bank));
  return (PLANE.stallSpeed - flapHelp + handling.stallSpeedAdd) * Math.sqrt(bankLoad);
}

// Advance the plane one step. `input` carries stick, rudder and throttle
// intent; `events` collects strings the HUD and recorder react to.
export function stepFlight(plane, input, weather, damage, effects, time, dt, env) {
  const memory = env && env.memory ? env.memory : null;
  const damageMul = env && env.damageMul ? env.damageMul : 1;
  const mem = memory ? memory.modifiersAt(plane.x, plane.y) : null;
  const events = [];
  const handling = handlingEffects(damage, effects);
  const wind = windAt(plane, weather, time);
  plane.crosswind = wind.cross;

  // --- Throttle and engine -------------------------------------------------
  if (input.throttleDelta) plane.throttle = clamp(plane.throttle + input.throttleDelta * dt, 0, 1);
  if (input.throttleSet !== null && input.throttleSet !== undefined) plane.throttle = clamp(input.throttleSet, 0, 1);
  const fuelFlow = plane.fuel > 0 ? 1 : 0;
  if (plane.fuel <= 0 && plane.throttle > 0) events.push('fuel-empty');
  const power = plane.throttle * fuelFlow * handling.powerMul;
  plane.fuel = Math.max(0, plane.fuel - dt * (0.08 + plane.throttle * 0.85) * effects.fuelBurnMul);

  // Engine heat: full power in a slow climb cooks her; ash chokes cooling.
  // Caldera Memory: sample the plume where the mountain has leaned it, then
  // thicken the ash by how well it knows your habits.
  const ashSampleX = plane.x + (mem ? mem.shiftX : 0);
  const ashSampleY = plane.y + (mem ? mem.shiftY : 0);
  const ashNow = clamp(
    ashDensity(ashSampleX, ashSampleY, plane.alt, wind.wx * 0.06, wind.wy * 0.06, time) *
      weather.ash * (mem ? mem.ashMul : 1),
    0, 1.4,
  );
  plane.ash = ashNow;
  const heatIn = power * (plane.speed < 40 ? 2.6 : 1.32) * handling.heatMul * (1 + ashNow * 0.8);
  const heatOut = (1.05 + plane.speed * 0.017) * effects.coolingMul;
  plane.engineHeat = clamp(plane.engineHeat + (heatIn - heatOut) * dt * 1.15, 18, 118);
  if (plane.engineHeat > 100) {
    damageSurface(damage, 'engine', dt * 1.4 * damageMul, 'overheated in the climb', time);
    if (Math.random() < dt * 0.5) events.push('engine-overheat');
  }
  if (ashNow > 0.35) {
    damageSurface(damage, 'engine', dt * ashNow * 0.55 * effects.ashWearMul * damageMul, 'ash grit in the intakes', time);
  }

  // --- Attitude ------------------------------------------------------------
  const authority = clamp(plane.speed / 46, 0.25, 1.15);
  const targetBank = clamp(input.bank * PLANE.bankMax + handling.rollBias, -1.25, 1.25);
  plane.bank += (targetBank - plane.bank) * Math.min(1, dt * 3.4 * authority);
  const targetPitch = clamp(input.pitch, PLANE.pitchMin, PLANE.pitchMax);
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6 * authority);
  plane.yawRate = input.rudder * 0.24 * authority;

  // --- Speed: thrust, drag, gravity along the flight path ------------------
  const flapDrag = plane.flaps === 2 ? 0.2 : plane.flaps === 1 ? 0.09 : 0;
  const gearDrag = plane.gearDown ? PLANE.gearDrag * handling.gearDragMul : 0;
  const parasite = 0.00016 * plane.speed * plane.speed;
  const induced = plane.onGround ? 0 : 26 / Math.max(18, plane.speed) * (1 + Math.abs(plane.bank) * 1.6);
  const thrust = power * 7.4;
  const gravityAlong = -Math.sin(plane.pitch) * 9.81 * (plane.onGround ? 0.25 : 1);
  let accel = thrust - parasite * 14 - flapDrag * plane.speed * 0.16 - gearDrag * plane.speed * 0.12 - induced * 0.14 + gravityAlong;
  if (plane.onGround) accel -= plane.speed * 0.055; // rolling resistance
  plane.speed = clamp(plane.speed + accel * dt, 0, PLANE.neverExceed + 14);

  // --- Stall and spin --------------------------------------------------------
  const stallSpeed = stallSpeedFor(plane, damage, effects);
  const warnBand = effects.stallWarnEarly ? 9 : 5;
  plane.buffet = !plane.onGround && plane.speed < stallSpeed + warnBand
    ? clamp(1 - (plane.speed - stallSpeed) / warnBand, 0, 1)
    : 0;
  const wasStalled = plane.stalled;
  plane.stalled = !plane.onGround && plane.speed < stallSpeed && plane.alt > terrainHeight(plane.x, plane.y) + 12;
  if (plane.stalled && !wasStalled) events.push('stall-start');
  if (!plane.stalled && wasStalled && !plane.onGround) events.push('stall-recovered');
  if (plane.stalled && Math.abs(plane.bank) > 0.55 && Math.abs(input.rudder) > 0.5) {
    plane.spinning = true;
    plane.spinTime += dt;
  }
  if (plane.spinning) {
    plane.heading += dt * 2.4;
    plane.bank += (0.9 - plane.bank) * dt * 2;
    if (input.pitch < -0.1 && Math.abs(input.rudder) < 0.2) {
      plane.spinTime -= dt * 2;
      if (plane.spinTime <= 0) {
        plane.spinning = false;
        events.push('spin-recovered');
      }
    }
  } else {
    plane.spinTime = Math.max(0, plane.spinTime - dt);
  }

  // --- Turn, climb, position -------------------------------------------------
  const turnRate = plane.onGround
    ? input.rudder * 0.5 * clamp(plane.speed / 22, 0, 1)
    : Math.tan(plane.bank) * 9.81 / Math.max(24, plane.speed) + plane.yawRate * 0.35;
  plane.heading = wrapAngle(plane.heading + clamp(turnRate, -PLANE.turnRateMax * 1.5, PLANE.turnRateMax * 1.5) * dt);
  plane.gLoad = plane.onGround ? 1 : 1 / Math.max(0.4, Math.cos(plane.bank));

  // A milked thermal goes stale: memory scales the columns' lift down.
  const thermal = plane.onGround ? 0 : thermalLift(plane.x, plane.y, plane.alt) * (mem ? mem.thermalMul : 1);
  plane.thermal = thermal;
  let climb = Math.sin(plane.pitch) * plane.speed * handling.liftMul;
  climb += (power - 0.52) * 4.6 * clamp(plane.speed / 55, 0, 1.2) * (effects.climbMul || 1);
  climb += thermal;
  if (plane.stalled) climb -= 11 + (stallSpeed - plane.speed) * 0.7;
  if (plane.spinning) climb -= 16;
  // Ash turbulence: vertical kicks and roll shoves.
  if (ashNow > 0.15 && !plane.onGround) {
    const kick = Math.sin(time * 6.3 + plane.x * 0.01) * ashNow * 3.4;
    climb += kick;
    plane.bank += Math.sin(time * 4.7) * ashNow * dt * 0.55;
    if (ashNow > 0.72) {
      damageSurface(damage, 'wingL', (dt * 0.35 * damageMul) / effects.wingToughMul, 'ash turbulence', time);
      damageSurface(damage, 'wingR', (dt * 0.35 * damageMul) / effects.wingToughMul, 'ash turbulence', time);
    }
  }
  plane.verticalSpeed += (climb - plane.verticalSpeed) * Math.min(1, dt * 2.2);
  if (plane.onGround) plane.verticalSpeed = Math.max(0, plane.verticalSpeed);

  const vx = Math.sin(plane.heading) * plane.speed + wind.wx * (plane.onGround ? 0.12 : 0.82);
  const vy = Math.cos(plane.heading) * plane.speed + wind.wy * (plane.onGround ? 0.12 : 0.82);
  plane.x += vx * dt;
  plane.y += vy * dt;
  plane.alt += plane.verticalSpeed * dt;
  if (!plane.onGround) plane.airborneTime += dt;

  // Overspeed: surfaces complain, then bend.
  if (plane.speed > PLANE.neverExceed && !plane.onGround) {
    damageSurface(damage, 'flaps', dt * 2.2 * damageMul, 'overspeed flutter', time);
    if (Math.random() < dt) events.push('overspeed');
  }

  return { events, wind, stallSpeed };
}

// Rotate / lift off check, and the reverse: settling back onto the surface.
export function tryLiftOff(plane, surfaceAlt) {
  if (!plane.onGround) return false;
  if (plane.speed > 34 && plane.pitch > 0.06) {
    plane.onGround = false;
    plane.alt = surfaceAlt + 2;
    plane.verticalSpeed = 2.2;
    return true;
  }
  return false;
}

export function settleOnGround(plane, surfaceAlt) {
  plane.onGround = true;
  plane.alt = surfaceAlt;
  plane.verticalSpeed = 0;
  plane.pitch = Math.min(plane.pitch, 0.04);
  plane.bank *= 0.4;
  plane.stalled = false;
  plane.spinning = false;
}
