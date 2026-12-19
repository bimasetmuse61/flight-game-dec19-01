// The refit hangar and the pilot's career. Eighteen refits bought with ember
// marks between sorties, twenty feats pinned to the hangar wall, and a career
// log that remembers every landing you greased and every wing you bent.
// Effects are multipliers the flight model reads; nothing here is decorative.

export const REFITS = [
  { id: 'ash-filters', name: 'Ash Filters', cost: 300, slot: 'engine', blurb: 'Grit screens for both intakes. Ash wears the engine half as fast.', effects: { ashWearMul: 0.5 } },
  { id: 'reinforced-pontoons', name: 'Reinforced Pontoons', cost: 260, slot: 'gear', blurb: 'Double-skinned floats. Lagoon arrivals forgive a firmer hand.', effects: { gearToughMul: 1.6 } },
  { id: 'big-pod-bay', name: 'Bigger Pod Bay', cost: 280, slot: 'cargo', blurb: 'Two extra supply pods in the belly bay, every sortie.', effects: { extraPods: 2 } },
  { id: 'thermal-scanner', name: 'Thermal Scanner', cost: 340, slot: 'avionics', blurb: 'Paints rising air on the minimap. Free altitude, honestly earned.', effects: { thermalScanner: 1 } },
  { id: 'wing-spar', name: 'Strengthened Wing Spar', cost: 380, slot: 'wing', blurb: 'Wings shrug off ash turbulence and the odd tree.', effects: { wingToughMul: 1.5 } },
  { id: 'cowl-flaps', name: 'Cowl Flaps', cost: 240, slot: 'engine', blurb: 'Open them in the climb: engine heat bleeds away a third faster.', effects: { coolingMul: 1.35 } },
  { id: 'long-range-tanks', name: 'Long-Range Tanks', cost: 420, slot: 'fuel', blurb: 'Wingtip tanks, 140 more litres for the long chain hops.', effects: { fuelCapacityBonus: 140 } },
  { id: 'lean-mixture', name: 'Lean-Mixture Kit', cost: 320, slot: 'fuel', blurb: 'Careful leaning burns 18% less at cruise.', effects: { fuelBurnMul: 0.82 } },
  { id: 'winch-motor', name: 'Fast Winch Motor', cost: 300, slot: 'cargo', blurb: 'Lifts a stranded party in two-thirds the hover time.', effects: { winchSpeedMul: 1.5 } },
  { id: 'pod-guidance', name: 'Pod Guidance Fins', cost: 360, slot: 'cargo', blurb: 'Finned pods drift toward the marker. Drops judge kinder.', effects: { podGuide: 1 } },
  { id: 'stall-vanes', name: 'Stall Warning Vanes', cost: 220, slot: 'avionics', blurb: 'The horn sounds earlier and the buffet warns sooner.', effects: { stallWarnEarly: 1 } },
  { id: 'gps-compass', name: 'Gyro Compass', cost: 200, slot: 'avionics', blurb: 'Heading needle stops wandering in ash turbulence.', effects: { gyroCompass: 1 } },
  { id: 'flap-seals', name: 'Flap Gap Seals', cost: 230, slot: 'wing', blurb: 'Landing flaps bite harder: slower, steeper, shorter.', effects: { flapLiftMul: 1.3 } },
  { id: 'prop-tips', name: 'Scimitar Prop Tips', cost: 390, slot: 'engine', blurb: 'More bite at climb power, a touch more speed flat out.', effects: { powerMul: 1.09 } },
  { id: 'hull-plating', name: 'Basalt Hull Plating', cost: 330, slot: 'gear', blurb: 'Belly plates for rim strips littered with sharp rock.', effects: { hullToughMul: 1.5 } },
  { id: 'night-gauges', name: 'Brightened Gauges', cost: 180, slot: 'avionics', blurb: 'Amber dials you can read through ash-dimmed dusk.', effects: { brightGauges: 1 } },
  { id: 'cargo-nets', name: 'Cargo Nets + Trim', cost: 210, slot: 'cargo', blurb: 'Loads stay put; the plane trims itself after a drop.', effects: { trimAfterDrop: 1 } },
  { id: 'rescue-hoist-light', name: 'Hoist Searchlight', cost: 250, slot: 'avionics', blurb: 'A beam under the belly. Winch targets glow through the murk.', effects: { hoistLight: 1 } },
];

export function refitById(id) {
  return REFITS.find((r) => r.id === id);
}

// Fold owned refits into the effect table the flight model reads each step.
export function combineEffects(ownedIds) {
  const fx = {
    ashWearMul: 1,
    gearToughMul: 1,
    extraPods: 0,
    thermalScanner: 0,
    wingToughMul: 1,
    coolingMul: 1,
    fuelCapacityBonus: 0,
    fuelBurnMul: 1,
    winchSpeedMul: 1,
    podGuide: 0,
    stallWarnEarly: 0,
    gyroCompass: 0,
    flapLiftMul: 1,
    powerMul: 1,
    hullToughMul: 1,
    brightGauges: 0,
    trimAfterDrop: 0,
    hoistLight: 0,
  };
  for (const id of ownedIds) {
    const refit = refitById(id);
    if (!refit) continue;
    for (const [key, value] of Object.entries(refit.effects)) {
      if (key.endsWith('Mul')) fx[key] *= value;
      else fx[key] += value;
    }
  }
  return fx;
}

