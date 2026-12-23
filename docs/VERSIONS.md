# VimanaX Version History

## v0.1 — Initial Commit
- Basic browser flight simulator with three.js
- Core engine loop and event bus
- Keyboard input support
- Simple flight physics
- No aircraft models or world

## v0.2 — Foundations
- Aircraft + liveries
- Flight physics (takeoff/landing)
- Control surfaces (aileron, elevator, rudder, flaps)
- Gear, flaps, spoilers, reverse, brakes
- JATO, cameras (chase, orbit, cockpit)
- Strobes, time/weather/wind
- Multiple airports, units
- Keyboard/gamepad/touch/tilt input
- Damage (gear, aileron, wing/tail separation, destruction)
- Cargo ramp, load/unload, parachute airdrops
- Drivable vehicles, map + route waypoints
- Synthesised audio, responsive HUD
- Tested headlessly: physics takeoff/landing, auto-flap schedule, full app boot, camera input, menu

## v0.3 — Realism Pass
**People:**
- Press Enter to stand up (stopped on ground)
- Walk (WASD, Shift sprint, Space jump, mouse look, C for third person)
- Open doors (6), board (E), sit in pilot or co-pilot seat
- Walk inside Atlas cargo bay and down its ramp

**Vehicles:**
- Scout 4x4, Ferrari 458, milk truck
- Drive up open Atlas ramp and secure in bay
- Get in and reverse out to unload
- `K` loads/unloads/airdrops (crates and vehicles with parachutes)

**Aircraft:**
- Rebuilt as lofted fuselages and airfoil wings with real window/door cut-outs
- Hinged control surfaces, retractable gear, detailed cockpits
- Live analog gauges on Skylark, glass PFD/MFD on Atlas
- Procedural builder: superellipse fuselage, NACA-style wings

**World:**
- Surface types (asphalt, grass, dirt, sand, rock) affecting drag, braking, grip
- Two new strips: Meadow Field (grass, 650m), Dune Strip (dirt, 520m)
- Runway markings by type
- Cumulus and stratus clouds fly-through-capable
- Turbulence levels (key 7)
- Sky dome with stars and sun shadows
- Co-pilot camera, camera shake in turbulence, smooth blends

**Bug fixes:**
- Lift perpendicular to relative wind
- HUD no longer wipes sibling UI
- Main runway no longer points at mountain
- Loft winding verified (inverted normals)
- Vehicle yaw rate gated by grip

## v0.4 — New World + Real Aircraft
**World (24km x 24km archipelago):**
- 1025x1025 height grid (23m cells, seeded, ~1.3s startup)
- Domain-warped island masks (irregular coasts)
- Ridged mountains, hills, micro relief, islets
- Lakes at own water level, carved bowls
- Rivers: steepest-descent paths to sea, widened beds
- Airport lowlands + plateaus, snapped towns
- Terrain pure data (no THREE): heightAt/slopeAt/forestAt/fieldAt/waterLevelAt/surfaceId/mapRaster
- TerrainRenderer: 16x16 chunks, 4 LODs (64/32/16/8 cells) + skirts
- Biome colours baked per vertex (bathymetry + foam, beach, grass, farmland, forest, rock, scree, snow)
- Tiled detail texture
- Translucent sea with scrolling wave normals
- Lake discs, river ribbons
- Instanced conifer/broadleaf forests (one chunk per frame)
- Scenery: towns (instanced houses/roofs/tower blocks, street crosses)
- Roads between towns and airports
- Airports: runways with real markings, parallel taxiways, aprons, terminals, towers, hangars, fuel tanks, windsocks, PAPI, approach lights
- Paved-area layout for World.surfaceAt (taxiway/apron = asphalt)
- World.js API: heightAt, groundHeight, surfaceAt, isWater, spawnPoint, cfg + terrain, mapRaster, bounds
- MapUI draws raster and town names

