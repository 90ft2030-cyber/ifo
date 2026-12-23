import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../src/world/terrain.js';
import { CONTINENTS, LANDMARKS, WATER_LEVEL, PLANET } from '../../src/data/lore.js';

const lm = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
const HOME = { village: 'wasteland', sect: 'wasteland', tomb_earth: 'wasteland', tomb_storm: 'wasteland', tomb_demon: 'demon', tomb_light: 'heavenly', tomb_void: 'dark', gate: null };

test('every landmark is above water over its whole radius', () => {
  for (const l of LANDMARKS) {
    for (let r = 0; r <= l.radius; r += 5) for (let a = 0; a < 32; a++) {
      const x = l.pos[0] + Math.sin(a * Math.PI / 16) * r, z = l.pos[1] + Math.cos(a * Math.PI / 16) * r;
      assert.ok(T.heightAt(x, z) > WATER_LEVEL, `${l.id} under water at r=${r}: ${T.heightAt(x, z)}`);
    }
  }
});

test('landmarks stand on their continent; the gate islet is ringed by sea', () => {
  for (const [id, c] of Object.entries(HOME)) assert.equal(T.continentAt(...lm[id].pos), c, id);
  const [gx, gz] = lm.gate.pos;
  for (let a = 0; a < 32; a++) {
    const x = gx + Math.sin(a * Math.PI / 16) * (T.ISLET_RADIUS + 20), z = gz + Math.cos(a * Math.PI / 16) * (T.ISLET_RADIUS + 20);
    assert.ok(T.heightAt(x, z) < WATER_LEVEL, `no sea around the gate at angle ${a}`);
  }
});

test('continentAt: each continent centre, null on open sea and far outside', () => {
  for (const c of CONTINENTS) assert.equal(T.continentAt(...c.center), c.id);
  assert.equal(T.continentAt(0, 0), null);
  assert.equal(T.continentAt(PLANET.radius, PLANET.radius), null);
  assert.equal(T.continentAt(-1e9, 1e9), null);
  assert.ok(T.heightAt(0, 0) < WATER_LEVEL);
});

test('inland ground is above 1.5', () => {
  let n = 0;
  for (let x = -1000; x <= 1000; x += 16) for (let z = -1000; z <= 1000; z += 16) {
    if (T.shoreAt(x, z) < 46) continue;
    n++; assert.ok(T.heightAt(x, z) > 1.5, `low inland ground at ${x},${z}: ${T.heightAt(x, z)}`);
  }
  assert.ok(n > 500);
});

test('heightAt is finite everywhere, including outside the grid', () => {
  for (const [x, z] of [[0, 0], [1024, 1024], [-1024, -1024], [1e12, -1e12], [1023.999, -1023.999]]) assert.ok(Number.isFinite(T.heightAt(x, z)), `${x},${z}`);
});

test('determinism: a second bake of the module gives the same ground', async () => {
  const U = await import('../../src/world/terrain.js?again');
  assert.notEqual(U.HEIGHT, T.HEIGHT);
  assert.deepEqual(U.HEIGHT, T.HEIGHT);
  assert.deepEqual(U.LAND, T.LAND);
});

test('regions: split by the X through the wasteland centre (diagonals), null elsewhere', () => {
  const [cx, cz] = CONTINENTS[0].center;
  assert.equal(T.regionAt(cx, cz - 60), 'north');
  assert.equal(T.regionAt(cx + 60, cz), 'east');
  assert.equal(T.regionAt(cx, cz + 60), 'south');
  assert.equal(T.regionAt(cx - 60, cz), 'west');
  assert.equal(T.regionAt(cx + 61, cz - 60), 'east');
  assert.equal(T.regionAt(cx + 60, cz - 61), 'north');
  assert.equal(T.regionAt(...lm.tomb_demon.pos), null);
  assert.equal(T.regionAt(0, 0), null);
});
