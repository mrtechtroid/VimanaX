import assert from 'node:assert';
import { gradeLanding } from '../src/ui/landing.js';
assert.deepEqual([0.5, 1.2, 2.5, 4].map(s => gradeLanding(s, 4).stars), [3, 2, 1, 1]);
assert.equal(gradeLanding(4, 4).label, 'Hard landing');
console.log('ALL LANDING CHECKS PASSED');