**Aircraft:**
- GltfSkin.js: long-missing glTF hook
- Definition adds `model: { id, pos, parts, lights }`; nodes re-parented under hinge pivots
- Aircraft.animate() drives glTF nodes; procedural cockpit/physics remain hidden when glTF loads
- FR24 models: Citation II, ATR 42, Boeing 737-800
- Skylark wears PA-28 model
- Skylark floatplane (pontoons, low drag on water, belly-slide on land)
- Models load on demand; procedural airframe keeps flying if load fails
- GPL notes in assets/CREDITS.md

**Systems:**
- Autopilot (key 8): altitude/heading/speed hold, controls nudge targets, chip in HUD
- Settings persist to localStorage; keys rebindable (Menu > Keys)
- Tests: canvas-stub.mjs (jsdom no-op 2D canvas), fleet.mjs, features.mjs, bench-world.mjs

**Verified headlessly:**
- Real FlightModel runs
- Whole app booting in jsdom (WebGLRenderer stubbed)
- Software-rendered previews of models and instruments

**Known unverified (no real browser):**
- WebGL shaders (sky dome, clouds)
- glTF/Draco loading
- Pointer lock
- Real CSS layout and audio

## v0.5 — UX, Collisions and Damage, Environment
**Interface (web + mobile):**
- Start screen (`index.html`, `src/ui/Splash.js`): painted before JS runs, ticks boot stages, shows aircraft/airport/runway/controls, Fly button
- Tap unlocks audio, fullscreen + landscape lock on phones, screen wake lock
- `?autostart` skips (jsdom skips automatically)
- Failure panel if WebGL/CDN unavailable
- Pause holds (start screen, portrait phone, hidden tab) pause independently of menu's `paused` flag
- Audio suspends when tab hidden
- Touch controls rewritten: floating stick with expo curve, magnetic power slider with detents, context-aware action grid (flight, flight "More", on foot, vehicle), jump/run on foot, left-handed layout, size/opacity settings, haptics
- Menu > Controls has options; "Keys" tab becomes "Touch" on phones
- Flight Coach (`src/ui/Coach.js`): one hint at a time (power, rotate, gear up, explore, gear down, flare, brake), follows key bindings, dismissible; Menu > Controls > Flight tips
- Crash alert is now a button (tap/click to reset)
- Touchdown quality toast ("Smooth touchdown: 120 ft/min")
- HUD mode toast
- Menu title fixed, 100dvh, safe areas, focus trap
- Tab/Space no longer swallowed
- CSS bugs fixed: `#hud button` ID specificity overridden (now `:where(#hud)`); touch `.thr` rule fixed (touch slider now `.tthr`)
- `manifest.webmanifest` + `assets/icon.svg` (fullscreen, landscape when installed)

**Collisions and Damage:**
- `src/world/Colliders.js`: spatial hash of solids (Scenery, Airports, TerrainRenderer)
- `src/systems/CollisionSystem.js`: airframe probes (nose, wings, tail, body, gear legs) swept each frame
- Push-out, bounce/tree yielding, sliding friction, spin from hit point, sparks, dust, camera kick
- Old "banked + fast = crash" shortcut removed; wingtip probes cover it
- `DamageSystem` rewritten: per-zone health `ac.dmg = {engine, wingL, wingR, tail, gear, body}`
- Severity from approach speed, obstacle kind, `crashSink`
- Zones drive thrust, lift, roll bias, control authority, drag and gear
- Parts shed at 0, engines smoke then burn, wrecks burn for 40s
- All impacts use `aircraft:impact` event `{ac, speed, part, kind}`
- `Effects.js`: pooled smoke / fire / sparks / leaves / dust
- HUD damage panel + specific alerts, severity-scaled crash audio
- `tests/collision.mjs` (pure unit tests, in `npm test`)

