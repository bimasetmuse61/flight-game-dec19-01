# EMBERLINE — ash-runner rescue over the Caldera Chain

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/bimasetmuse61/flight-game-dec19-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/bimasetmuse61/flight-game-dec19-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

**EMBERLINE: 12 sorties, 18 refits, 20 feats — fly the twin-prop Cinder Moth between crater-rim strips and lagoon pontoons, threading ash plumes and lava thermals, dropping supply pods into crater villages, winching stranded climbers, and racing eruption fronts that close the fields.**

Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200). Static files only: open `game/index.html` in a desktop browser (or run `node serve.ts` and visit http://localhost:8080). No network, no libraries, no build step.

## The season

Twelve sorties across seven volcanoes, each a different job: ring runs, supply-pod airdrops with falling-pod physics, winch rescues that demand a steady hover, a crosswind rim-strip landing, ash-plume threading, a timed medevac, dusk photo passes over the lava seams, divert-or-push decisions when an eruption front closes a field, and a final evacuation ahead of the front.

## The flying

- Throttle, pitch, bank and rudder with stall, buffet and spin recovery
- Lava thermals that hand back altitude, ash turbulence that eats engines, crosswind gusts off the ridges
- Fuel planner on every briefing; engine heat you manage with power and speed
- Per-surface damage — left wing, right wing, engine, gear/pontoons, flaps — each bending the handling in its own way
- Graded touchdowns (greaser / firm / hard / crash) with a flight-recorder debrief
- Seven-gauge lit instrument panel, chain minimap, cockpit and chase cameras
- 18 refits in the hangar (ash filters, thermal scanner, reinforced pontoons…), 20 feats, a pilot career log
- Sound from WebAudio oscillators only: twin-engine hum, wind, stall horn, winch whine

## Controls

W/S pitch · A/D bank · Q/E rudder · Shift/Ctrl throttle · F flaps · G gear · Space drop/winch/shutter · C camera · M minimap · P pause · R restart. Mouse clicks menus; drag in flight to look around.

## Layout

`game/src/` splits by job: `flight-model.js`, `terrain-volcano.js`, `missions-season.js`, `damage-surfaces.js`, `refits-hangar.js`, `render-terrain.js`, `render-aircraft.js`, `hud-gauges.js`, `screens-season.js`, `debrief-recorder.js`, `audio-engine.js`, `input-controls.js`. `main.ts` hands the game in; `vendor/makefun-game.ts` is the kit library, unchanged. MIT licensed.
