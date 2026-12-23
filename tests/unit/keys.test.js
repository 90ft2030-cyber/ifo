import test from 'node:test';
import assert from 'node:assert/strict';
import { Input, KEYS } from '../../src/game/input.js';

// Only the chosen action is stored; remap works out who lost a key and needs another.
const remap = (own) => { const o = {}; Input.prototype.remap.call(o, own); return o.keys; };

test('keys: taking a second key of an action leaves its other keys alone', () => {
  for (const [taken, action] of [['ArrowUp', 'up'], ['KeyI', 'bag'], ['KeyV', 'heavy'], ['KeyX', 'block'], ['KeyG', 'pill']]) {
    const keys = remap({ jump: taken });
    for (const [code, a] of Object.entries(KEYS)) if (a === action && code !== taken) assert.equal(keys[code], action, `${code} stopped being ${action} after jump took ${taken}`);
  }
});

test('keys: whatever is chosen, every action keeps at least one key', () => {
  const codes = Object.keys(KEYS).filter((c) => !/^(Key[WASD]|Digit|Escape)/.test(c)).concat('KeyY', 'KeyU'), acts = ['jump', 'run', 'attack', 'fly', 'swap', 'fruit', 'interact', 'pill'];
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    let own = {}; for (let i = 0; i < 8; i++) { const a = acts[rnd(acts.length)], c = codes[rnd(codes.length)]; own = Object.fromEntries(Object.entries(own).filter(([k, v]) => v !== c && k !== a)); own[a] = c; }
    const keys = remap(own), last = Object.entries(own).at(-1); assert.equal(keys[last[1]], last[0]);
    for (const a of new Set(Object.values(KEYS))) assert.ok(Object.values(keys).includes(a), `${a} has no key after ${JSON.stringify(own)}`);
  }
});