**Environment and Lighting:**
- Sky shader: sunrise/sunset glow, anti-twilight belt, moon, twinkling stars, dithering
- Moonlight, aircraft landing light (Lights switch), lit town windows at night
- Redder low sun, gentler fog ramp, cloud forward-scatter glow
- Filmic tone mapping with exposure rising at night (World > Picture)
- Light intensities tuned for no tone mapping; exposure may need adjusting
- Time flow (World > Clock): paused / real time / 1 min = 1 h / 6 s = 1 h
- `env.hour` fractional; use `env.fmtHour()`

**In-person / Cockpit / Cabin pass (unfinished):**
- FR24 glTF window glass now real (~7% alpha when camera inside)
- Cockpit panel placed relative to eye (`panel.drop`), lower dash filler
- Engine page shows right engine count, hides cargo-only rows
- Camera near plane 0.3 -> 0.08 inside cockpits/on foot
- glTF hulls: clipping box cut ahead of seated pilot
- Citation/ATR 42/737: recalibrated eyes from model geometry
- Added interiors (`interior`), passenger cabins (`cockpit.cabin`), real hinged door nodes (`model.doors`)
- Enter stands you up; Walking eye height respects `interior.height`; cabins always first-person
- Skylark pilot door: mirror clone of model's single door (UNVERIFIED visually)
- Hull double-sided and matte inside camera (glossy paint mirrored sky)

**Done (headless Chromium screenshots):**
- Window glass real, thinned to ~7%
- Cockpit panel placement
- Camera near plane
- Clipping box for windscreen
- Recalibrated eyes, interiors, cabins, hinged doors

**Not done / to check:**
- ATR 42 and 737 cabins, door open/exit/board flow
- Skylark mirrored door
- Co-pilot seat
- Atlas after edits
- Vehicle driving cameras
- `tests/fleet.mjs` "b738 survives the take-off run" already failed before this pass

**Sample-based audio still NOT done.** AudioSystem is v0.2 synth; sfx events exist. Plan: loops by RPM, interior low-pass, footsteps per surface.

## v0.6 — Flight Realism + Performance (code pass, not yet verified)
**Engines spool up:**
- Thrust follows per-aircraft RPM state (FlightModel.js, Aircraft.js) instead of jumping with lever
- Pistons respond ~0.8s, Citation ~2s, 737 ~3s
- RPM drives gauges, prop speed/blur, engine audio
- Failed engine winds down
- JATO no longer reversed with engines

**Aerodynamics:**
- ISA air density
- Ground effect (lift increase + induced-drag relief in flare)
- Sideslip drag
- Dihedral sideslip-to-roll coupling
- Propeller torque/P-factor on Skylark
- Sharper stall with nose-down break, wing drop, buffet shake
- Speed-dependent nosewheel steering with crosswind weathervaning

**Autopilot:**
- Holds *airspeed* rather than ground speed
- Pitch nudges climb in expected direction
- Altitude/speed chips follow selected unit system

**Sound:**
- `sfx` events play synthesised footsteps (per surface), door and ramp cues
- Cockpit muffling covers co-pilot seat, engine fades with distance when leaving aircraft
- Mute toast no longer backwards

**Performance:**
- Chunk streaming throttled, respects rebuild budget
- Terrain vertices written directly into typed arrays
- Distant chunks skip shadow lookups
- Trees use shared scratch objects
- Rivers frustum-culled
- Wind sampled once per frame (not per physics substep)
- Surface lookup cached on ground
- Map/HUD DOM writes minimised
- Terrain-map redraw throttled
- Cloud drift wrapped
- glTF node lookup cached
- Adaptive render resolution (Menu > World > Picture) keeps frame time in check

**Fixes:**
- On-foot compass heading
- GltfSkin glass shadows and listener leaks
- Stranded bay cargo after respawn
- Walker reset state
- Gamepad slot detection
- Held keys after blur
- Cargo division-by-zero
- PFD canvas height
- PAPI/touchdown markings on short strips
- Several material/allocation leaks