// Twenty feats. Each checks the career + last sortie and pays ember marks once.
export const FEATS = [
  { id: 'first-greaser', name: 'First Greaser', blurb: 'Land so gently the pontoons barely sigh.', test: (c) => c.greasers >= 1 },
  { id: 'grease-x5', name: 'Silk Hands', blurb: 'Five greaser landings in a career.', test: (c) => c.greasers >= 5 },
  { id: 'ring-10', name: 'Ring Runner', blurb: 'Thread ten rings and ash gates.', test: (c) => c.rings >= 10 },
  { id: 'ring-30', name: 'Needle Threader', blurb: 'Thread thirty rings and ash gates.', test: (c) => c.rings >= 30 },
  { id: 'pod-eye', name: 'Dead-Eye Dropper', blurb: 'Three pods dead on the marker.', test: (c) => c.podsOnTarget >= 3 },
  { id: 'winch-3', name: 'Hoist Hand', blurb: 'Winch three parties off the rock.', test: (c) => c.winches >= 3 },
  { id: 'winch-8', name: 'Angel of the Rim', blurb: 'Winch eight parties off the rock.', test: (c) => c.winches >= 8 },
  { id: 'ash-diver', name: 'Ash Diver', blurb: 'Spend a full minute inside ash plumes.', test: (c) => c.ashSeconds >= 60 },
  { id: 'thermal-rider', name: 'Thermal Rider', blurb: 'Gain 800 m in lava thermals, engine idle.', test: (c) => c.thermalGain >= 800 },
  { id: 'push-through', name: 'Push-Through Pilot', blurb: 'Push through a closing front and land beyond it.', test: (c) => c.pushThroughs >= 1 },
  { id: 'wise-divert', name: 'Wise Divert', blurb: 'Divert around a front and bring her home whole.', test: (c) => c.diverts >= 1 },
  { id: 'crosswind', name: 'Crosswind Artist', blurb: 'Land on a rim strip in 10 m/s of crosswind.', test: (c) => c.crosswindLandings >= 1 },
  { id: 'photo-eye', name: 'Survey Eye', blurb: 'Five steady photo passes.', test: (c) => c.photos >= 5 },
  { id: 'fuel-miser', name: 'Fuel Miser', blurb: 'Finish a sortie with 150 litres still aboard.', test: (c) => c.bestFuelRemaining >= 150 },
  { id: 'stall-recovery', name: 'Spin Doctor', blurb: 'Recover from a full stall and fly on.', test: (c) => c.stallRecoveries >= 1 },
  { id: 'season-half', name: 'Half the Season', blurb: 'Complete six sorties.', test: (c) => c.sortiesDone >= 6 },
  { id: 'season-full', name: 'Keeper of the Chain', blurb: 'Complete all twelve sorties.', test: (c) => c.sortiesDone >= 12 },
  { id: 'unbent', name: 'Unbent', blurb: 'Finish three sorties with no surface damage.', test: (c) => c.cleanSorties >= 3 },
  { id: 'night-owl', name: 'Last Light', blurb: 'Land after the sun touches the lagoon.', test: (c) => c.duskLandings >= 1 },
  { id: 'marks-5000', name: 'Ember Baron', blurb: 'Earn 5,000 ember marks in a career.', test: (c) => c.marksEarned >= 5000 },
];

export function freshCareer() {
  return {
    marks: 350,
    marksEarned: 0,
    sortiesDone: 0,
    sortiesFlown: 0,
    rings: 0,
    podsOnTarget: 0,
    podsDropped: 0,
    winches: 0,
    photos: 0,
    greasers: 0,
    firmLandings: 0,
    hardLandings: 0,
    crashes: 0,
    ashSeconds: 0,
    thermalGain: 0,
    pushThroughs: 0,
    diverts: 0,
    crosswindLandings: 0,
    bestFuelRemaining: 0,
    stallRecoveries: 0,
    cleanSorties: 0,
    duskLandings: 0,
    flightSeconds: 0,
    log: [],
    featsEarned: [],
    refitsOwned: [],
    unlockedSortie: 0,
    bestGrades: {},
  };
}

// Check feats after a sortie; returns newly earned feats (marks already added).
export function awardFeats(career) {
  const fresh = [];
  for (const feat of FEATS) {
    if (career.featsEarned.includes(feat.id)) continue;
    if (feat.test(career)) {
      career.featsEarned.push(feat.id);
      career.marks += 100;
      career.marksEarned += 100;
      fresh.push(feat);
    }
  }
  return fresh;
}

export function careerRank(career) {
  const done = career.sortiesDone;
  if (done >= 12) return 'Keeper of the Caldera Chain';
  if (done >= 9) return 'Senior Ash-Runner';
  if (done >= 6) return 'Ash-Runner';
  if (done >= 3) return 'Rescue Pilot';
  if (done >= 1) return 'Lagoon Pilot';
  return 'Rookie of the Chain';
}

export function buyRefit(career, refitId) {
  const refit = refitById(refitId);
  if (!refit) return { ok: false, reason: 'No such refit.' };
  if (career.refitsOwned.includes(refitId)) return { ok: false, reason: 'Already fitted.' };
  if (career.marks < refit.cost) return { ok: false, reason: 'Not enough ember marks.' };
  career.marks -= refit.cost;
  career.refitsOwned.push(refitId);
  return { ok: true, reason: refit.name + ' fitted.' };
}
