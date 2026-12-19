// Caldera Memory — the named mechanic of EMBERLINE. Every volcano remembers
// how you fly it. Lean on the same lava thermal or thread the same plume
// route again and again and that mountain answers: its ash thickens, its
// plume leans across your old line, and the thermal you milked goes stale.
// Vary the route — a fresh thermal column, a new approach sector, a gate on
// the far flank — and the mountain pays "fresh sky" ember marks instead.
// The memory is real state: it feeds the flight model's ash density and
// thermal lift, shows on the HUD while you fly, is written per-volcano in
// the debrief ledger, and persists in the career log between sorties.

import { clamp } from './config.js';
import { VOLCANOES, THERMAL_COLUMNS } from './terrain-volcano.js';

const SECTORS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

function freshVolcanoMemory(volcano) {
  return {
    name: volcano.name,
    visits: 0,          // sorties that came within the mountain's reach
    thermalUses: 0,     // times a thermal column here was ridden
    routeUses: 0,       // gates threaded / approaches flown here
    repeats: 0,         // same thermal or same sector used back-to-back
    freshSky: 0,        // fresh-sky bonuses earned here
    familiarity: 0,     // 0..1 — how well the mountain knows your habits
    lastThermalId: null,
    lastSector: -1,
    streak: 0,          // consecutive repeats of the same habit
  };
}

export class CalderaMemory {
  constructor(saved) {
    this.byName = {};
    for (const v of VOLCANOES) this.byName[v.name] = freshVolcanoMemory(v);
    if (saved && typeof saved === 'object') {
      for (const v of VOLCANOES) {
        if (saved[v.name]) Object.assign(this.byName[v.name], saved[v.name]);
      }
    }
    this.freshSkyMarks = 0;   // earned this sortie
    this.freshSkyCount = 0;
    this.repeatWarnings = 0;
    this.gatesThreaded = 0;
    this.thermalCooldown = 0;
    this.routeCooldown = 0;
    this.visitedThisSortie = new Set();
    this.events = [];         // {kind:'fresh'|'repeat', text} for HUD/debrief
    this.nearest = null;      // {volcano, memory, distance} refreshed in observe()
  }

  serialize() {
    const out = {};
    for (const v of VOLCANOES) out[v.name] = { ...this.byName[v.name] };
    return out;
  }

  beginSortie() {
    this.freshSkyMarks = 0;
    this.freshSkyCount = 0;
    this.repeatWarnings = 0;
    this.gatesThreaded = 0;
    this.thermalCooldown = 0;
    this.routeCooldown = 0;
    this.visitedThisSortie = new Set();
    this.events = [];
  }