**Environment/Shaders:**
- Sea, lakes, rivers share world-space water shader (Fresnel sky reflection, two wind-driven wave layers, sun glitter, distance haze, animated coastline foam from heightfield-derived bed mask)
- Sky: Mie halo, crisp sun disc, twilight ozone band, sun-warmed horizon haze
- Fog thickens near ground, warms toward sun
- Clouds visible when flying into them, self-shadow within cluster, softer silver lining
- Overcast weather darkens terrain
- Runway lights brighten at dusk
- Shadow frustum expands with altitude (no vanishing on climb-out)

**Faster Startup:**
- Heightfield generated in batches with real splash progress (not one ~1.3s blocking pass)
- Only chunks around spawn airport built up front; rest stream automatically, biased toward travel direction
- Soldier and vehicle GLBs fetched on proximity (aircraft skins still load on spawn)
- Headless tests keep synchronous construction path

**Full-World Collision:**
- Statics (buildings, hangars, tower, tanks, trees, windsock masts, PAPI lamps, dock/buoys) have radius-aware and swept queries
- Dynamic body list (aircraft, vehicles, crates, walking pilot) solid to each other
- Walkers/vehicles resolve against statics and dynamics
- Airdrops sweep against roofs
- Fast/rotating airframe probes sampled densely enough not to tunnel
- Existing `aircraft:impact` events and damage zones unchanged

**Nothing was run or seen in a browser.** Physics feel, spool constants, adaptive-resolution thresholds, streaming budgets, all shader compilation and UI changes still need play-test.

## v0.7 — Started: Offline, World Detail, Hitboxes (latest commit)
**Offline:**
- `vendor/` + `sw.js` (cache-first; regenerate with `npm run sw` or browsers keep old build)
- Needs https or localhost

**world/materials.js:**
- Terrain detail/rock/bump shader and swaying foliage
- Never run in a browser; check shader compile, shimmer and phone frame time
- Trees now have far more triangles

**Aircraft hitbox:**
- Fuselage box + wing slab (CollisionWorld)

**Known failures (pre-existing):**
- `walk.mjs` ramp entry
- `fleet.mjs` light-prop take-off

**Still to do:**
- Textured buildings, moving road/sea traffic with colliders, momentum-based vehicle-to-vehicle response

## v0.8 — Finish-up pass (partial, in progress)
**Fixed:**
- Ground yaw dynamics (`FlightModel.js`): steering was multiplied by `dt*8` (about 8x too weak, frame-rate dependent) and the weathervane ignored airspeed, so parked aircraft swung into the wind. Now a lagged yaw rate, tyre-resisted weathervane, parking-brake hold.
- Skylark thrust curve retuned (ground roll about 280 m to 0.9 x vRef).
- `fleet.mjs` never applied pitch (it wrote `input.state`, which InputManager overwrites). New `tests/pilot.mjs` scripted pilot feeds the real input path; the test now requires lift-off, centreline hold and a climb for every aircraft.
- `walk.mjs` ramp-entry failure (parked Atlas weathervaning under the walker) and the scout/line-of-vehicles scenario.
- `CollisionWorld` tagged crates `'supply'`, so the soft-crate handling never fired; now `'crate'`.

**Added:**
- `src/physics/Contacts.js`: pure oriented-box / circle contacts and a rigid impulse with friction.
- Momentum-based vehicle collisions (`CollisionSystem.resolveVehicle`): vehicles, crates, aircraft hulls and walls; lateral slide, impact spin, damage that reduces top speed, smoke, `vehicle:impact` event + sound. Crates slide when shoved.
- Tests: `contacts.mjs`, `vehicles.mjs` (both in `npm test`).

**Unfinished (started, not working):**
- `tests/boarding.mjs` + `tests/models.mjs`: headless door / board / co-pilot-seat flow for every aircraft. The Node-side Draco shim still fails (`__dirname` in the decoder glue). Not part of `npm test`.

