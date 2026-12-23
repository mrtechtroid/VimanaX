# VimanaX

A browser-based 3D flight simulator built with three.js, ES modules, and **no build step**.

## Quick Start

Run: `python3 -m http.server 8000` then open http://localhost:8000

Add `?touch` to the URL to force the mobile UI.

## Project Layout

| Directory | Purpose |
|---|---|
| `src/core/` | Engine loop, EventBus, Registry, interfaces |
| `src/config/` | Settings, unit systems, `worldConfig.js` |
| `src/input/` | InputManager + pluggable IInputSource (keyboard, gamepad, tilt, touch) |
| `src/physics/` | Flight model defaults and implementation |
| `src/aircraft/` | Aircraft, AirframeBuilder, definitions (one file per aircraft) |
| `src/world/` | World facade, Terrain, TerrainRenderer, Scenery, Airports, Environment |
| `src/camera/` | Camera modes, HUD, CameraManager |
| `src/systems/` | Walk, cargo, autopilot, collision, damage, effects |
| `src/ui/` | HUD, Menu, Map, Coach, Splash |
| `src/main.js` | Composition root |

## Extending

- **New aircraft**: add `src/aircraft/definitions/<id>.js`, register in `src/aircraft/definitions/index.js`
- **New input device**: implement `poll(dt)`, `engine.input.addSource(...)`
- **New system** (damage, cargo, audio, missions): a class with `init(engine)`/`update(dt)`, `engine.use('name', ...)`; talk via `engine.bus`
- **New physics**: implement `step(ac, dt, env, world)` and pass it to AircraftManager

## Controls (Desktop)

```
8 autopilot, W/S pitch, A/D roll, Q/E yaw, Z/X throttle, Space brake, G gear,
4 auto flaps, F/V manual flaps, O spoilers, R reverse, L strobes, B autobrake, J JATO,
I ramp, K load/unload/airdrop, Enter drive nearest vehicle, P map, C camera, Tab aircraft, N livery, T time, M weather, [ ] Y wind, U units,
0 sound, 1 tilt, 2 clear route, 3 fullscreen, 9 cycle HUD, Esc or ` menu, Backspace reset, H keys
```

## Camera

C cycles chase / orbit / cockpit / wing / fly-by / tower. Drag to look around, wheel/pinch to zoom, double-click or 5 to reset.

## Flaps

Auto flaps (default, key 4) picks takeoff/clean/approach/go-around flaps from airspeed, gear and power, one notch per 1.5s. Manual mode via F/V or menu. Flap overspeed retracts flaps.

## Tests (headless, optional)

`npm install` then `npm test` (flap schedule, full app boot, world/foot/vehicle, fleet take-off, autopilot, rebinding, persistence in jsdom). `npm run sim` (takeoff physics). `npm run pfd` (renders PFD to /tmp).

## Mobile

Virtual stick = pitch/roll, slider = throttle, buttons = yaw/brake/gear/flaps/camera. Drag to look around, pinch to zoom. Menu button (top right) has everything else. Tilt steering via menu > Tilt. Add `?touch` to force touch UI on desktop. Phones need http(s) from LAN IP (iOS tilt requires https).

## Status

**Done:** aircraft + liveries, flight physics, control surfaces, gear, flaps, spoilers, reverse, brakes, autobrake, JATO, cameras, strobes, time/weather/wind, multiple airports, units, keyboard/gamepad/touch/tilt input, damage (gear, aileron, wing/tail separation, destruction), cargo ramp, load/unload, parachute airdrops, drivable vehicles, map + route waypoints, synthesised audio, responsive HUD.

**Not yet:** tilt-wing VTOL, SAR/coastguard/AEW/special-ops aircraft, AI aircraft, missions/game modes, sample-based audio, seated pilot avatar, leaving the seat in flight, retractable gear on the merged-gear FR24 jets.

Tested headlessly (v0.2): physics takeoff/landing, auto-flap schedule, full app boot, camera input, menu. NOT yet seen in a real browser (visual layout, WebGL rendering).

## Version History

See [VERSIONS.md](VERSIONS.md) for the full version history.

## Handoff / Agent Documentation

See [AGENTS.md](AGENTS.md) for detailed development guidance, verified status, and next steps.
