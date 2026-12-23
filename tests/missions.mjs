import assert from 'node:assert';
import { timeStars, aimStars, unlocked, onRunway } from '../src/missions/scoring.js';
assert.deepEqual([50, 80, 200].map(t => timeStars(t, 60)), [3, 2, 1]); assert.equal(aimStars(10), 3);
const east = { x: 5500, z: -1000, heading: 90, length: 1000, width: 28 };
assert(onRunway(5900, -1000, east)); assert(!onRunway(5500, -900, east));
assert(!unlocked([{ id: 'a' }, { id: 'b' }], 1, {})); assert(unlocked([{ id: 'a' }, { id: 'b' }], 1, { a: 1 }));
console.log('ALL MISSION CHECKS PASSED');
