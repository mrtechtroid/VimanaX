import assert from 'node:assert';
import { keyLabel, learnKey } from '../src/input/layout.js';
assert.equal(keyLabel('KeyW'), 'W'); assert.equal(keyLabel('Backquote'), '`');
learnKey('KeyW', 'z'); assert.equal(keyLabel('KeyW'), 'Z'); learnKey('Space', ' '); assert.equal(keyLabel('Space'), 'Space');
console.log('ALL LAYOUT CHECKS PASSED');