  nearestVolcano(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const v of VOLCANOES) {
      const d = Math.hypot(x - v.x, y - v.y);
      if (d < bestD) { bestD = d; best = v; }
    }
    return { volcano: best, memory: this.byName[best.name], distance: bestD };
  }

  // How a remembered mountain bends the air at a position. The flight model
  // multiplies its ash density by ashMul, shifts the plume sample point by
  // (shiftX, shiftY) so the plume leans across your habitual line, and
  // scales thermal lift by thermalMul — a milked thermal goes stale.
  modifiersAt(x, y) {
    const { volcano, memory, distance } = this.nearestVolcano(x, y);
    const reach = volcano.radius * 1.5;
    if (distance > reach) return { ashMul: 1, thermalMul: 1, shiftX: 0, shiftY: 0, volcano, memory };
    const f = memory.familiarity;
    const lean = f * 620; // metres the plume leans toward your old route
    const dx = x - volcano.x;
    const dy = y - volcano.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    return {
      ashMul: 1 + f * 0.85,
      thermalMul: 1 - f * 0.38,
      shiftX: (-dx / d) * lean,
      shiftY: (-dy / d) * lean,
      volcano,
      memory,
    };
  }

  sectorOf(volcano, x, y) {
    const a = Math.atan2(x - volcano.x, y - volcano.y); // 0 = north of the crater
    return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  }

  nearestThermalColumn(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const c of THERMAL_COLUMNS) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return { column: best, distance: bestD };
  }

  // Register one habit — riding a thermal, threading a gate, flying an
  // approach sector. Repeating the last habit at the same mountain raises
  // familiarity (thicker ash, leaning plume, staler thermal). Breaking the
  // habit earns fresh-sky marks and lets the mountain forget a little.
  registerHabit(memory, volcano, habitKey, kind, freshSkyMul) {
    const lastKey = kind === 'thermal' ? memory.lastThermalId : memory.lastSector;
    let event = null;
    if (lastKey === habitKey) {
      memory.repeats += 1;
      memory.streak += 1;
      memory.familiarity = clamp(memory.familiarity + 0.09 + memory.streak * 0.03, 0, 1);
      this.repeatWarnings += 1;
      event = {
        kind: 'repeat',
        text: volcano.name + ' remembers that ' + kind + ' — ash thickening (+' +
          Math.round(memory.familiarity * 85) + '%), plume leaning across your line',
      };
    } else if (lastKey !== null && lastKey !== -1) {
      const marks = Math.round(45 * (freshSkyMul || 1));
      memory.freshSky += 1;
      memory.streak = 0;
      memory.familiarity = clamp(memory.familiarity - 0.06, 0, 1);
      this.freshSkyMarks += marks;
      this.freshSkyCount += 1;
      event = {
        kind: 'fresh',
        marks,
        text: 'Fresh sky over ' + volcano.name + ' — new ' + kind + ', +' + marks + ' ember marks',
      };
    } else {
      memory.familiarity = clamp(memory.familiarity + 0.02, 0, 1);
    }
    if (kind === 'thermal') memory.lastThermalId = habitKey;
    else memory.lastSector = habitKey;
    if (event) this.events.push(event);
    return event;
  }

  // Called every flight step. Watches which thermal column is lifting the
  // plane and which approach sector it is flying, and feeds both habits to
  // the mountain that owns them. Returns events for the HUD to announce.
  observe(plane, dt, freshSkyMul) {
    const out = [];
    this.thermalCooldown = Math.max(0, this.thermalCooldown - dt);
    this.routeCooldown = Math.max(0, this.routeCooldown - dt);
    const near = this.nearestVolcano(plane.x, plane.y);
    this.nearest = near;
    if (plane.onGround || near.distance > near.volcano.radius * 1.6) return out;
    if (!this.visitedThisSortie.has(near.volcano.name)) {
      this.visitedThisSortie.add(near.volcano.name);
      near.memory.visits += 1;
    }
    // Riding a thermal column: a habit the mountain can learn.
    if (plane.thermal > 1.6 && this.thermalCooldown <= 0) {
      const { column, distance } = this.nearestThermalColumn(plane.x, plane.y);
      if (column && distance < column.radius * 1.35) {
        const owner = VOLCANOES.find((v) => v.name === column.volcano) || near.volcano;
        const memory = this.byName[owner.name];
        memory.thermalUses += 1;
        const event = this.registerHabit(memory, owner, column.id, 'thermal', freshSkyMul);
        if (event) out.push(event);
        this.thermalCooldown = 14;
      }
    }
    // Approach sector: checked on a slower clock so one pass = one habit.
    if (this.routeCooldown <= 0 && near.distance < near.volcano.radius * 1.15) {
      const sector = this.sectorOf(near.volcano, plane.x, plane.y);
      near.memory.routeUses += 1;
      const event = this.registerHabit(near.memory, near.volcano, sector, 'route', freshSkyMul);
      if (event && event.kind === 'fresh') out.push(event);
      this.routeCooldown = 26;
    }
    return out;
  }

  // Threading a plume gate is a route habit too — the same gate twice in a
  // row is exactly what the mountain learns to punish.
  noteGateThreaded(gate, freshSkyMul) {
    this.gatesThreaded += 1;
    const volcano = VOLCANOES.find((v) => v.name === gate.volcano) || this.nearestVolcano(gate.x, gate.y).volcano;
    const memory = this.byName[volcano.name];
    memory.routeUses += 1;
    return this.registerHabit(memory, volcano, gate.sector, 'route', freshSkyMul);
  }

  // One-line HUD state for the mountain currently watching you.
  hudState() {
    if (!this.nearest) return null;
    const { volcano, memory, distance } = this.nearest;
    return {
      name: volcano.name,
      distance,
      familiarity: memory.familiarity,
      ashBonusPct: Math.round(memory.familiarity * 85),
      thermalStalePct: Math.round(memory.familiarity * 38),
      streak: memory.streak,
      freshSkyMarks: this.freshSkyMarks,
      freshSkyCount: this.freshSkyCount,
      advice: memory.familiarity > 0.55
        ? 'It knows your line — vary the route'
        : memory.familiarity > 0.25
          ? 'It is learning you — fresh sky pays'
          : 'Fresh sky: new routes pay marks',
    };
  }

  // Per-volcano ledger rows for the debrief.
  ledger() {
    return VOLCANOES.map((v) => {
      const m = this.byName[v.name];
      return {
        name: v.name,
        visits: m.visits,
        thermalUses: m.thermalUses,
        routeUses: m.routeUses,
        repeats: m.repeats,
        freshSky: m.freshSky,
        familiarity: m.familiarity,
        lastSector: m.lastSector >= 0 ? SECTORS[m.lastSector] : '—',
        mood: m.familiarity > 0.55 ? 'knows your line' : m.familiarity > 0.25 ? 'learning you' : m.visits ? 'fresh sky' : 'unflown',
      };
    });
  }

  summaryLine() {
    const known = this.ledger().filter((r) => r.familiarity > 0.25).map((r) => r.name.replace('Mount ', ''));
    return 'Caldera Memory: ' + this.freshSkyCount + ' fresh-sky bonuses (+' + this.freshSkyMarks +
      ' marks), ' + this.repeatWarnings + ' repeated habits punished' +
      (known.length ? '; ' + known.join(', ') + ' now know your line' : '; no mountain knows your line yet');
  }
}