**Not started:** textured buildings, road/sea traffic, sample-based audio, gear on the jets, autopilot approach modes / leaving the seat in flight, seated pilot avatar, AI traffic and missions, SAR / AEW / tilt-wing aircraft.

## v0.8.1 — In progress
- **Autopilot approach mode** (`\`, action `approach`): captures a runway end ahead of the aircraft (within a 17° cone, 0.5–12 km), flies a 3° glide path at 1.1×Vref steering the ground track, and hands control back at 30 m AGL. Refuses when terrain blocks the final or the intercept leg. Gear/flaps stay with the pilot.
- **Road and sea traffic** (`src/systems/Traffic.js`): cars drive the town/inter-town road polylines in their lane (one instanced draw call, hidden where the road ribbon is not drawn); cargo ships and boats with wakes cruise open water, steer away from shores and are re-seeded within 9 km of the camera. Not yet collidable, no night lights.
- **Jet landing gear**: the FR24 Citation and 737 glTFs have wheel wells but no legs or wheels, so `gearUnit()` (now exported from `AirframeBuilder.js`) builds nose + main gear from `gear:` specs in `definitions/fr24.js`. Gear is flagged `keepSkinned` and merged back after the skin swap (`GltfSkin.js`), and hides behind the closed bay doors once stowed (`retract.hide`). `gearHeight` rose (Citation 1.55 -> 2.1, 737 2.7 -> 3.3) because the models used to sit on their belly/engines; the model offsets are unchanged so cockpits still line up. Wheel positions come from the models' well bounds, not from a browser look: check them visually. ATR 42 untouched.
- **Seated pilot avatar** (`src/aircraft/PilotAvatar.js`): uniform, cap, sunglasses and headset, sized from each airframe's seat/eye/floor data. Shown in the seat you occupy from any external camera, hidden in the cockpit view; both hands follow the yoke (two-bone IK on the real pitch/roll controls, so the autopilot's inputs are visible).
- **Leaving the seat in flight** (`CabinSystem`, `WalkSystem.carry`): E in the air works on aircraft with a walkable cabin (Citation, 737, transport; not the light prop), only with the autopilot engaged and 400 m or more above the ground. The walker then lives in the aircraft's frame and is positioned after the physics step; the autopilot keeps flying with a centred stick, and the camera rides with the cabin. Doors stay shut. The pilot is put back in the seat automatically if the autopilot drops out or the aircraft descends below 150 m AGL; touching down with the walker aboard hands them back to the normal world-frame walk.
- `tests/traffic.mjs` covers both (added to `npm test`). Run in jsdom only: not yet seen in a browser.
- Still open from the v0.8.1 list: textured buildings (current facades are shader-drawn), sample-based audio, AI traffic/missions, SAR/AEW/tilt-wing aircraft.

## v0.8.2 — Playable-game pass (in progress)
**Portal readiness:** `src/config/platform.js`; no fullscreen controls or auto-fullscreen when embedded (or `?portal`); ` also opens/closes the menu; `?touch` is matched as a real parameter. CrazyGames SDK deliberately not integrated.
**Interface:** crash dialog and landing report (`src/ui/FlightReport.js`, `landing.js`), collapsible systems detail, button sounds, 11 px minimum in the compact layout.
**Menus:** title screen with equal Play / Free flight, pause screen, aircraft difficulty notes, seed under Advanced, `Menu.js` split into `src/ui/menu/`.
**Missions:** five data-driven missions (`src/missions/`), stars, saved progress, unlocks, objective arrow. Airdrop mission not built.
**Onboarding:** control picture on the title screen and in the first mission (current key lit), Skip button on tips, key labels follow the keyboard layout (`src/input/layout.js`).

**Look:** cockpit theme (`css/cockpit.css`), gauge and preflight checklist on the loading screen.
