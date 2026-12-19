# EMBERLINE: every volcano remembers your line — repeat a thermal or route and its ash thickens and its plume leans across you, vary the route for fresh-sky marks — 18 sorties, 24 refits, 36 feats, 108 plume gates, 28 thermal columns, 8 airfields, 7 volcanoes, 4 modes, 3 difficulties

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/bimasetmuse61/flight-game-dec19-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/bimasetmuse61/flight-game-dec19-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

**EMBERLINE: every volcano remembers your line — repeat a thermal or route and its ash thickens and its plume leans across you, vary the route for fresh-sky marks — 18 sorties, 24 refits, 36 feats, 108 plume gates, 28 thermal columns, 8 airfields, 7 volcanoes, 4 modes, 3 difficulties**

Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200). Static files only: open `game/index.html` in a desktop browser (or run `node serve.ts` and visit http://localhost:8080). No network, no libraries, no build step.

## Caldera Memory

The named mechanic. Every one of the 7 volcanoes remembers how you fly it. Ride the same one of the 28 thermal columns again, or thread plume gates in the same sector twice, and that mountain answers in the flight model itself: its ash density rises (up to +85%), its plume leans across your habitual line, and the thermal you milked goes stale (up to −38% lift). Vary the route — a fresh thermal column, a new approach sector, a gate on the far flank — and the mountain pays **fresh-sky ember marks** and forgets a little. The HUD panel shows the nearest mountain, how well it knows your line, and what fresh sky is paying; the debrief prints a per-volcano memory ledger; the memory persists in your career log between sorties. Captain Vessa Marr of the Ember Post flies the same thermals on her own circuit and crosses your sky uninvited — she remembers nothing, the mountains do it for both of you.

## The season and the modes

Eighteen sorties across seven volcanoes and 8 airfields, each a different job: ring runs, supply-pod airdrops with falling-pod physics, winch rescues that demand a steady hover, a crosswind rim-strip landing, ash-plume threading, a timed medevac, dusk photo passes over the lava seams, divert-or-push decisions when an eruption front closes a field, a dawn mail run, a lava-river survey, a beacon relay, a twin winch, the Caldera Memory trial, and the grand evacuation. Sorties fly at dawn, day or dusk light. Beside the season sit three more modes, picked on the season map: **Endless Eruption** (procedural waves that escalate — thicker ash, stronger wind, one more job each wave), **Time Trial** (12 gates against the clock, then land) and **Free Flight** (the whole chain at dawn, no objectives). Three difficulties — Lagoon Calm, Ash-Runner, Caldera Wrath — really scale wind, gusts, ash, damage and score. Thread any of the **108 plume gates** hanging in the ash for marks, in any mode.

## The flying

- Throttle, pitch, bank and rudder with stall, buffet and spin recovery
- 28 named thermal columns over lava fields that hand back altitude, ash turbulence that eats engines, crosswind gusts off the ridges, glowing lava rivers, ash drift streaming past the canopy
- Fuel planner on every briefing; engine heat you manage with power and speed
- Per-surface damage — left wing, right wing, engine, gear/pontoons, flaps — each bending the handling in its own way
- Graded touchdowns (greaser / firm / hard / crash) with a flight-recorder debrief and Caldera Memory ledger
- Seven-gauge lit instrument panel, chain minimap, cockpit and chase cameras, altitude/speed/heading HUD
- 24 refits in the hangar (ash filters, thermal scanner, Caldera Memory ledger, plume-gate radar, lava-proof skin…), 36 feats, a pilot career log
- Sound from WebAudio oscillators only: twin-engine hum, wind, stall horn, winch whine

## Controls

W/S pitch · A/D bank · Q/E rudder · Shift/Ctrl throttle · F flaps · G gear · Space drop/winch/shutter · C camera · M minimap · P pause · R restart. Mouse clicks menus (including mode and difficulty selectors on the season map); drag in flight to look around.

## Layout

`game/src/` splits by job: `caldera-memory.js` (the memory mechanic), `game-modes.js` (modes, difficulties, rival), `flight-model.js`, `terrain-volcano.js` (7 volcanoes, 8 airfields, 28 thermal columns, 108 plume gates, lava rivers), `missions-season.js` (18 sorties), `damage-surfaces.js`, `refits-hangar.js` (24 refits, 36 feats), `render-terrain.js`, `render-aircraft.js`, `hud-gauges.js`, `screens-season.js`, `debrief-recorder.js`, `audio-engine.js`, `input-controls.js`. `main.ts` hands the game in; `vendor/makefun-game.ts` is the kit library, unchanged. MIT licensed.
