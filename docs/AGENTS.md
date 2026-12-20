# VimanaX Agent & Developer Documentation

**Status:** Everything below was exercised headlessly (jsdom, WebGLRenderer stubbed). **Nothing has been seen in a real browser** — WebGL shaders, glTF/Draco loading, pointer lock, real CSS layout and audio are unverified.

---

## 0. Quick Start

```bash
python3 -m http.server 8000     # start server
open http://localhost:8000      # open in browser
# Add ?touch to force mobile UI
```

**Tests (optional, headless):**
```bash
npm install && npm test     # flap logic, full-app boot, on-foot/vehicle/world
npm run preview             # renders procedural models and gauges to /tmp/shots as PNGs
```

---

## 1. Architecture (60-second overview)

- `src/main.js` is the composition root
- `engine.use('name', module)` → `engine.name`; `init(engine)` once, `update(dt, engine)` per frame
- Registration order: **settings, input, assets, env, world, clouds, cargo, walk, player, aircraft, damage, cameras, map, touch, audio, hud, menu**
- Modules talk through `engine.bus`; contracts in `src/core/interfaces.js`
- **SI units**: +X right, +Y up, forward = -Z
- **Heading**: deg clockwise from north
- **Yaw**: about +Y, positive to the LEFT
- **Walker/vehicle forward**: (-sin yaw, -cos yaw)
- **Who is controlled**: `walk.mode` = `aircraft` (seated, controls reach aircraft) | `foot` | `vehicle`
- `PlayerController` zeroes controls and applies brakes unless seated
- `walk.focus` is what the camera/map follow

**Bus events:** `action`, `hud:message`, `aircraft:impact`, `aircraft:spawn`, `settings`, `flaps:set`, `camera:mode`, `assets:loaded|failed`, `sfx`

**Actions:** gear, flapsDown/Up/Auto, spoiler, reverse, lights, autobrake, jato, ramp, cargo, interact (Enter), door (6), turbulence (7), camera, cameraReset, map, clearRoute, nextAircraft, nextLivery, reset, time, weather, windUp/Down/Turn, units, mute, tilt, tiltInvert, fullscreen, help, menu, hud

---

## 2. What's New in v0.4 (read this first)

### World (`src/world/`)
- Circle-islands world is gone. `Terrain.js` builds a **1025x1025 height grid** (23m cells, 24km square, seeded) in ~1.3s
- Domain-warped island masks (irregular coasts), ridged mountains, hills, micro relief, islets
- Lakes at own water level, carved bowls
- **Rivers**: steepest-descent paths from highlands to sea, smoothed and carved with widening beds
- Airport lowlands + plateaus, snapped towns
- Pure data (no THREE): `heightAt/slopeAt/forestAt/fieldAt/waterLevelAt/surfaceId/mapRaster`
- `TerrainRenderer.js`: 16x16 chunks, 4 LODs (64/32/16/8 cells) + skirts, biome colours per vertex
- `Scenery.js`: towns (instanced houses/roofs/tower blocks, street crosses), roads between towns/airports
- `Airports.js`: runways with real markings, parallel taxiways, aprons, terminals, towers, hangars, fuel tanks, windsocks, PAPI, approach lights
- Paved-area layout for `World.surfaceAt` (taxiway/apron = asphalt)
- `World.js` API extended: `terrain`, `mapRaster`, `bounds`; `MapUI` draws raster and town names

### Aircraft (`src/aircraft/GltfSkin.js`)
- **Long-missing glTF hook**. Definition adds `model: { id, pos, parts, lights }`; nodes re-parented under hinge pivots
- `Aircraft.animate()` drives them; procedural cockpit/physics always remain; procedural exterior hidden once glTF is in
- New aircraft in `definitions/fr24.js`: Citation II, ATR 42, Boeing 737-800
- Skylark wears the PA-28
- `light-float` = Skylark on pontoons (pontoons plane on water with low drag, belly-slide on land)
- Models are glTF 1.0 originals converted by `tools/convert-fr24.sh`; GPL notes in `assets/CREDITS.md`

### Systems
- `systems/Autopilot.js` (key 8: altitude/heading/speed hold, controls nudge targets, chip in HUD)
- `Settings` persists to localStorage; keys rebindable (`ui/Rebind.js`, `KeyboardInput.effectiveMap`)

