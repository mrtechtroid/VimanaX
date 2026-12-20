import * as THREE from 'three';
import { layoutAirport, buildAirport } from '../Airports.js';
import { buildSettlement, buildRoadMesh, setWindowGlow } from '../Settlement.js';

const AIR_RADIUS = 9000, TOWN_RADIUS = 5200, DROP = 1.25;

/**
 * Streams the generated airstrips and villages of the outer world in and out around the viewer. An airstrip's record stays in
 * `world.cfg.airports` once met (spawning, the HUD and the map need it by id); only its meshes and colliders are released.
 */
export class WildSites {
  constructor(world, scene) {
    this.world = world; this.scene = scene; this.air = new Map(); this.towns = new Map(); this.t = 0; this.dark = 0;
    this.sites = world.terrain.wild?.sites;
  }
  /** Add a generated airstrip to the airport list (idempotent) and return its record. */
  register(a) {
    const list = this.world.cfg.airports; let r = list.find(p => p.id === a.id);
    if (!r) { r = { ...a, _lay: layoutAirport(a) }; list.push(r); }
    return r;
  }
  /** Resolve an id like "wild:3:-2" to a registered airport, generating the site if needed (for spawning at a remembered airstrip). */
  byId(id) {
    const m = /^wild:(-?\d+):(-?\d+)$/.exec(id || ''); if (!m || !this.sites) return null;
    const a = this.sites.airstrip(+m[1], +m[2]); return a ? this.register(a) : null;
  }
  loadAirstrip(a) {
    const r = this.register(a), world = this.world;
    let group = null; const solids = world.colliders.capture(() => { group = buildAirport(r, r._lay, this.scene, world.colliders); });
    world.airportGroups.push(group); this.air.set(r.id, { r, group, solids });
  }
  /** Within an airstrip's apron and approach clearing? (Villages must not grow onto runways.) */
  nearStrip(x, z) { const a = this.sites.airstripAt(x, z); return !!a && Math.hypot(a.x - x, a.z - z) < a.length * 0.5 + 280; }
  loadVillage(v) {
    const T = this.world.terrain, world = this.world, ok = (x, z) => { const h = T.heightAt(x, z); return h > 3 && h < 140 && T.slopeAt(x, z) < 0.16 && !T.nearRiver(x, z) && !T.isWater(x, z) && !this.nearStrip(x, z); };
    const s = buildSettlement(T, [v], { colliders: world.colliders, ok }); this.scene.add(s.group);
    const roads = buildRoadMesh(T, s.roads, () => false); if (roads) s.group.add(roads);
    setWindowGlow(s.win, this.dark); this.towns.set(v.id, { v, s, roads });
  }
  unloadAirstrip(id) {
    const e = this.air.get(id); if (!e) return; this.air.delete(id);
    const list = this.world.airportGroups, i = list.indexOf(e.group); if (i >= 0) list.splice(i, 1);
    this.world.colliders.removeAll(e.solids); this.scene.remove(e.group);
    e.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); // materials are shared module-level
  }
  unloadVillage(id) { const e = this.towns.get(id); if (!e) return; this.towns.delete(id); e.roads?.geometry.dispose(); e.roads?.material.dispose(); e.s.dispose(); }
  /** Load what is near the viewer, release what is far (with hysteresis). `force` skips the throttle. */
  update(cam, dt = 0, force = false) {
    if (!this.sites) return;
    if (!force && (this.t -= dt) > 0) return; this.t = 1.2;
    for (const a of this.sites.near('airstrip', cam.x, cam.z, AIR_RADIUS)) if (!this.air.has(a.id)) this.loadAirstrip(a);
    for (const [id, e] of this.air) if (Math.hypot(e.r.x - cam.x, e.r.z - cam.z) > AIR_RADIUS * DROP) this.unloadAirstrip(id);
    for (const v of this.sites.near('village', cam.x, cam.z, TOWN_RADIUS)) if (!this.towns.has(v.id)) this.loadVillage(v);
    for (const [id, e] of this.towns) if (Math.hypot(e.v.x - cam.x, e.v.z - cam.z) > TOWN_RADIUS * DROP) this.unloadVillage(id);
  }
  setDark(d) { this.dark = d; for (const e of this.towns.values()) setWindowGlow(e.s.win, d); }
}
