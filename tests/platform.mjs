import assert from 'node:assert';
import { isPortal, forceTouch, toggleFullscreen } from '../src/config/platform.js';
import { effectiveMap } from '../src/input/KeyboardInput.js';
let calls = 0; const doc = { documentElement: { requestFullscreen: () => calls++ } };
const at = search => { globalThis.location = { search }; };
at('?seed=touch'); assert(!forceTouch()); assert(!isPortal()); toggleFullscreen(doc); assert.equal(calls, 1);
at('?touch&portal'); assert(forceTouch()); assert(isPortal()); toggleFullscreen(doc); assert.equal(calls, 1);
assert.equal(effectiveMap().Backquote, 'menu'); assert.equal(effectiveMap().Escape, 'menu');
console.log('ALL PLATFORM CHECKS PASSED');