### Tests
- `tests/canvas-stub.mjs` gives jsdom a no-op 2D canvas
- New: `tests/fleet.mjs`, `tests/features.mjs`, `tests/bench-world.mjs`

---

## 3. Verify First (real browser) — Section 4 from HANDOFF.md

**1. Console on load.** Shaders: sky dome (`Environment` SKY_VS/FS) and clouds (`Clouds` VS/FS) are the likeliest compile problems. If the sky is black, check the dome first.

**2. glTF:** Soldier, Ferrari (Draco; needs internet for the decoder) and truck load; if not, procedural fallbacks used (look for `[assets]` warnings). Check scale/orientation and that the Ferrari's wheels spin.

**3. Pointer lock on desktop:** click the view while on foot; Esc behaviour with the menu.

**4. Lighting:** PBR looks flat without the PMREM environment (`rebuildIBL`, needs a real renderer). Shadow softness/bias on airframes; shadow frustum follows the player (`Environment.update`).

**5. Cockpit view:** eye heights vs panel/windscreen (`def.cockpit.eyes`, panel y/z), windshield/door cut-out alignment (stations quantised to 40 ring segments), doors clipping when opened, seats too low/high.

**6. Walk feel:** speeds, jump, step limit, hull sizes, prompts overlapping the HUD on phones.

**7. Cloud look and cost** (about 1000 instanced puffs, resorted every 0.45s), fog colour vs sky horizon at dusk, visibility inside cloud.

**8. Turbulence strength per level** (`Environment.turbAt` scale; severe is deliberately violent), bump amplitude on grass/dirt.

**9. Menu on a phone; touch walking** (stick = walk, drag = look).

**10. Old open items:** impact thresholds, tilt axis signs, terrain build time (v0.4: ~1.3s heightfield + ~0.4s first chunks; check on a phone).

---

## 4. Not Done / Known Gaps (honest list)

- **Nothing in v0.4 has been seen in a real browser.** Terrain colours/lighting, water look, tree density/performance, model scale/orientation, eye heights and cockpit alignment on the FR24 models are unverified. Headless tests cover logic only.

- **Sample-based audio is still NOT done.** `AudioSystem` is the v0.2 synth; `sfx` events exist for it. Plan unchanged (loops by RPM, interior low-pass, footsteps per surface).

- **FR24 model limits:**
  - Citation, ATR 42 and 737 meshes have landing gear merged into fuselage → gear cannot retract
  - Engine fans and 737's spoilers/slats not animated
  - PA-28 stabilator hinge and all `model.pos`/cockpit numbers are estimates from bounding boxes
  - Doors on glTF skins are invisible (walk system uses procedural door positions)
  - New jets reuse glass-cockpit panel with no detailed interior and no cabin
  - Flight models for Citation/ATR/737/floatplane are plausible numbers, not tuned against real data (headless takeoff only)
  - Floatplane on water has no wave/spray/porpoising; wheeled aircraft landing on water just meet a very draggy surface

- **Autopilot:** no nav/ILS/approach modes, no coordinated rudder, disengages on touchdown; you still cannot leave the seat in flight

- **Seated pilot has no body** (empty seats); no copilot NPC. Interior walking only in the Atlas.

- **No missions/game modes, no AI aircraft, no SAR/AEW/tilt-wing aircraft.** Roads are a greedy router; towns have no night lights; rivers are visual only (bed is solid, no water physics).

- **Surfaces** decided by terrain rules, not painted per tile. Clouds are billboards, no precipitation. Vehicles do not collide with each other.

- **GPL:** FR24 models are GPLv2-only, the repo is GPLv3. See `assets/CREDITS.md`.

---

## 5. Recommended Next Steps

1. **Open it in a browser and fix Section 4** (terrain look + frame time on a phone, sea colour vs fog, trees too dense/sparse, model orientation/scale, cockpit eyes on all five airframes, water landing feel).

2. **Sample audio** (wire to existing `sfx` events and engine RPM/airspeed/surface).

3. **Seated pilot avatar**, leave-seat-in-flight (needs autopilot approach modes first), animate the FR24 doors.

4. **Missions + AI traffic** (airports, roads and towns now give them somewhere to go), SAR/coastguard, tilt-wing.

5. **Proper gear on the jets:** model or split the gear in Blender, then list the node names in `definitions/fr24.js` (the hook already retracts anything in `parts.gear`).

---

## 6. Cheat Sheet

| Task | How |
|---|---|
| **New aircraft** | Copy `definitions/lightProp.js`; fill `spec` (stations, windows, doors, wing, tail, engines, gear, optional ramp/bodies/details) and `cockpit`/`walk`/`camera`; register in `definitions/index.js`. Use `npm run preview` to look at it (edit `tests/preview-*.mjs`). |
| **New door** | Add to `fuselage.doors` with `test(zMid, angleDeg)` (0=right, 90=up, 180=left), `hinge`, `open` angle, `at` (stand point outside), optional `in` (inside point) and `enter` ('pilot'|'copilot'|'cabin'). |
| **New vehicle** | Add to `VEHICLES` in `CargoSystem.js` (and a `glb` entry in `core/Assets.js`), add to the spawn list in `init`. |
| **New surface** | `world/Surfaces.js`; set `surface` on an airport in `config/worldConfig.js`. |
| **New menu tab / camera mode** | See v0.2 notes in `Menu.js` (`r_<id>`, `w_<id>`) and `CAMERA_MODES`. |

---

## 7. File Map (new or heavily changed)

| File | Purpose |
|---|---|
| `src/aircraft/Loft.js` | `loftBody` (rings, window/door/material classification), `wingPiece`, `finPiece`, `airfoilLoop` |
| `src/aircraft/AirframeBuilder.js` | `buildAirframe(spec, livery)`; public contract is `group.userData.parts` |
| `src/aircraft/definitions/lightProp.js`, `transport.js` | Full specs (stations, windows, doors, wing, tail, engines, gear, ramp, cockpit, walk hull, camera eyes) |
| `src/aircraft/Cockpit.js`, `src/instruments/{Gauges,state}.js` | Interiors + instrument painters + shared instrument state (HUD uses it too) |
| `src/aircraft/Aircraft.js` | `animate()` now drives doors, retracting gear, prop blur, ramp angles, cockpit |
| `src/aircraft/Deck.js` | Cargo-bay/ramp floor height for walkers and vehicles |
| `src/systems/WalkSystem.js`, `CargoSystem.js` | On foot, interactions; vehicles, bay, drive-in/out |
| `src/core/Assets.js` + `assets/models/*.glb` | glTF loader (Draco decoder from gstatic) and cache; credits in `assets/CREDITS.md` |
| `src/world/{Surfaces,Environment,Clouds,World}.js` | Surfaces, sky/shadows/IBL/turbulence, clouds, terrain by surface |
| `src/camera/CameraManager.js` | + co-pilot, foot cameras, shake, blending |
| `src/ui/{HUD,Menu,MapUI}.js`, `css/style.css` | On-foot/vehicle HUD states, prompt button, doors/turbulence UI |
| `tests/` | `flaps.mjs`, `boot.mjs`, `walk.mjs` (+ `harness.mjs`), `sim.mjs`, previews (`preview*.mjs`, `gauges-render.mjs`, `pfd-render.mjs`, `glb-inspect.mjs`) |

---

## 8. Directory Structure

```
src/
├── aircraft/          - Aircraft, AirframeBuilder, definitions
├── camera/            - Camera modes, HUD
├── core/              - Engine, EventBus, Registry, interfaces
├── input/             - InputManager, sources (keyboard, gamepad, tilt, touch)
├── instruments/       - Instrument painters, shared state
├── physics/           - FlightModel, defaults
├── systems/           - Walk, cargo, autopilot, collision, damage, effects
├── ui/                - HUD, Menu, Map, Coach, Splash
└── world/             - Terrain, Renderer, Scenery, Airports, Environment, Vegetation, Wild world
docs/
├── README.md          - Project overview (updated)
├── VERSIONS.md        - Full version history
└── AGENTS.md          - This file: developer/agent documentation
```

---

## 9. Key Conventions

- **SI units** throughout
- **+X right, +Y up, forward = -Z**
- **Heading**: deg clockwise from north
- **Yaw** about +Y is positive to the LEFT
- **Walker/vehicle forward** = (-sin yaw, -cos yaw)
- **Heading 0 = north**, **90 = east**, **180 = south**, **270 = west**